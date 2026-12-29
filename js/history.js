// js/history.js

import { Elements } from './ui.js';
import { HISTORY_STORAGE_KEY, formatDecimal } from './utils.js';
import { Icons } from './icons.js';

const MAX_HISTORY = 20;
let calculationHistory = [];

function saveHistoryToLocalStorage() {
    try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(calculationHistory));
    } catch {
        // Ignorar errores de cuota o modo privado
    }
}

export function loadHistory() {
    try {
        const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed)) {
                calculationHistory = parsed
                    .filter((item) => item && Array.isArray(item.originalNumbers) && Array.isArray(item.paddedNumbers))
                    .map((item) => ({
                        ...item,
                        operation: item.operation === 'sub' ? 'sub' : 'add'
                    }))
                    .slice(0, MAX_HISTORY);
            }
        }
    } catch {
        calculationHistory = [];
    }
    renderHistory();
}

export function renderHistory() {
    if (!Elements.historyList || !Elements.historySection) return;
    Elements.historyList.innerHTML = '';
    Elements.historySection.classList.remove('hidden');

    if (Elements.clearHistoryBtn) {
        Elements.clearHistoryBtn.classList.toggle('hidden', calculationHistory.length === 0);
    }

    if (calculationHistory.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'panel-empty';
        empty.textContent = 'Aún no hay operaciones.';
        Elements.historyList.appendChild(empty);
        return;
    }
    calculationHistory.forEach((calcData, index) => {
        const opSymbol = calcData.operation === 'sub' ? ' − ' : ' + ';
        const li = document.createElement('li');
        li.dataset.index = String(index);
        li.setAttribute('role', 'button');
        li.setAttribute('tabindex', '0');

        const textSpan = document.createElement('span');
        textSpan.className = 'history-item-text';
        const expr = calcData.originalNumbers.map(formatDecimal).join(opSymbol);
        textSpan.textContent = `${expr} = ${formatDecimal(calcData.resultString)}`;

        const actions = document.createElement('span');
        actions.className = 'history-item-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'history-action-btn history-load-btn';
        editBtn.dataset.index = String(index);
        editBtn.title = 'Cargar para editar o practicar';
        editBtn.setAttribute('aria-label', `Cargar ${expr}`);
        editBtn.innerHTML = Icons.pencil;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'history-action-btn history-delete-btn';
        delBtn.dataset.index = String(index);
        delBtn.title = 'Eliminar del historial';
        delBtn.setAttribute('aria-label', `Eliminar ${expr}`);
        delBtn.innerHTML = Icons.close;

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        li.appendChild(textSpan);
        li.appendChild(actions);
        Elements.historyList.appendChild(li);
    });
}

/**
 * Calcula y guarda el resultado exacto con BigInt (sin errores de coma flotante).
 * @param {object} calcData
 */
export function computeResultString(calcData) {
    const { paddedNumbers, decimalPosition = 0, operation = 'add' } = calcData;
    let result;
    if (operation === 'sub') {
        result = paddedNumbers.slice(1).reduce(
            (acc, numStr) => acc - BigInt(numStr),
            BigInt(paddedNumbers[0])
        );
    } else {
        result = paddedNumbers.reduce((acc, numStr) => acc + BigInt(numStr), BigInt(0));
    }

    const isNeg = result < BigInt(0);
    const absStr = (isNeg ? -result : result).toString().padStart(decimalPosition + 1, '0');
    let formatted = absStr;
    if (decimalPosition > 0) {
        const intPart = absStr.slice(0, -decimalPosition) || '0';
        const fracPart = absStr.slice(-decimalPosition);
        formatted = `${intPart}.${fracPart}`;
    }
    return isNeg ? `-${formatted}` : formatted;
}

/**
 * Añade un cálculo al historial evitando duplicados consecutivos y manteniendo un tope.
 * @param {object} calcData
 */
export function addCalculationToHistory(calcData) {
    calcData.operation = calcData.operation === 'sub' ? 'sub' : 'add';
    calcData.resultString = computeResultString(calcData);

    const signature = `${calcData.operation}|${calcData.originalNumbers.join('|')}`;
    const prev = calculationHistory[0];
    const prevSig = prev ? `${prev.operation}|${prev.originalNumbers.join('|')}` : null;

    if (signature !== prevSig) {
        calculationHistory.unshift(calcData);
        if (calculationHistory.length > MAX_HISTORY) {
            calculationHistory = calculationHistory.slice(0, MAX_HISTORY);
        }
        saveHistoryToLocalStorage();
        renderHistory();
    }
}

export function deleteHistoryItem(index) {
    if (index < 0 || index >= calculationHistory.length) return;
    calculationHistory.splice(index, 1);
    saveHistoryToLocalStorage();
    renderHistory();
}

export function clearHistory() {
    calculationHistory = [];
    saveHistoryToLocalStorage();
    renderHistory();
}

export function getCalculationHistory() {
    return calculationHistory;
}
