// js/calculation.js

import {
    Elements,
    setUIMode,
    setPauseButtonState,
    UIState,
    addPracticeReward,
    resetPracticeStreak
} from './ui.js';
import {
    setExplanation,
    createSvgElement,
    sleep,
    getSvgMetrics,
    getPlaceValueLabel,
    formatDecimal,
    sumDigits,
    reduceToSingleDigit,
    Y_LABELS,
    Y_CARRY,
    Y_START,
    ROW_HEIGHT
} from './utils.js';
import { addCalculationToHistory, computeResultString } from './history.js';
import { setupVoiceReader, leerEnVoz, speakPraise, speakRetry, stopSpeaking } from './voiceAssistant.js';
import { launchConfetti } from './confetti.js';
import { Icons } from './icons.js';

// Paleta lúdica para arcos de comprobación (inspirada en cuaderno escolar)
const VERIFY_ROW_COLORS = ['#8b5cf6', '#ec4899', '#0ea5e9', '#f59e0b', '#14b8a6'];
const VERIFY_RESULT_COLOR = '#16a34a';

// --- ESTADO GLOBAL DEL MÓDULO ---
export let currentCalculationData = null;
export let procedureSteps = [];
export let hasExplainedPaddingZero = false;

let currentCalculationId = 0;
let isPaused = false;
let pauseResolvers = [];
let activeStepCursor = -1;
let currentMetrics = null;
let isShowingResult = false;

/**
 * Resetea todo el estado de cálculo y cancela animaciones activas.
 */
export function resetCalculationState() {
    currentCalculationId++;
    isPaused = false;
    isShowingResult = false;
    flushPauseResolvers();
    setPracticeLockUI(false);
    currentCalculationData = null;
    procedureSteps = [];
    hasExplainedPaddingZero = false;
    activeStepCursor = -1;
    currentMetrics = null;
    stopSpeaking();
    if (Elements.svg) Elements.svg.innerHTML = '';
    if (Elements.procedureList) {
        Elements.procedureList.innerHTML = '<li class="panel-empty">Aquí verás cada paso.</li>';
    }
    if (Elements.verificationBanner) {
        Elements.verificationBanner.classList.add('hidden');
        Elements.verificationBanner.textContent = '';
    }
}

function flushPauseResolvers() {
    while (pauseResolvers.length > 0) {
        pauseResolvers.shift()();
    }
}

async function waitWhilePaused(myCalcId) {
    while (isPaused && currentCalculationId === myCalcId) {
        await new Promise((resolve) => pauseResolvers.push(resolve));
    }
}

async function controlledSleep(ms, myCalcId) {
    const slice = 100;
    let remaining = ms;
    while (remaining > 0) {
        if (currentCalculationId !== myCalcId) return false;
        await waitWhilePaused(myCalcId);
        if (currentCalculationId !== myCalcId) return false;
        const step = Math.min(slice, remaining);
        await sleep(step);
        remaining -= step;
    }
    return currentCalculationId === myCalcId;
}

export function togglePause() {
    if (!currentCalculationData) return;
    isPaused = !isPaused;
    setPauseButtonState(isPaused);
    if (!isPaused) {
        flushPauseResolvers();
    } else {
        setExplanation('Animación en pausa. Pulsa Reanudar o usa Anterior / Siguiente.');
    }
}

function getCurrentMetrics(calcData, prelimSteps) {
    const hasExtraCol = calcData.operation === 'add' && prelimSteps.some((s) => s.isFinalCarry);
    const showRight = UIState.showLabels || (isShowingResult && UIState.showVerification);
    const showLeft = UIState.showLabels;
    return getSvgMetrics(calcData.paddedNumbers[0].length, calcData.paddedNumbers.length, hasExtraCol, {
        showLeftAnnotations: showLeft,
        showRightAnnotations: showRight
    });
}

/**
 * Redibuja la pizarra cuando el usuario activa/desactiva Etiquetas o Comprobación.
 */
export function refreshBoardVisuals() {
    if (!currentCalculationData || !isShowingResult) return;
    const prelimSteps = computeSteps(currentCalculationData, null);
    currentMetrics = getCurrentMetrics(currentCalculationData, prelimSteps);
    procedureSteps = computeSteps(currentCalculationData, currentMetrics);

    const limit = activeStepCursor >= 0 ? activeStepCursor : procedureSteps.length - 1;
    const showHighlight = limit < procedureSteps.length - 1;
    renderSnapshotUpToStep(limit, showHighlight);
    renderVerificationBanner();
    setupVoiceReaderForCurrentCalculation();
    setupProcedureHover();
}

/**
 * Construye la estructura alineada de operandos para suma o resta.
 */
export function buildCalculationData(numbers, operation = 'add') {
    let orderedNumbers = [...numbers];
    let swapped = false;

    if (operation === 'sub' && orderedNumbers.length >= 2) {
        const alignScale = orderedNumbers.reduce((max, n) => Math.max(max, (n.split('.')[1] || '').length), 0);
        const toBig = (n) => {
            const [i = '0', f = ''] = n.split('.');
            return BigInt(i + f.padEnd(alignScale, '0'));
        };
        const bigs = orderedNumbers.map(toBig);
        const totalAll = bigs.reduce((a, b) => a + b, BigInt(0));

        // Si el primero no alcanza para restar los demás, buscamos el mayor que alcance
        if (bigs[0] < totalAll - bigs[0]) {
            let maxIdx = 0;
            for (let k = 1; k < bigs.length; k++) {
                if (bigs[k] > bigs[maxIdx]) maxIdx = k;
            }
            if (maxIdx !== 0) {
                const chosen = orderedNumbers[maxIdx];
                orderedNumbers.splice(maxIdx, 1);
                orderedNumbers.unshift(chosen);
                swapped = true;
            }
        }
    }

    let maxIntLength = 0;
    let maxFracLength = 0;
    orderedNumbers.forEach((num) => {
        const parts = num.split('.');
        const intPart = parts[0] || '0';
        const fracPart = parts[1] || '';
        if (intPart.length > maxIntLength) maxIntLength = intPart.length;
        if (fracPart.length > maxFracLength) maxFracLength = fracPart.length;
    });

    const paddedNumbers = [];
    const isPaddingZeroMatrix = [];

    orderedNumbers.forEach((num) => {
        const parts = num.split('.');
        const intPart = parts[0] || '0';
        const fracPart = parts[1] || '';

        const paddedInt = intPart.padStart(maxIntLength, '0');
        const paddedFrac = fracPart.padEnd(maxFracLength, '0');
        paddedNumbers.push(paddedInt + paddedFrac);

        const rowPadding = new Array(maxIntLength + maxFracLength).fill(false);
        for (let k = 0; k < maxIntLength - intPart.length; k++) rowPadding[k] = true;
        for (let k = 0; k < maxFracLength - fracPart.length; k++) {
            rowPadding[maxIntLength + fracPart.length + k] = true;
        }
        isPaddingZeroMatrix.push(rowPadding);
    });

    return {
        operation,
        paddedNumbers,
        decimalPosition: maxFracLength,
        originalNumbers: orderedNumbers,
        isPaddingZeroMatrix,
        swapped
    };
}

