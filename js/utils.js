// js/utils.js

export let speedMultiplier = 1.0;

export function setSpeedMultiplier(val) {
    speedMultiplier = val;
}

// Dimensiones base de la pizarra SVG estilo cuaderno escolar clásico
export const COLUMN_WIDTH = 44;
export const Y_LABELS = 26;
export const Y_CARRY = 56;
export const Y_START = 104;
export const ROW_HEIGHT = 60;

export const HISTORY_STORAGE_KEY = 'facundoCalcHistory';
export const THEME_STORAGE_KEY = 'facundoCalcTheme';
export const STATS_STORAGE_KEY = 'facundoCalcStats';

const INTEGER_LABELS_SHORT = ['U', 'D', 'C', 'UM', 'DM', 'CM', 'uM', 'dM', 'cM'];
const DECIMAL_LABELS_SHORT = ['d', 'c', 'm', 'dm', 'cm', 'mm'];
const INTEGER_LABELS_LONG = [
    'unidades',
    'decenas',
    'centenas',
    'unidades de mil',
    'decenas de mil',
    'centenas de mil',
    'unidades de millón',
    'decenas de millón',
    'centenas de millón'
];
const DECIMAL_LABELS_LONG = [
    'décimos',
    'centésimos',
    'milésimos',
    'diezmilésimos',
    'cienmilésimos',
    'millonésimos'
];

/**
 * Calcula dimensiones dinámicas del SVG con márgenes laterales para anotaciones
 * clásicas ("Paso 1", "Signo", "Sumando", "Suma o Total") y comprobación.
 * @param {number} numDigits
 * @param {number} numRows
 * @param {boolean} [hasExtraColumn=false]
 * @param {object} [options]
 * @param {boolean} [options.showLeftAnnotations=true]
 * @param {boolean} [options.showRightAnnotations=true]
 */
export function getSvgMetrics(numDigits, numRows, hasExtraColumn = false, options = {}) {
    const showLeft = options.showLeftAnnotations !== false;
    const showRight = options.showRightAnnotations !== false;
    const displayCols = Math.max(numDigits + (hasExtraColumn ? 1 : 0), 2);
    const leftGutter = showLeft ? 108 : 54;
    const rightGutter = showRight ? 158 : 34;
    const signSpace = 44;
    const digitsWidth = displayCols * COLUMN_WIDTH;
    const width = leftGutter + signSpace + digitsWidth + rightGutter;
    const digitsStartX = leftGutter + signSpace;
    const endX = digitsStartX + digitsWidth - COLUMN_WIDTH / 2;
    const lineY = Y_START + numRows * ROW_HEIGHT - ROW_HEIGHT * 0.34;
    const resultY = Y_START + (numRows + 1) * ROW_HEIGHT - 8;
    const height = resultY + 34;
    return {
        width,
        height,
        endX,
        digitsStartX,
        digitsWidth,
        leftGutter,
        rightGutter,
        lineY,
        resultY,
        columnWidth: COLUMN_WIDTH,
        signX: digitsStartX - 24
    };
}

/**
 * Suma los dígitos de un número string (ignorando punto, coma y signo).
 * @param {string} numStr
 * @returns {number}
 */
export function sumDigits(numStr) {
    return String(numStr)
        .replace(/[^0-9]/g, '')
        .split('')
        .reduce((acc, ch) => acc + parseInt(ch, 10), 0);
}

/**
 * Reduce un entero no negativo a una sola cifra sumando sus dígitos (prueba del 9).
 * @param {number} n
 * @returns {{ value: number, chain: number[] }}
 */
export function reduceToSingleDigit(n) {
    let current = Math.abs(Math.trunc(n));
    const chain = [current];
    while (current >= 10) {
        current = sumDigits(String(current));
        chain.push(current);
    }
    return { value: current, chain };
}

/**
 * Devuelve la etiqueta de valor posicional para una columna (índice 0 = extremo derecho).
 * @param {number} stepIndex - Índice de columna de derecha a izquierda.
 * @param {number} decimalPosition - Cantidad de decimales.
 * @param {boolean} [short=false] - Si devuelve abreviatura ('U') o nombre ('unidades').
 * @returns {string}
 */
export function getPlaceValueLabel(stepIndex, decimalPosition, short = false) {
    if (stepIndex < decimalPosition) {
        const decIdx = decimalPosition - 1 - stepIndex;
        const labels = short ? DECIMAL_LABELS_SHORT : DECIMAL_LABELS_LONG;
        return labels[decIdx] || (short ? `d${decIdx + 1}` : `columna decimal ${decIdx + 1}`);
    }
    const intIdx = stepIndex - decimalPosition;
    const labels = short ? INTEGER_LABELS_SHORT : INTEGER_LABELS_LONG;
    return labels[intIdx] || (short ? `10^${intIdx}` : `posición entera ${intIdx + 1}`);
}

/**
 * Formatea un número string para mostrar en español con coma decimal.
 * @param {string} numStr
 * @returns {string}
 */
export function formatDecimal(numStr) {
    return String(numStr).replace(/\./g, ',');
}

/**
 * Normaliza un string numérico: quita ceros sobrantes a la izquierda y trailing dot.
 * @param {string} raw
 * @returns {string|null}
 */
export function normalizeNumberString(raw) {
    if (raw === null || raw === undefined) return null;
    let value = String(raw).trim().replace(/,/g, '.');
    if (!value || !/^\d*\.?\d*$/.test(value) || value === '.') return null;

    const parts = value.split('.');
    let intPart = (parts[0] || '0').replace(/^0+(?=\d)/, '') || '0';
    let fracPart = parts[1] || '';

    const normalized = fracPart.length > 0 ? `${intPart}.${fracPart}` : intPart;
    return Number.isFinite(Number(normalized)) ? normalized : null;
}

/**
 * Crea un elemento SVG con los atributos dados y contenido opcional.
 * @param {string} tag
 * @param {object} attrs
 * @param {string|number} [content]
 * @returns {SVGElement}
 */
export function createSvgElement(tag, attrs, content) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const key in attrs) el.setAttribute(key, attrs[key]);
    if (content !== undefined) el.textContent = content;
    return el;
}

let explanationTimeoutId = null;

/**
 * Establece el texto de explicación con fade suave cancelando timeouts previos.
 * @param {string} text
 */
export function setExplanation(text) {
    const el = document.getElementById('explanation-text');
    if (!el) return;
    if (explanationTimeoutId) {
        clearTimeout(explanationTimeoutId);
        explanationTimeoutId = null;
    }
    el.style.opacity = '0';
    explanationTimeoutId = setTimeout(() => {
        el.textContent = text;
        el.style.opacity = '1';
        explanationTimeoutId = null;
    }, 140);
}

let toastTimeoutId = null;

/**
 * Muestra un aviso flotante breve.
 * @param {string} message
 * @param {number} [duration=2400]
 */
export function showToast(message, duration = 2400) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    if (toastTimeoutId) clearTimeout(toastTimeoutId);
    toast.textContent = message;
    toast.classList.add('show');
    toastTimeoutId = setTimeout(() => {
        toast.classList.remove('show');
        toastTimeoutId = null;
    }, duration);
}

/**
 * Espera un número de milisegundos afectado por el multiplicador de velocidad.
 * @param {number} ms
 * @returns {Promise<void>}
 */
export function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms * speedMultiplier));
}
