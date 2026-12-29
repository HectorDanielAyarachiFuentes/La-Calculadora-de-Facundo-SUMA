// js/ui.js

import { setExplanation, formatDecimal, normalizeNumberString, STATS_STORAGE_KEY } from './utils.js';

// --- 1. SELECCIÓN DE ELEMENTOS ---
export const Elements = {
    numberInput: document.getElementById('numberInput'),
    addBtn: document.getElementById('addBtn'),
    calculateBtn: document.getElementById('calculateBtn'),
    calculateBtnText: document.getElementById('calculateBtnText'),
    resetBtn: document.getElementById('resetBtn'),
    resetBtnText: document.getElementById('resetBtnText'),
    replayBtn: document.getElementById('replayBtn'),
    downloadBtn: document.getElementById('downloadBtn'),
    speedBtns: document.querySelectorAll('.speed-btn'),
    opBtns: document.querySelectorAll('.op-btn'),
    genBtns: document.querySelectorAll('.gen-btn'),
    stepControls: document.getElementById('step-controls'),
    prevStepBtn: document.getElementById('prevStepBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    pauseBtnIcon: document.getElementById('pauseBtnIcon'),
    pauseBtnText: document.getElementById('pauseBtnText'),
    nextStepBtn: document.getElementById('nextStepBtn'),
    svg: document.getElementById('calculation-svg'),
    explanationText: document.getElementById('explanation-text'),
    historyList: document.getElementById('history-list'),
    historySection: document.getElementById('history-section'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn'),
    operandsContainer: document.getElementById('operands-container'),
    inputContainer: document.getElementById('input-container'),
    procedureSection: document.getElementById('procedure-section'),
    procedureList: document.getElementById('procedure-list'),
    motivationForKidBtn: document.getElementById('motivationForKid'),
    motivationForAdultBtn: document.getElementById('motivationForAdult'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    practiceModeToggle: document.getElementById('practiceModeToggle'),
    practiceStats: document.getElementById('practice-stats'),
    statStars: document.getElementById('stat-stars'),
    statStreak: document.getElementById('stat-streak'),
    shareBtn: document.getElementById('share-btn'),
    boardToolbar: document.getElementById('board-toolbar'),
    toggleLabelsBtn: document.getElementById('toggleLabelsBtn'),
    toggleVerifyBtn: document.getElementById('toggleVerifyBtn'),
    verificationBanner: document.getElementById('verification-banner'),
};

// --- 2. ESTADO GLOBAL DE UI ---
export const UIState = {
    numbersToSum: [],
    editingIndex: null,
    isPracticeMode: false,
    operation: 'add', // 'add' | 'sub'
    showLabels: true,
    showVerification: false,
    practiceStats: {
        stars: 0,
        streak: 0,
    },
};

export function loadPracticeStats() {
    try {
        const saved = localStorage.getItem(STATS_STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            UIState.practiceStats.stars = Number(parsed.stars) || 0;
            UIState.practiceStats.streak = Number(parsed.streak) || 0;
        }
    } catch {
        // Ignorar errores de almacenamiento
    }
    updatePracticeStatsUI();
}

export function savePracticeStats() {
    try {
        localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(UIState.practiceStats));
    } catch {
        // Ignorar
    }
    updatePracticeStatsUI();
}

export function updatePracticeStatsUI() {
    if (Elements.statStars) Elements.statStars.textContent = String(UIState.practiceStats.stars);
    if (Elements.statStreak) Elements.statStreak.textContent = String(UIState.practiceStats.streak);
    if (Elements.practiceStats) {
        Elements.practiceStats.classList.toggle('hidden', !UIState.isPracticeMode);
    }
}

export function addPracticeReward(firstTry) {
    UIState.practiceStats.stars += firstTry ? 2 : 1;
    UIState.practiceStats.streak += 1;
    savePracticeStats();
}

export function resetPracticeStreak() {
    UIState.practiceStats.streak = 0;
    savePracticeStats();
}

// --- 3. LÓGICA DE OPERACIÓN Y ENTRADA ---

export function updateOperationLabels() {
    const isSub = UIState.operation === 'sub';
    if (Elements.calculateBtnText) Elements.calculateBtnText.textContent = isSub ? '¡A Restar!' : '¡A Sumar!';
    if (Elements.resetBtnText) Elements.resetBtnText.textContent = isSub ? 'Nueva Resta' : 'Nueva Suma';
    if (Elements.operandsContainer) {
        Elements.operandsContainer.classList.toggle('is-subtract', isSub);
    }
    Elements.opBtns.forEach((btn) => {
        const active = btn.dataset.op === UIState.operation;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
}

export function addNumber(renderOperandsCallback) {
    if (UIState.operation === 'sub' && UIState.numbersToSum.length >= 2) {
        setExplanation('La resta visual usa 2 números. Borra o edita uno para cambiarlos.');
        return;
    }

    const normalized = normalizeNumberString(Elements.numberInput.value);
    if (normalized !== null) {
        UIState.numbersToSum.push(normalized);
        renderOperandsCallback();
        Elements.numberInput.value = '';
        Elements.numberInput.focus();
    } else {
        setExplanation(`"${Elements.numberInput.value}" no es un número válido.`);
    }
}

export function renderOperands(handleSaveEditCallback) {
    if (!Elements.operandsContainer) return;
    Elements.operandsContainer.innerHTML = '';

    const isSub = UIState.operation === 'sub';

    if (UIState.numbersToSum.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = isSub ? 'Tu resta aparecerá aquí' : 'Tu suma aparecerá aquí';
        Elements.operandsContainer.appendChild(empty);
    } else {
        const sheet = document.createElement('div');
        sheet.className = 'classic-input-sheet';

        UIState.numbersToSum.forEach((num, index) => {
            const isLast = index === UIState.numbersToSum.length - 1;
            const showSign = isLast && UIState.numbersToSum.length >= 2;

            const item = document.createElement('div');
            item.className = 'operand-item anim-pop-in';
            item.style.animationDelay = `${Math.min(index, 8) * 40}ms`;

            const sign = document.createElement('span');
            sign.className = `operand-sign${showSign ? (isSub ? ' is-minus' : '') : ' is-empty'}`;
            sign.setAttribute('aria-hidden', 'true');
            sign.textContent = showSign ? (isSub ? '−' : '+') : '';
            item.appendChild(sign);

            if (index === UIState.editingIndex) {
                const input = document.createElement('input');
                input.type = 'text';
                input.inputMode = 'decimal';
                input.className = 'edit-input';
                input.value = formatDecimal(num);
                item.appendChild(input);

                setTimeout(() => {
                    input.focus();
                    input.select();
                }, 0);

                input.addEventListener('blur', handleSaveEditCallback);
                input.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        input.blur();
                    }
                    if (e.key === 'Escape') {
                        UIState.editingIndex = null;
                        renderOperands(handleSaveEditCallback);
                    }
                });
            } else {
                const text = document.createElement('span');
                text.className = 'operand-text';
                text.dataset.index = String(index);
                text.setAttribute('role', 'button');
                text.setAttribute('tabindex', '0');
                text.title = 'Haz clic para editar';
                text.textContent = formatDecimal(num);
                item.appendChild(text);
            }

            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.className = 'delete-btn';
            deleteBtn.dataset.index = String(index);
            deleteBtn.setAttribute('aria-label', `Eliminar ${formatDecimal(num)}`);
            deleteBtn.textContent = '×';
            item.appendChild(deleteBtn);

            const roleTag = document.createElement('span');
            roleTag.className = 'operand-role-tag';
            roleTag.textContent = isSub
                ? (index === 0 ? 'Minuendo' : 'Sustraendo')
                : 'Sumando';
            item.appendChild(roleTag);

            sheet.appendChild(item);
        });

        if (UIState.numbersToSum.length >= 2) {
            const divider = document.createElement('div');
            divider.className = 'classic-input-divider';
            sheet.appendChild(divider);

            const previewRow = document.createElement('div');
            previewRow.className = 'classic-input-result-row';

            const q = document.createElement('span');
            q.className = 'classic-input-result-preview';
            q.textContent = '?';

            const roleTotal = document.createElement('span');
            roleTotal.className = 'operand-role-tag is-total';
            roleTotal.textContent = isSub ? 'Diferencia' : 'Suma o Total';

            previewRow.appendChild(q);
            previewRow.appendChild(roleTotal);
            sheet.appendChild(previewRow);
        }

        Elements.operandsContainer.appendChild(sheet);
    }

    const canCalculate = isSub
        ? UIState.numbersToSum.length === 2
        : UIState.numbersToSum.length >= 2;

    Elements.calculateBtn.disabled = !canCalculate || UIState.editingIndex !== null;

    if (UIState.editingIndex !== null) {
        setExplanation('Editando... Pulsa Enter para guardar, o Esc para cancelar.');
    } else if (isSub) {
        if (UIState.numbersToSum.length === 2) {
            setExplanation('¡Listo para restar! Si el primero es menor, los acomodaremos automáticamente.');
        } else {
            setExplanation('Añade 2 números para empezar la resta.');
        }
    } else if (UIState.numbersToSum.length >= 2) {
        setExplanation('¡Listo para sumar! O sigue añadiendo números.');
    } else {
        setExplanation('Añade al menos dos números para empezar.');
    }
}

export function handleDeleteNumber(index, renderOperandsCallback) {
    UIState.editingIndex = null;
    UIState.numbersToSum.splice(index, 1);
    renderOperandsCallback();
}

export function handleEnterEditMode(index, renderOperandsCallback) {
    UIState.editingIndex = parseInt(index, 10);
    renderOperandsCallback();
}

export function handleSaveEdit(event, renderOperandsCallback) {
    const input = event.target;
    const index = UIState.editingIndex;
    if (index === null) return;

    const normalized = normalizeNumberString(input.value);
    if (normalized !== null) {
        UIState.numbersToSum[index] = normalized;
    } else {
        setExplanation(`"${input.value}" no es válido. Se restauró el valor anterior.`);
    }
    UIState.editingIndex = null;
    renderOperandsCallback();
}

/**
 * Cambia el modo visual de la interfaz.
 * @param {'input'|'calculating'|'result'} mode
 */
export function setUIMode(mode) {
    const isInput = mode === 'input';
    const isResult = mode === 'result';

    Elements.inputContainer.classList.toggle('hidden', !isInput);
    Elements.addBtn.classList.toggle('hidden', !isInput);
    Elements.calculateBtn.classList.toggle('hidden', !isInput);
    Elements.replayBtn.classList.toggle('hidden', !isResult);
    if (Elements.downloadBtn) Elements.downloadBtn.classList.toggle('hidden', !isResult);
    if (Elements.stepControls) Elements.stepControls.classList.toggle('hidden', isInput);
    if (Elements.pauseBtn) Elements.pauseBtn.classList.toggle('hidden', mode !== 'calculating');

    Elements.operandsContainer.classList.toggle('hidden', !isInput);
    Elements.svg.classList.toggle('hidden', isInput);
    if (Elements.boardToolbar) Elements.boardToolbar.classList.toggle('hidden', isInput);
    if (Elements.toggleVerifyBtn) Elements.toggleVerifyBtn.classList.toggle('hidden', !isResult);
    if (Elements.verificationBanner && (isInput || mode === 'calculating' || !UIState.showVerification)) {
        Elements.verificationBanner.classList.add('hidden');
    }

    if (isInput) {
        if (Elements.procedureList) {
            Elements.procedureList.innerHTML = '<li class="panel-empty">Aquí verás cada paso.</li>';
        }
        Elements.svg.innerHTML = '';
        if (Elements.verificationBanner) Elements.verificationBanner.textContent = '';
    }
}

export function setPauseButtonState(paused) {
    if (!Elements.pauseBtnIcon || !Elements.pauseBtnText || !Elements.pauseBtn) return;
    Elements.pauseBtnIcon.textContent = paused ? '▶️' : '⏸';
    Elements.pauseBtnText.textContent = paused ? 'Reanudar' : 'Pausar';
    Elements.pauseBtn.setAttribute('aria-label', paused ? 'Reanudar animación' : 'Pausar animación');
    Elements.pauseBtn.classList.toggle('is-paused', paused);
}

export function resetCalculator(renderOperandsCallback, resetCalculationStateCallback) {
    UIState.numbersToSum = [];
    UIState.editingIndex = null;
    resetCalculationStateCallback();
    setPauseButtonState(false);
    setUIMode('input');
    renderOperandsCallback();
}