function compareDecimalStrings(a, b) {
    const [aInt = '0', aFrac = ''] = a.split('.');
    const [bInt = '0', bFrac = ''] = b.split('.');
    const maxI = Math.max(aInt.length, bInt.length);
    const maxF = Math.max(aFrac.length, bFrac.length);
    const normA = aInt.padStart(maxI, '0') + aFrac.padEnd(maxF, '0');
    const normB = bInt.padStart(maxI, '0') + bFrac.padEnd(maxF, '0');
    const bigA = BigInt(normA);
    const bigB = BigInt(normB);
    return bigA < bigB ? -1 : bigA > bigB ? 1 : 0;
}

/**
 * Calcula los pasos columna por columna de forma pura.
 */
export function computeSteps(calcData, metrics) {
    const { paddedNumbers, operation = 'add' } = calcData;
    const numDigits = paddedNumbers[0].length;
    const steps = [];

    if (operation === 'sub') {
        const workingTop = paddedNumbers[0].split('').map((d) => parseInt(d, 10));
        const subRows = paddedNumbers.slice(1).map((row) => row.split('').map((d) => parseInt(d, 10)));

        for (let i = 0; i < numDigits; i++) {
            const digitIndex = numDigits - 1 - i;
            const originalTopDigit = workingTop[digitIndex];
            const bottomDigits = subRows.map((row) => row[digitIndex]);
            const bottomSum = bottomDigits.reduce((a, b) => a + b, 0);
            const borrowEvents = [];
            let borrowed = false;
            let borrowAmount = 0;

            if (workingTop[digitIndex] < bottomSum) {
                borrowed = true;
                const borrowsNeeded = Math.ceil((bottomSum - workingTop[digitIndex]) / 10);
                borrowAmount = borrowsNeeded;
                let remainingBorrow = borrowsNeeded;
                let donorIdx = digitIndex - 1;

                while (remainingBorrow > 0 && donorIdx >= 0) {
                    const oldVal = workingTop[donorIdx];
                    if (oldVal >= remainingBorrow) {
                        workingTop[donorIdx] = oldVal - remainingBorrow;
                        borrowEvents.push({ digitIndex: donorIdx, newValue: workingTop[donorIdx], isDonor: true });
                        remainingBorrow = 0;
                    } else {
                        const take = Math.ceil((remainingBorrow - oldVal) / 10);
                        workingTop[donorIdx] = oldVal + take * 10 - remainingBorrow;
                        borrowEvents.push({ digitIndex: donorIdx, newValue: workingTop[donorIdx], isIntermediate: true });
                        remainingBorrow = take;
                    }
                    donorIdx--;
                }

                // Ordenar de izquierda a derecha para dibujar el arco desde el donante más lejano
                borrowEvents.reverse();
                workingTop[digitIndex] += borrowsNeeded * 10;
                borrowEvents.push({ digitIndex, newValue: workingTop[digitIndex], isTarget: true });
            }

            const topDigit = workingTop[digitIndex];
            const resultDigit = topDigit - bottomSum;
            const x = metrics ? metrics.endX - i * metrics.columnWidth : 0;

            steps.push({
                stepIndex: i,
                digitIndex,
                originalTopDigit,
                topDigit,
                bottomDigits,
                bottomDigit: bottomSum,
                borrowAmount,
                resultDigit,
                borrowed,
                borrowEvents,
                x
            });
        }
        return steps;
    }

    // Suma
    let carry = 0;
    for (let i = 0; i < numDigits; i++) {
        const digitIndex = numDigits - 1 - i;
        let columnSum = carry;
        const digits = [];
        paddedNumbers.forEach((numStr) => {
            const d = parseInt(numStr[digitIndex], 10);
            columnSum += d;
            digits.push(d);
        });
        const resultDigit = columnSum % 10;
        const carryOut = Math.floor(columnSum / 10);
        const x = metrics ? metrics.endX - i * metrics.columnWidth : 0;

        steps.push({
            digits,
            carryIn: carry,
            sum: columnSum,
            resultDigit,
            carryOut,
            x,
            stepIndex: i
        });
        carry = carryOut;
    }

    if (carry > 0) {
        const x = metrics ? metrics.endX - numDigits * metrics.columnWidth : 0;
        steps.push({
            digits: [],
            carryIn: carry,
            sum: carry,
            resultDigit: carry,
            carryOut: 0,
            x,
            isFinalCarry: true,
            stepIndex: numDigits
        });
    }

    return steps;
}

/**
 * Calcula los datos de comprobación (suma de cifras / prueba del 9, o inversa en resta).
 */
export function computeVerificationData(calcData) {
    if (!calcData || !calcData.resultString) return null;
    if (calcData.operation === 'sub') {
        const minuendo = calcData.originalNumbers[0];
        const sustraendos = calcData.originalNumbers.slice(1);
        return {
            type: 'sub',
            minuendo,
            sustraendos,
            sustraendo: sustraendos.join(' + '),
            diferencia: calcData.resultString,
            ok: !String(calcData.resultString).startsWith('-')
        };
    }

    const rowSums = calcData.originalNumbers.map((num) => sumDigits(num));
    const totalOfRowSums = rowSums.reduce((a, b) => a + b, 0);
    const resultRowSum = sumDigits(calcData.resultString);
    const leftReduced = reduceToSingleDigit(totalOfRowSums);
    const rightReduced = reduceToSingleDigit(resultRowSum);

    return {
        type: 'add',
        rowSums,
        totalOfRowSums,
        resultRowSum,
        leftReduced,
        rightReduced,
        ok: leftReduced.value === rightReduced.value
    };
}

/**
 * Inicia una nueva operación o repite una existente.
 */
export async function startCalculation(numbers, replayData = null) {
    currentCalculationId++;
    const myCalcId = currentCalculationId;
    isPaused = false;
    isShowingResult = false;
    flushPauseResolvers();
    stopSpeaking();
    setPauseButtonState(false);

    setUIMode('calculating');
    if (Elements.procedureList) {
        Elements.procedureList.innerHTML = '<li class="panel-empty">Resolviendo columna por columna...</li>';
    }
    hasExplainedPaddingZero = false;

    let calculationData;
    if (replayData) {
        calculationData = { ...replayData, operation: replayData.operation === 'sub' ? 'sub' : 'add' };
        if (!calculationData.resultString) {
            calculationData.resultString = computeResultString(calculationData);
        }
    } else {
        calculationData = buildCalculationData(numbers, UIState.operation);
        calculationData.resultString = computeResultString(calculationData);
        // En Modo Práctica no guardamos en el historial hasta que el niño termine (¡sin spoilear!)
        if (!UIState.isPracticeMode) {
            addCalculationToHistory(calculationData);
        }
    }

    // Bloquear historial y controles de salto mientras resuelve en Modo Práctica
    setPracticeLockUI(UIState.isPracticeMode);

    currentCalculationData = calculationData;
    const { paddedNumbers, decimalPosition, operation } = currentCalculationData;
    const prelimSteps = computeSteps(currentCalculationData, null);
    currentMetrics = getCurrentMetrics(currentCalculationData, prelimSteps);
    procedureSteps = computeSteps(currentCalculationData, currentMetrics);

    if (calculationData.swapped && !replayData) {
        const opStr = calculationData.operation === 'sub' ? ' − ' : ' + ';
        setExplanation(`Acomodamos el número mayor arriba: ${calculationData.originalNumbers.map(formatDecimal).join(opStr)}.`);
        await controlledSleep(1300, myCalcId);
        if (currentCalculationId !== myCalcId) return;
    }

    // Si en resta incluso el número mayor es menor que la suma de los sustraendos, mostramos el resultado negativo exacto
    if (calculationData.operation === 'sub' && String(calculationData.resultString).startsWith('-')) {
        Elements.svg.setAttribute('viewBox', `0 0 ${currentMetrics.width} ${currentMetrics.height}`);
        Elements.svg.innerHTML = '';
        setupBaseSVG(paddedNumbers, decimalPosition, operation, calculationData.isPaddingZeroMatrix, currentMetrics, {
            showVerification: false
        });
        const absRes = currentCalculationData.resultString.slice(1).replace('.', '');
        for (let i = 0; i < absRes.length; i++) {
            const x = currentMetrics.endX - i * currentMetrics.columnWidth;
            Elements.svg.appendChild(createSvgElement('text', {
                x,
                y: currentMetrics.resultY,
                class: 'digit result-text'
            }, absRes[absRes.length - 1 - i]));
        }
        if (decimalPosition > 0) {
            const commaX = currentMetrics.endX - decimalPosition * currentMetrics.columnWidth + currentMetrics.columnWidth / 2;
            Elements.svg.appendChild(createSvgElement('text', {
                x: commaX,
                y: currentMetrics.resultY,
                class: 'decimal-point result-comma'
            }, ','));
        }
        Elements.svg.appendChild(createSvgElement('text', {
            x: currentMetrics.endX - absRes.length * currentMetrics.columnWidth,
            y: currentMetrics.resultY,
            class: 'digit plus-sign-svg minus-sign-svg'
        }, '−'));
        procedureSteps = [];
        setPracticeLockUI(false);
        finalizeCalculationView();
        setExplanation(`Los sustraendos suman más que el minuendo. El resultado exacto es ${formatDecimal(calculationData.resultString)}.`);
        return;
    }

    Elements.svg.setAttribute('viewBox', `0 0 ${currentMetrics.width} ${currentMetrics.height}`);
    Elements.svg.innerHTML = '';
    setupBaseSVG(paddedNumbers, decimalPosition, operation, calculationData.isPaddingZeroMatrix, currentMetrics, {
        showVerification: false
    });

    if (operation === 'sub') {
        await animateSubtraction(myCalcId);
    } else {
        await animateAddition(myCalcId);
    }

    if (currentCalculationId !== myCalcId) return;

    finalizeCalculationView();
}

function setPracticeLockUI(locked) {
    if (Elements.historySection) {
        Elements.historySection.classList.toggle('is-practice-locked', locked);
    }
    if (Elements.stepControls && locked) {
        Elements.stepControls.classList.add('hidden');
    }
}

function finalizeCalculationView() {
    isPaused = false;
    isShowingResult = true;
    flushPauseResolvers();
    setPauseButtonState(false);

    // Ahora sí guardamos el resultado en el historial si venía del Modo Práctica
    if (currentCalculationData && UIState.isPracticeMode) {
        addCalculationToHistory(currentCalculationData);
    }
    setPracticeLockUI(false);

    setUIMode('result');
    activeStepCursor = procedureSteps.length - 1;
    renderProcedure();
    setupVoiceReaderForCurrentCalculation();
    setupProcedureHover();
    updateStepButtonsUI();
    updateStepBadge(null);

    if (UIState.showVerification) {
        refreshBoardVisuals();
    } else {
        renderVerificationBanner();
    }
}

/**
 * Muestra un resultado completo desde el historial sin animación.
 */
export function showStaticResult(calcData) {
    if (!calcData) return;
    currentCalculationId++;
    isPaused = false;
    isShowingResult = true;
    flushPauseResolvers();
    setPracticeLockUI(false);
    stopSpeaking();
    setPauseButtonState(false);

    currentCalculationData = {
        ...calcData,
        operation: calcData.operation === 'sub' ? 'sub' : 'add'
    };
    hasExplainedPaddingZero = true;

    const prelimSteps = computeSteps(currentCalculationData, null);
    currentMetrics = getCurrentMetrics(currentCalculationData, prelimSteps);
    procedureSteps = computeSteps(currentCalculationData, currentMetrics);

    setUIMode('result');
    renderSnapshotUpToStep(procedureSteps.length - 1, false);
    activeStepCursor = procedureSteps.length - 1;

    setExplanation(`Mostrando el resultado: ${formatDecimal(currentCalculationData.resultString)}.`);
    renderProcedure();
    renderVerificationBanner();
    setupVoiceReaderForCurrentCalculation();
    setupProcedureHover();
    updateStepButtonsUI();
}

/**
 * Navega un paso hacia atrás o adelante en la pizarra.
 */
export function stepCalculation(delta) {
    if (!currentCalculationData || procedureSteps.length === 0) return;

    currentCalculationId++;
    isPaused = false;
    isShowingResult = true;
    flushPauseResolvers();
    setPracticeLockUI(false);
    setPauseButtonState(false);
    stopSpeaking();

    const maxIdx = procedureSteps.length - 1;
    let nextIdx = activeStepCursor + delta;
    if (activeStepCursor < 0) nextIdx = delta > 0 ? 0 : maxIdx;
    nextIdx = Math.max(0, Math.min(maxIdx, nextIdx));
    activeStepCursor = nextIdx;

    const prelimSteps = computeSteps(currentCalculationData, null);
    currentMetrics = getCurrentMetrics(currentCalculationData, prelimSteps);
    procedureSteps = computeSteps(currentCalculationData, currentMetrics);

    setUIMode('result');
    renderProcedure();
    setupVoiceReaderForCurrentCalculation();
    setupProcedureHover();
    renderSnapshotUpToStep(activeStepCursor, true);
    renderVerificationBanner();
    updateStepButtonsUI();
}

function updateStepButtonsUI() {
    if (!Elements.prevStepBtn || !Elements.nextStepBtn) return;
    const maxIdx = procedureSteps.length - 1;
    Elements.prevStepBtn.disabled = maxIdx < 0 || activeStepCursor <= 0;
    Elements.nextStepBtn.disabled = maxIdx < 0 || activeStepCursor >= maxIdx;
}

/**
 * Redibuja el SVG exactamente hasta el paso indicado.
 */
function renderSnapshotUpToStep(stepLimit, highlightCurrent = true) {
    const { paddedNumbers, decimalPosition, operation, isPaddingZeroMatrix } = currentCalculationData;
    const numDigits = paddedNumbers[0].length;
    const { resultY, endX, columnWidth } = currentMetrics;
    const showVerifyNow = isShowingResult && UIState.showVerification && stepLimit >= procedureSteps.length - 1;

    Elements.svg.setAttribute('viewBox', `0 0 ${currentMetrics.width} ${currentMetrics.height}`);
    Elements.svg.innerHTML = '';
    setupBaseSVG(paddedNumbers, decimalPosition, operation, isPaddingZeroMatrix, currentMetrics, {
        showVerification: showVerifyNow
    });

    const latestTopValues = new Map();
    const struckIndices = new Set();

    for (let s = 0; s <= stepLimit && s < procedureSteps.length; s++) {
        const step = procedureSteps[s];
        if (operation === 'sub') {
            if (step.borrowEvents?.length) {
                step.borrowEvents.forEach((ev) => {
                    struckIndices.add(ev.digitIndex);
                    latestTopValues.set(ev.digitIndex, ev.newValue);
                });
            }
            Elements.svg.appendChild(createSvgElement('text', {
                x: step.x,
                y: resultY,
                class: 'digit result-text'
            }, step.resultDigit));
        } else {
            Elements.svg.appendChild(createSvgElement('text', {
                x: step.x,
                y: resultY,
                class: 'digit result-text'
            }, step.resultDigit));
            if (step.carryOut > 0) {
                const carryX = endX - (step.stepIndex + 1) * columnWidth;
                drawCarryBadge(carryX, Y_CARRY, step.carryOut, false);
            }
        }
    }

    if (operation === 'sub') {
        struckIndices.forEach((dIdx) => {
            const colI = numDigits - 1 - dIdx;
            const x = endX - colI * columnWidth;
            Elements.svg.appendChild(createSvgElement('line', {
                x1: x - 13,
                y1: Y_START + 4,
                x2: x + 13,
                y2: Y_START - 28,
                class: 'strike-line'
            }));
        });
        latestTopValues.forEach((val, dIdx) => {
            const colI = numDigits - 1 - dIdx;
            const x = endX - colI * columnWidth;
            drawBorrowBadge(x, Y_CARRY, val, false);
        });
    }

    if (decimalPosition > 0 && stepLimit >= decimalPosition - 1) {
        const commaX = endX - decimalPosition * columnWidth + columnWidth / 2;
        Elements.svg.appendChild(createSvgElement('text', {
            x: commaX,
            y: resultY,
            class: 'decimal-point result-comma'
        }, ','));
    }

    // Arcos y sumas de comprobación sobre el total
    if (showVerifyNow && operation === 'add') {
        drawVerificationResultArcs(currentCalculationData, currentMetrics);
    }

    if (highlightCurrent && stepLimit >= 0 && stepLimit < procedureSteps.length) {
        const current = procedureSteps[stepLimit];
        highlightColumnByStepIndex(current.stepIndex);
        updateStepBadge(stepLimit + 1);
        setExplanation(formatLiveExplanation(current));
        markActiveProcedureItem(current.stepIndex);
    } else {
        clearColumnHighlight();
        updateStepBadge(null);
        markActiveProcedureItem(-1);
    }
}

function renderVerificationBanner() {
    const banner = Elements.verificationBanner;
    if (!banner) return;
    if (!isShowingResult || !UIState.showVerification || !currentCalculationData) {
        banner.classList.add('hidden');
        banner.textContent = '';
        return;
    }

    const data = computeVerificationData(currentCalculationData);
    if (!data) {
        banner.classList.add('hidden');
        return;
    }

    banner.innerHTML = '';
    const title = document.createElement('strong');
    title.className = 'verify-title';

    const detail = document.createElement('span');
    detail.className = 'verify-detail';

    const badge = document.createElement('span');
    badge.className = `verify-badge ${data.ok ? 'is-ok' : 'is-warn'}`;
    badge.textContent = data.ok ? '✓ ¡Correcto!' : 'Revisar';

    if (data.type === 'sub') {
        title.textContent = 'Comprobación (Prueba de la resta): ';
        const subs = data.sustraendos.map(formatDecimal).join(' + ');
        detail.textContent = `${formatDecimal(data.diferencia)} + ${subs} = ${formatDecimal(data.minuendo)}`;
    } else {
        title.textContent = 'Comprobación (Prueba del 9): ';
        const leftChain = data.leftReduced.chain.join(' → ');
        const rightChain = data.rightReduced.chain.join(' → ');
        detail.textContent = `Sumandos: ${data.rowSums.join(' + ')} = ${leftChain} · Total: ${rightChain}`;
    }

    banner.appendChild(title);
    banner.appendChild(detail);
    banner.appendChild(badge);
    banner.classList.remove('hidden');
}

function formatLiveExplanation(step) {
    const decPos = currentCalculationData.decimalPosition || 0;
    const colName = getPlaceValueLabel(step.stepIndex, decPos, false);

    if (currentCalculationData.operation === 'sub') {
        const subExpr = step.bottomDigits && step.bottomDigits.length > 1
            ? `(${step.bottomDigits.join(' + ')})`
            : `${step.bottomDigit}`;
        if (step.borrowed) {
            const pText = step.borrowAmount > 1 ? `pedimos ${step.borrowAmount} prestados` : 'pedimos 1 prestado';
            return `Columna de las ${colName}: ${pText}. ${step.topDigit} − ${subExpr} = ${step.resultDigit}.`;
        }
        return `Columna de las ${colName}: ${step.topDigit} − ${subExpr} = ${step.resultDigit}.`;
    }

    if (step.isFinalCarry) {
        return `¡Último paso! Bajamos la llevada ${step.carryIn} directamente al resultado.`;
    }
    const carryNote = step.carryIn > 0 ? ` + ${step.carryIn} (llevada)` : '';
    const outNote = step.carryOut > 0 ? ` y nos llevamos ${step.carryOut}.` : '.';
    return `Columna de las ${colName}: ${step.digits.join(' + ')}${carryNote} = ${step.sum}. Escribimos ${step.resultDigit}${outNote}`;
}

async function animateAddition(myCalcId) {
    const { decimalPosition } = currentCalculationData;
    const { resultY, endX, columnWidth } = currentMetrics;
    let practiceFirstTryAll = true;

    for (let idx = 0; idx < procedureSteps.length; idx++) {
        if (currentCalculationId !== myCalcId) return;
        const step = procedureSteps[idx];
        activeStepCursor = idx;
        highlightColumnByStepIndex(step.stepIndex);
        updateStepBadge(idx + 1);

        if (!UIState.isPracticeMode) {
            const ok = await controlledSleep(950, myCalcId);
            if (!ok) return;
        }

        if (step.isFinalCarry) {
            setExplanation(formatLiveExplanation(step));
            if (UIState.isPracticeMode) {
                const res = await requireUserInput(
                    step.x,
                    resultY,
                    step.carryIn,
                    'result',
                    `Pista: el ${step.carryIn} que nos llevamos baja directo porque ya no hay más columnas.`,
                    myCalcId
                );
                if (!res || currentCalculationId !== myCalcId) return;
                if (!res.firstTry) practiceFirstTryAll = false;
            } else {
                const ok = await controlledSleep(1050, myCalcId);
                if (!ok) return;
            }
            Elements.svg.appendChild(createSvgElement('text', {
                x: step.x,
                y: resultY,
                class: 'digit result-text anim-svg-pop'
            }, step.carryIn));
            continue;
        }

        setExplanation(formatLiveExplanation(step));

        if (UIState.isPracticeMode) {
            const hintSum = `${step.digits.join(' + ')}${step.carryIn > 0 ? ` + ${step.carryIn} que llevamos` : ''} = ${step.sum}. ¿Qué cifra va abajo?`;
            setExplanation(`¡Tu turno! Columna de las ${getPlaceValueLabel(step.stepIndex, decimalPosition, false)}.`);
            const res = await requireUserInput(step.x, resultY, step.resultDigit, 'result', hintSum, myCalcId);
            if (!res || currentCalculationId !== myCalcId) return;
            if (!res.firstTry) practiceFirstTryAll = false;
        }

        Elements.svg.appendChild(createSvgElement('text', {
            x: step.x,
            y: resultY,
            class: 'digit result-text anim-svg-pop'
        }, step.resultDigit));

        if (step.carryOut > 0) {
            const carryX = endX - (step.stepIndex + 1) * columnWidth;

            if (UIState.isPracticeMode) {
                setExplanation(`¡Bien! Como la suma dio ${step.sum}, ¿cuánto nos llevamos a la siguiente columna?`);
                const res = await requireUserInput(
                    carryX,
                    Y_CARRY,
                    step.carryOut,
                    'carry',
                    `Pista: en ${step.sum}, la cifra de las decenas (${step.carryOut}) es la que nos llevamos.`,
                    myCalcId
                );
                if (!res || currentCalculationId !== myCalcId) return;
                if (!res.firstTry) practiceFirstTryAll = false;
            }

            drawCarryArcArrow(step.x, Y_CARRY + 16, carryX, Y_CARRY);
            drawCarryBadge(carryX, Y_CARRY, step.carryOut, true);
        }

        if (decimalPosition > 0 && step.stepIndex === decimalPosition - 1) {
            const commaX = endX - decimalPosition * columnWidth + columnWidth / 2;
            Elements.svg.appendChild(createSvgElement('text', {
                x: commaX,
                y: resultY,
                class: 'decimal-point result-comma anim-svg-pop'
            }, ','));
        }

        if (!UIState.isPracticeMode) {
            const ok = await controlledSleep(1150, myCalcId);
            if (!ok) return;
        } else {
            await sleep(320);
        }
    }

    if (currentCalculationId !== myCalcId) return;

    clearColumnHighlight();
    updateStepBadge(null);
    if (UIState.isPracticeMode) {
        addPracticeReward(practiceFirstTryAll);
        const bonus = practiceFirstTryAll ? ' (+2 estrellas, al primer intento)' : ' (+1 estrella)';
        setExplanation(`¡Felicitaciones! Resultado: ${formatDecimal(currentCalculationData.resultString)}${bonus}`);
        leerEnVoz('¡Felicitaciones! ¡Lo lograste!');
        launchConfetti();
    } else {
        setExplanation(`¡Listo! El resultado es ${formatDecimal(currentCalculationData.resultString)}.`);
    }
}

async function animateSubtraction(myCalcId) {
    const { paddedNumbers, decimalPosition } = currentCalculationData;
    const numDigits = paddedNumbers[0].length;
    const { resultY, endX, columnWidth } = currentMetrics;
    const topOverlays = new Map();
    let practiceFirstTryAll = true;

    const updateBorrowVisuals = (events) => {
        if (events.length >= 2) {
            const donor = events[0];
            const target = events[events.length - 1];
            const donorX = endX - (numDigits - 1 - donor.digitIndex) * columnWidth;
            const targetX = endX - (numDigits - 1 - target.digitIndex) * columnWidth;
            drawCarryArcArrow(donorX, Y_CARRY - 4, targetX, Y_CARRY - 4, true);
        }

        events.forEach((ev) => {
            const colI = numDigits - 1 - ev.digitIndex;
            const x = endX - colI * columnWidth;

            if (!topOverlays.has(ev.digitIndex)) {
                Elements.svg.appendChild(createSvgElement('line', {
                    x1: x - 13,
                    y1: Y_START + 4,
                    x2: x + 13,
                    y2: Y_START - 28,
                    class: 'strike-line'
                }));
            }
            const existing = topOverlays.get(ev.digitIndex);
            if (existing) existing.remove();
            const group = drawBorrowBadge(x, Y_CARRY, ev.newValue, true);
            topOverlays.set(ev.digitIndex, group);
        });
    };

    for (let idx = 0; idx < procedureSteps.length; idx++) {
        if (currentCalculationId !== myCalcId) return;
        const step = procedureSteps[idx];
        activeStepCursor = idx;
        highlightColumnByStepIndex(step.stepIndex);
        updateStepBadge(idx + 1);

        if (!UIState.isPracticeMode) {
            const ok = await controlledSleep(950, myCalcId);
            if (!ok) return;
        }

        if (step.borrowed && step.borrowEvents.length > 0) {
            const subLabel = step.bottomDigits && step.bottomDigits.length > 1
                ? `${step.bottomDigit} (${step.bottomDigits.join(' + ')})`
                : `${step.bottomDigit}`;
            const pText = step.borrowAmount > 1 ? `¡Pedimos ${step.borrowAmount} prestados!` : '¡Pedimos 1 prestado!';
            setExplanation(`En las ${getPlaceValueLabel(step.stepIndex, decimalPosition, false)}, ${step.originalTopDigit} es menor que ${subLabel}. ${pText}`);
            updateBorrowVisuals(step.borrowEvents);
            if (!UIState.isPracticeMode) {
                const ok = await controlledSleep(1100, myCalcId);
                if (!ok) return;
            }
        }

        setExplanation(formatLiveExplanation(step));

        if (UIState.isPracticeMode) {
            const hint = `Pista: ${step.topDigit} − ${step.bottomDigit} = ${step.resultDigit}.`;
            setExplanation(`¡Tu turno! ¿Cuánto es ${step.topDigit} − ${step.bottomDigit}?`);
            const res = await requireUserInput(step.x, resultY, step.resultDigit, 'result', hint, myCalcId);
            if (!res || currentCalculationId !== myCalcId) return;
            if (!res.firstTry) practiceFirstTryAll = false;
        }

        Elements.svg.appendChild(createSvgElement('text', {
            x: step.x,
            y: resultY,
            class: 'digit result-text anim-svg-pop'
        }, step.resultDigit));

        if (decimalPosition > 0 && step.stepIndex === decimalPosition - 1) {
            const commaX = endX - decimalPosition * columnWidth + columnWidth / 2;
            Elements.svg.appendChild(createSvgElement('text', {
                x: commaX,
                y: resultY,
                class: 'decimal-point result-comma anim-svg-pop'
            }, ','));
        }

        if (!UIState.isPracticeMode) {
            const ok = await controlledSleep(1150, myCalcId);
            if (!ok) return;
        } else {
            await sleep(320);
        }
    }

    if (currentCalculationId !== myCalcId) return;

    clearColumnHighlight();
    updateStepBadge(null);
    if (UIState.isPracticeMode) {
        addPracticeReward(practiceFirstTryAll);
        const bonus = practiceFirstTryAll ? ' (+2 estrellas, al primer intento)' : ' (+1 estrella)';
        setExplanation(`¡Excelente resta! Resultado: ${formatDecimal(currentCalculationData.resultString)}${bonus}`);
        leerEnVoz('¡Excelente! ¡Terminaste la resta!');
        launchConfetti();
    } else {
        setExplanation(`¡Listo! El resultado de la resta es ${formatDecimal(currentCalculationData.resultString)}.`);
    }
}

/**
 * Dibuja un círculo naranja con el dígito llevado.
 */
function drawCarryBadge(cx, cy, value, animate = false) {
    const g = createSvgElement('g', { class: `carry-badge-group${animate ? ' anim-svg-pop' : ''}` });
    const r = String(value).length > 1 ? 15 : 13;
    g.appendChild(createSvgElement('circle', { cx, cy, r, class: 'carry-badge-circle' }));
    g.appendChild(createSvgElement('text', { x: cx, y: cy + 5.5, class: 'carry-badge-text' }, value));
    Elements.svg.appendChild(g);
    return g;
}

/**
 * Dibuja un círculo morado con el dígito actualizado al pedir prestado.
 */
function drawBorrowBadge(cx, cy, value, animate = false) {
    const g = createSvgElement('g', { class: `borrow-badge-group${animate ? ' anim-svg-pop' : ''}` });
    const r = String(value).length > 1 ? 15 : 13;
    g.appendChild(createSvgElement('circle', { cx, cy, r, class: 'borrow-badge-circle' }));
    g.appendChild(createSvgElement('text', { x: cx, y: cy + 5.5, class: 'borrow-badge-text' }, value));
    Elements.svg.appendChild(g);
    return g;
}

/**
 * Dibuja un pequeño arco punteado conectando la columna origen con la llevada/préstamo.
 */
function drawCarryArcArrow(fromX, fromY, toX, toY, isBorrow = false) {
    const midX = (fromX + toX) / 2;
    const peakY = Math.min(fromY, toY) - 18;
    const path = createSvgElement('path', {
        d: `M ${fromX} ${fromY - 10} Q ${midX} ${peakY} ${toX + (isBorrow ? -6 : 6)} ${toY - 12}`,
        class: isBorrow ? 'borrow-arc-arrow' : 'carry-arc-arrow'
    });
    Elements.svg.appendChild(path);
}

/**
 * Actualiza el pill flotante "Paso X" del lado izquierdo.
 */
function updateStepBadge(stepNumber) {
    const badge = Elements.svg?.querySelector('#step-badge-group');
    if (!badge) return;
    if (!stepNumber || !UIState.showLabels) {
        badge.setAttribute('opacity', '0');
        return;
    }
    badge.setAttribute('opacity', '1');
    const txt = badge.querySelector('#step-badge-text');
    if (txt) txt.textContent = `Paso ${stepNumber}`;
}

/**
 * Dibuja una flecha horizontal limpia con punta triangular.
 */
function createArrow(x1, y1, x2, y2, colorClass, inlineColor = null) {
    const g = createSvgElement('g', { class: `textbook-arrow ${colorClass}` });
    const attrs = { x1, y1, x2, y2, class: 'arrow-line' };
    if (inlineColor) attrs.stroke = inlineColor;
    g.appendChild(createSvgElement('line', attrs));

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const size = 6.5;
    const p1x = x2 - size * Math.cos(angle - Math.PI / 6);
    const p1y = y2 - size * Math.sin(angle - Math.PI / 6);
    const p2x = x2 - size * Math.cos(angle + Math.PI / 6);
    const p2y = y2 - size * Math.sin(angle + Math.PI / 6);
    const headAttrs = {
        d: `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
        class: 'arrow-head'
    };
    if (inlineColor) headAttrs.stroke = inlineColor;
    g.appendChild(createSvgElement('path', headAttrs));
    return g;
}

/**
 * Dibuja arcos curvos debajo de cada dígito de una fila (como la comprobación escolar).
 */
function drawRowVerificationArcs(rowDigits, rowY, decimalPos, numDigits, endX, columnWidth, color, rightLabelValue) {
    const g = createSvgElement('g', { class: 'verify-arcs-group anim-svg-pop' });
    const arcY = rowY + 8;
    const arcDepth = 9;

    let minArcX = Infinity;
    let maxArcX = -Infinity;

    for (let i = 0; i < rowDigits.length; i++) {
        const x = endX - i * columnWidth;
        const half = columnWidth * 0.4;
        const startX = x - half;
        const endArcX = x + half;
        if (startX < minArcX) minArcX = startX;
        if (endArcX > maxArcX) maxArcX = endArcX;

        g.appendChild(createSvgElement('path', {
            d: `M ${startX.toFixed(1)} ${arcY} Q ${x.toFixed(1)} ${(arcY + arcDepth).toFixed(1)} ${endArcX.toFixed(1)} ${arcY}`,
            fill: 'none',
            stroke: color,
            'stroke-width': '2.6',
            'stroke-linecap': 'round'
        }));
    }

    const arrowStartX = maxArcX + 10;
    const arrowEndX = arrowStartX + 34;
    g.appendChild(createArrow(arrowStartX, rowY - 10, arrowEndX, rowY - 10, 'verify-arrow', color));
    g.appendChild(createSvgElement('text', {
        x: arrowEndX + 10,
        y: rowY - 2,
        class: 'verify-sum-value',
        fill: color
    }, String(rightLabelValue)));

    Elements.svg.appendChild(g);
}

function drawVerificationResultArcs(calcData, metrics) {
    const { decimalPosition, resultString } = calcData;
    const { endX, columnWidth, resultY } = metrics;
    const resultDigitsOnly = resultString.replace('-', '').replace('.', '');
    const resultSum = sumDigits(resultString);
    drawRowVerificationArcs(
        resultDigitsOnly.split(''),
        resultY,
        decimalPosition,
        resultDigitsOnly.length,
        endX,
        columnWidth,
        VERIFY_RESULT_COLOR,
        resultSum
    );
}

/**
 * Input flotante interactivo sobre el SVG para el Modo Práctica.
 */
async function requireUserInput(x, y, correctAnswer, type, hintText, myCalcId) {
    return new Promise((resolve) => {
        const expectedLen = String(correctAnswer).length;
        const boxWidth = Math.max(42, expectedLen * 24 + 14);
        const boxHeight = 46;

        const fo = createSvgElement('foreignObject', {
            x: x - boxWidth / 2,
            y: y - boxHeight / 2 - 4,
            width: boxWidth,
            height: boxHeight,
            style: 'overflow: visible;'
        });

        const wrapper = document.createElement('div');
        wrapper.className = 'practice-input-wrapper';

        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'numeric';
        input.autocomplete = 'off';
        input.maxLength = expectedLen;
        input.className = `practice-input-overlay ${type === 'carry' ? 'is-carry' : ''}`;
        input.setAttribute('aria-label', type === 'carry' ? 'Ingresa la llevada' : 'Ingresa el resultado de la columna');

        wrapper.appendChild(input);
        fo.appendChild(wrapper);
        Elements.svg.appendChild(fo);

        setTimeout(() => {
            if (fo.isConnected) input.focus();
        }, 50);

        let attempts = 0;

        function checkAnswer() {
            if (currentCalculationId !== myCalcId) {
                if (fo.parentNode) fo.parentNode.removeChild(fo);
                resolve(null);
                return;
            }
            if (input.value === '') return;

            if (parseInt(input.value, 10) === correctAnswer) {
                speakPraise();
                if (fo.parentNode) fo.parentNode.removeChild(fo);
                resolve({ firstTry: attempts === 0 });
            } else {
                attempts++;
                resetPracticeStreak();
                input.classList.remove('shake-error');
                void input.offsetWidth;
                input.classList.add('shake-error');
                input.value = '';

                if (attempts >= 2 && hintText) {
                    setExplanation(hintText);
                    leerEnVoz(hintText);
                } else {
                    speakRetry();
                }
            }
        }

        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') checkAnswer();
        });

        input.addEventListener('input', () => {
            input.value = input.value.replace(/[^0-9]/g, '');
            if (input.value.length >= expectedLen) checkAnswer();
        });
    });
}

function setupBaseSVG(paddedNumbers, decimalPos, operation, isPaddingZeroMatrix, metrics, options = {}) {
    const { showVerification = false } = options;
    const isSub = operation === 'sub';
    const numDigits = paddedNumbers[0].length;
    const numRows = paddedNumbers.length;
    const { endX, columnWidth, digitsStartX, lineY, resultY, signX } = metrics;

    // Resaltado redondeado de columna activa
    Elements.svg.appendChild(createSvgElement('rect', {
        id: 'highlight-rect',
        x: -1000,
        y: Y_LABELS - 16,
        width: columnWidth,
        height: resultY - Y_LABELS + 28,
        rx: 12,
        class: 'highlight-rect'
    }));

    // Guía vertical punteada en la coma decimal
    if (decimalPos > 0) {
        const commaX = endX - decimalPos * columnWidth + columnWidth / 2;
        Elements.svg.appendChild(createSvgElement('line', {
            x1: commaX,
            y1: Y_LABELS + 10,
            x2: commaX,
            y2: resultY + 10,
            class: 'decimal-guide'
        }));
    }

    // Etiquetas de valor posicional (U, D, C, d, c...)
    for (let i = 0; i < numDigits; i++) {
        const x = endX - i * columnWidth;
        const label = getPlaceValueLabel(i, decimalPos, true);
        const typeClass = i < decimalPos ? 'label-decimal' : 'label-integer';
        Elements.svg.appendChild(createSvgElement('text', {
            x,
            y: Y_LABELS,
            class: `place-value-label ${typeClass}`
        }, label));
    }

    // Pill "Paso X" a la izquierda (oculto cuando no hay paso activo)
    const stepBadge = createSvgElement('g', { id: 'step-badge-group', opacity: '0', class: 'step-badge-group' });
    stepBadge.appendChild(createSvgElement('rect', {
        x: 10,
        y: Y_START - 34,
        width: 78,
        height: 30,
        rx: 10,
        class: 'step-badge-rect'
    }));
    stepBadge.appendChild(createSvgElement('text', {
        id: 'step-badge-text',
        x: 49,
        y: Y_START - 13,
        class: 'step-badge-text'
    }, 'Paso 1'));
    stepBadge.appendChild(createSvgElement('path', {
        d: `M 49 ${Y_START} Q 52 ${Y_START + 22} 84 ${Y_START + 20}`,
        class: 'step-badge-arrow'
    }));
    Elements.svg.appendChild(stepBadge);

    // Signo clásico (+ verde / − rojo como en el boceto)
    const opY = Y_START + (numRows - 1) * ROW_HEIGHT;
    Elements.svg.appendChild(createSvgElement('text', {
        x: signX,
        y: opY,
        class: `digit plus-sign-svg${isSub ? ' minus-sign-svg' : ''}`
    }, isSub ? '−' : '+'));

    // Anotación "Signo" en margen izquierdo (solo si showLabels está activo)
    if (UIState.showLabels) {
        const labelX = 52;
        const labelY = opY - 26;
        Elements.svg.appendChild(createSvgElement('text', {
            x: labelX,
            y: labelY - 6,
            class: 'part-label part-label-sign'
        }, 'Signo'));
        Elements.svg.appendChild(createArrow(labelX + 26, labelY + 2, signX - 16, opY - 12, 'arrow-sign'));
    }

    // Operandos grandes, redondeados y alineados
    paddedNumbers.forEach((numStr, rowIndex) => {
        const y = Y_START + rowIndex * ROW_HEIGHT;
        const padRow = isPaddingZeroMatrix?.[rowIndex] || null;
        const rowColorClass = rowIndex % 2 === 0 ? 'num1-text' : 'num2-text';

        for (let i = 0; i < numDigits; i++) {
            const digitIndex = numDigits - 1 - i;
            const x = endX - i * columnWidth;
            const digit = numStr[digitIndex];
            const isPad = padRow && padRow[digitIndex];

            if (decimalPos > 0 && i === decimalPos) {
                Elements.svg.appendChild(createSvgElement('text', {
                    x: x + columnWidth / 2,
                    y,
                    class: 'decimal-point'
                }, ','));
            }

            Elements.svg.appendChild(createSvgElement('text', {
                x,
                y,
                class: `digit operand-digit ${rowColorClass}${isPad ? ' padding-zero' : ''}`
            }, digit));
        }

        // Lado derecho: o comprobación con arcos, o etiquetas clásicas ("Sumando" / "Minuendo")
        if (showVerification && !isSub) {
            const rowSum = sumDigits(numStr);
            const rowColor = VERIFY_ROW_COLORS[rowIndex % VERIFY_ROW_COLORS.length];
            drawRowVerificationArcs(numStr.split(''), y, decimalPos, numDigits, endX, columnWidth, rowColor, rowSum);
        } else if (UIState.showLabels) {
            const arrowStartX = endX + columnWidth * 0.52;
            const arrowEndX = arrowStartX + 28;
            const roleText = isSub
                ? (rowIndex === 0 ? 'Minuendo' : 'Sustraendo')
                : 'Sumando';
            Elements.svg.appendChild(createArrow(arrowStartX, y - 12, arrowEndX, y - 12, 'arrow-part'));
            Elements.svg.appendChild(createSvgElement('text', {
                x: arrowEndX + 8,
                y: y - 5,
                class: 'part-label'
            }, roleText));
        }
    });

    // Línea horizontal gruesa y redondeada (clásica de cuaderno)
    const lineStartX = signX - 20;
    const lineEndX = endX + columnWidth * 0.5;
    Elements.svg.appendChild(createSvgElement('line', {
        x1: lineStartX,
        y1: lineY,
        x2: lineEndX,
        y2: lineY,
        class: 'sum-line-svg'
    }));

    // Etiqueta del total / diferencia en margen derecho
    if (UIState.showLabels && !(showVerification && !isSub)) {
        const arrowStartX = endX + columnWidth * 0.52;
        const arrowEndX = arrowStartX + 28;
        Elements.svg.appendChild(createArrow(arrowStartX, resultY - 12, arrowEndX, resultY - 12, 'arrow-total'));
        Elements.svg.appendChild(createSvgElement('text', {
            x: arrowEndX + 8,
            y: resultY - 5,
            class: 'part-label part-label-total'
        }, isSub ? 'Diferencia' : 'Suma o Total'));
    }
}

export function renderProcedure() {
    if (!Elements.procedureList || !Elements.procedureSection) return;
    Elements.procedureList.innerHTML = '';

    if (procedureSteps.length === 0) {
        Elements.procedureList.innerHTML = '<li class="panel-empty">Aquí verás cada paso.</li>';
        return;
    }

    Elements.procedureSection.classList.remove('hidden');
    const isSub = currentCalculationData?.operation === 'sub';
    const decPos = currentCalculationData?.decimalPosition || 0;

    procedureSteps.forEach((step, index) => {
        const li = document.createElement('li');
        li.className = 'anim-pop-in';
        li.setAttribute('role', 'button');
        li.setAttribute('tabindex', '0');
        li.style.animationDelay = `${Math.min(index, 12) * 45}ms`;
        li.dataset.stepIndex = String(step.stepIndex);

        const textSpan = document.createElement('span');
        textSpan.className = 'procedure-text';

        const stepNum = document.createElement('strong');
        stepNum.textContent = `Paso ${index + 1}: `;
        textSpan.appendChild(stepNum);

        if (isSub) {
            const colName = getPlaceValueLabel(step.stepIndex, decPos, false);
            const borrowText = step.borrowed
                ? ` (pidiendo ${step.borrowAmount > 1 ? `${step.borrowAmount} prestados` : '1 prestado'})`
                : '';
            const subExpr = step.bottomDigits && step.bottomDigits.length > 1
                ? `(${step.bottomDigits.join(' + ')})`
                : `${step.bottomDigit}`;
            textSpan.appendChild(document.createTextNode(
                `Columna de las ${colName}${borrowText}. ${step.topDigit} − ${subExpr} = ${step.resultDigit}.`
            ));
        } else if (step.isFinalCarry) {
            const label = document.createElement('strong');
            label.textContent = 'Llevada final: ';
            textSpan.appendChild(label);
            textSpan.appendChild(document.createTextNode(`El ${step.carryIn} baja directamente al resultado.`));
        } else {
            const colName = getPlaceValueLabel(step.stepIndex, decPos, false);
            let detail = `Columna de las ${colName}. Se suma ${step.digits.join(' + ')}`;
            if (step.carryIn > 0) detail += ` + ${step.carryIn} (llevada)`;
            detail += ` = ${step.sum}. Se escribe ${step.resultDigit}`;
            if (step.carryOut > 0) detail += ` y se lleva ${step.carryOut}`;
            detail += '.';
            textSpan.appendChild(document.createTextNode(detail));
        }

        const speaker = document.createElement('span');
        speaker.className = 'speaker-icon';
        speaker.setAttribute('aria-hidden', 'true');
        speaker.innerHTML = Icons.megaphone;

        li.appendChild(textSpan);
        li.appendChild(speaker);
        Elements.procedureList.appendChild(li);
    });
}

function markActiveProcedureItem(stepIndex) {
    if (!Elements.procedureList) return;
    Elements.procedureList.querySelectorAll('li').forEach((li) => {
        li.classList.toggle('active-step', parseInt(li.dataset.stepIndex, 10) === stepIndex);
    });
}

function highlightColumnByStepIndex(stepIndex) {
    const rect = Elements.svg?.querySelector('#highlight-rect');
    const stepData = procedureSteps.find((s) => s.stepIndex === stepIndex);
    if (rect && stepData && currentMetrics) {
        rect.setAttribute('x', stepData.x - currentMetrics.columnWidth / 2);
    }
}

function clearColumnHighlight() {
    const rect = Elements.svg?.querySelector('#highlight-rect');
    if (rect) rect.setAttribute('x', -1000);
}

function setupVoiceReaderForCurrentCalculation() {
    setupVoiceReader(
        procedureSteps,
        currentCalculationData,
        hasExplainedPaddingZero,
        (val) => { hasExplainedPaddingZero = val; },
        (stepIndex) => {
            highlightColumnByStepIndex(stepIndex);
            const idx = procedureSteps.findIndex((s) => s.stepIndex === stepIndex);
            if (idx !== -1) updateStepBadge(idx + 1);
        },
        () => {
            clearColumnHighlight();
            updateStepBadge(null);
        }
    );
}

export function setupProcedureHover() {
    if (!Elements.procedureList) return;
    Elements.procedureList.removeEventListener('mouseover', handleMouseOverProcedure);
    Elements.procedureList.removeEventListener('mouseout', handleMouseOutProcedure);
    Elements.procedureList.addEventListener('mouseover', handleMouseOverProcedure);
    Elements.procedureList.addEventListener('mouseout', handleMouseOutProcedure);
}

function handleMouseOverProcedure(e) {
    const li = e.target.closest('li');
    if (li && li.dataset.stepIndex) {
        const sIdx = parseInt(li.dataset.stepIndex, 10);
        highlightColumnByStepIndex(sIdx);
        const pos = procedureSteps.findIndex((s) => s.stepIndex === sIdx);
        if (pos !== -1) updateStepBadge(pos + 1);
    }
}

function handleMouseOutProcedure() {
    if (!Elements.procedureList?.querySelector('li.speaking')) {
        clearColumnHighlight();
        updateStepBadge(null);
    }
}
