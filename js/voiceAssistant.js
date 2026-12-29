// js/voiceAssistant.js

import { Elements } from './ui.js';
import { speedMultiplier, getPlaceValueLabel } from './utils.js';

// --- Conversión de números a letras ---
const unidades = ['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'];
const especiales = ['diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve'];
const decenas = ['', '', 'veinte', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const centenas = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

export function numeroALetras(n) {
    if (n === 0) return 'cero';
    if (n < 0) return 'menos ' + numeroALetras(Math.abs(n));
    const partes = [];
    if (Math.floor(n / 1000000) > 0) {
        const millones = Math.floor(n / 1000000);
        partes.push(millones === 1 ? 'un millón' : numeroALetras(millones) + ' millones');
        n %= 1000000;
    }
    if (Math.floor(n / 1000) > 0) {
        const miles = Math.floor(n / 1000);
        partes.push(miles === 1 ? 'mil' : numeroALetras(miles) + ' mil');
        n %= 1000;
    }
    if (Math.floor(n / 100) > 0) {
        const cent = Math.floor(n / 100);
        partes.push(cent === 1 && n % 100 === 0 ? 'cien' : centenas[cent]);
        n %= 100;
    }
    if (n > 0) {
        if (n < 10) {
            partes.push(unidades[n]);
        } else if (n < 20) {
            partes.push(especiales[n - 10]);
        } else if (n < 30) {
            partes.push(n === 20 ? 'veinte' : 'veinti' + unidades[n - 20]);
        } else {
            const dec = Math.floor(n / 10);
            let temp = decenas[dec];
            if (n % 10 > 0) temp += ' y ' + unidades[n % 10];
            partes.push(temp);
        }
    }
    return partes.join(' ');
}

// --- Frases motivacionales y educativas ---
const kidMotivations = [
    '¡Puedes brillar, no importa cuánto cueste al principio!',
    '¡Cada error es una oportunidad para aprender algo nuevo! Sigue intentando.',
    '¡Eres más valiente de lo que crees y más inteligente de lo que piensas!',
    '¡Qué bien lo estás haciendo! Cada cuenta te hace más fuerte.',
    'El secreto para aprender es empezar. ¡Y tú ya empezaste!',
    '¡Con práctica y curiosidad puedes resolver cualquier desafío!'
];

const adultMotivations = [
    'Eres un gran guía.',
    'Gracias por enseñar con paciencia. Estás construyendo la confianza de un niño, un número a la vez.',
    'Recuerda que el objetivo no es solo la respuesta correcta, sino disfrutar el proceso de aprender juntos.',
    'Tu apoyo y ánimo son las herramientas más importantes en este viaje de aprendizaje.',
    'Celebrar los pequeños logros crea grandes aprendices. ¡Sigue así!',
    'Enseñar es dejar una huella en el futuro. Gracias por tu dedicación.'
];

const columnCompletePhrases = ['¡Perfecto!', '¡Así se hace!', '¡Muy bien!', '¡Genial!', '¡Vamos de maravilla!', '¡Eso es!'];
const noCarryPhrases = ['¡Estupendo! Aquí no nos llevamos nada.', '¡Fácil! No hay llevada, así que seguimos.', '¡Bien hecho! Pasamos a la siguiente columna.'];
const finalResultPhrases = ['¡Y lo logramos! ¡Qué gran trabajo has hecho!', '¡Misión cumplida! La cuenta es correcta.', '¡Terminamos! Y el resultado es perfecto. ¡Estoy muy orgulloso de ti!'];

function getRandomPhrase(phrases) {
    return phrases[Math.floor(Math.random() * phrases.length)];
}

// --- Selección de la mejor voz en español ---
let preferredSpanishVoice = null;

function pickBestSpanishVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const esVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('es'));
    if (esVoices.length === 0) return null;

    const langPriority = ['es-ar', 'es-mx', 'es-419', 'es-us', 'es-es'];
    const score = (voice) => {
        const lang = voice.lang.toLowerCase();
        const name = (voice.name || '').toLowerCase();
        let pts = 0;
        const idx = langPriority.indexOf(lang);
        if (idx !== -1) pts += (langPriority.length - idx) * 10;
        if (/natural|neural|google|microsoft|sabina|dalia|elena|helena|paloma|monica|paulina/i.test(name)) pts += 25;
        if (voice.localService) pts += 5;
        return pts;
    };

    preferredSpanishVoice = [...esVoices].sort((a, b) => score(b) - score(a))[0];
    return preferredSpanishVoice;
}

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    pickBestSpanishVoice();
    if ('onvoiceschanged' in window.speechSynthesis) {
        window.speechSynthesis.addEventListener('voiceschanged', pickBestSpanishVoice);
    }
}

/**
 * Lee un texto en voz alta usando Web Speech API.
 * @param {string} texto
 * @param {object} [callbacks]
 * @param {function} [callbacks.onEnd]
 */
export function leerEnVoz(texto, { onEnd } = {}) {
    if (!('speechSynthesis' in window)) {
        if (typeof onEnd === 'function') onEnd();
        return;
    }

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(texto);
    const voice = preferredSpanishVoice || pickBestSpanishVoice();
    if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
    } else {
        utter.lang = 'es-ES';
    }

    // speedMultiplier: 2.0 -> 0.72, 1.0 -> 1.0, 0.35 -> 1.8 (acotado para mantener claridad)
    let rateValue = speedMultiplier > 1 ? 0.75 : (speedMultiplier < 1 ? 1.45 : 1.0);
    utter.rate = rateValue;

    const cleanup = () => {
        if (typeof onEnd === 'function') onEnd();
    };
    utter.onend = cleanup;
    utter.onerror = cleanup;

    window.speechSynthesis.speak(utter);
}

/**
 * Detiene cualquier locución en curso.
 */
export function stopSpeaking() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
    }
    if (currentlySpeakingItem) {
        currentlySpeakingItem.classList.remove('speaking');
        currentlySpeakingItem = null;
    }
}

export function readRandomMotivation(type) {
    const phrases = type === 'kid' ? kidMotivations : adultMotivations;
    leerEnVoz(getRandomPhrase(phrases));
}

export function speakPraise() {
    leerEnVoz(getRandomPhrase(['¡Correcto!', '¡Muy bien!', '¡Excelente!', '¡Genial!']));
}

export function speakRetry() {
    leerEnVoz(getRandomPhrase(['Casi, intenta otra vez.', 'Revisá esta columna e intenta de nuevo.']));
}

// --- Estado del lector de procedimiento ---
let currentProcedureClickHandler = null;
let currentlySpeakingItem = null;

/**
 * Configura el lector de voz interactivo sobre la lista de procedimiento.
 * @param {Array<object>} procedureSteps
 * @param {object} currentCalculationData
 * @param {boolean} hasExplainedPaddingZero
 * @param {function(boolean): void} setHasExplainedPaddingZero
 * @param {function(number): void} [onHighlightStep]
 * @param {function(): void} [onClearHighlight]
 */
export function setupVoiceReader(
    procedureSteps,
    currentCalculationData,
    hasExplainedPaddingZero,
    setHasExplainedPaddingZero,
    onHighlightStep,
    onClearHighlight
) {
    if (!Elements.procedureList) return;

    if (currentProcedureClickHandler) {
        Elements.procedureList.removeEventListener('click', currentProcedureClickHandler);
        Elements.procedureList.removeEventListener('keydown', currentProcedureClickHandler);
    }

    currentProcedureClickHandler = (event) => {
        if (event.type !== 'click' && event.key !== 'Enter' && event.key !== ' ') return;

        const listItem = event.target.closest('li[role="button"]');
        if (!listItem) return;

        if (event.type === 'keydown') event.preventDefault();

        if (window.speechSynthesis && window.speechSynthesis.speaking && currentlySpeakingItem === listItem) {
            stopSpeaking();
            if (typeof onClearHighlight === 'function') onClearHighlight();
            return;
        }

        if (currentlySpeakingItem) {
            currentlySpeakingItem.classList.remove('speaking');
            currentlySpeakingItem = null;
        }

        const stepIndex = parseInt(listItem.dataset.stepIndex, 10);
        const stepData = procedureSteps.find((s) => s.stepIndex === stepIndex);
        if (!stepData) return;

        const description = buildStepSpeech(
            stepData,
            currentCalculationData,
            hasExplainedPaddingZero,
            setHasExplainedPaddingZero
        );

        currentlySpeakingItem = listItem;
        listItem.classList.add('speaking');
        if (typeof onHighlightStep === 'function') onHighlightStep(stepData.stepIndex);

        leerEnVoz(description, {
            onEnd: () => {
                if (currentlySpeakingItem === listItem) {
                    listItem.classList.remove('speaking');
                    currentlySpeakingItem = null;
                }
                if (typeof onClearHighlight === 'function') onClearHighlight();
            }
        });
    };

    Elements.procedureList.addEventListener('click', currentProcedureClickHandler);
    Elements.procedureList.addEventListener('keydown', currentProcedureClickHandler);
}

function buildStepSpeech(stepData, calcData, hasExplainedPaddingZero, setHasExplainedPaddingZero) {
    const { decimalPosition = 0, isPaddingZeroMatrix, operation = 'add', paddedNumbers } = calcData || {};
    const stepIndex = stepData.stepIndex;
    const isDecimalColumn = decimalPosition > 0 && stepIndex < decimalPosition;
    const numDigits = paddedNumbers[0].length;
    const digitIndexInString = numDigits - 1 - stepIndex;
    const columnName = getPlaceValueLabel(stepIndex, decimalPosition, false);

    let desc = '';

    if (operation === 'sub') {
        desc += `Columna de las ${columnName}. `;
        const hasMultiSub = stepData.bottomDigits && stepData.bottomDigits.length > 1;
        const subSpeech = hasMultiSub
            ? `la suma de ${stepData.bottomDigits.map(numeroALetras).join(' más ')}, que es ${numeroALetras(stepData.bottomDigit)}`
            : numeroALetras(stepData.bottomDigit);
        if (stepData.borrowed) {
            const pText = stepData.borrowAmount > 1
                ? `pedimos ${numeroALetras(stepData.borrowAmount)} prestados`
                : 'pedimos una decena prestada';
            desc += `Como ${numeroALetras(stepData.originalTopDigit)} es menor que ${numeroALetras(stepData.bottomDigit)}, ${pText} a la columna de al lado. `;
            desc += `Ahora restamos ${numeroALetras(stepData.topDigit)} menos ${subSpeech}, y nos queda ${numeroALetras(stepData.resultDigit)}. `;
        } else {
            desc += `Restamos ${numeroALetras(stepData.topDigit)} menos ${subSpeech}, que da ${numeroALetras(stepData.resultDigit)}. `;
        }
        if (isDecimalColumn && stepIndex === decimalPosition - 1) {
            desc += '¡Momento clave! Como terminamos los decimales, ahora bajamos la coma. ';
        }
        return desc.trim();
    }

    // Suma
    if (stepData.isFinalCarry) {
        desc += `¡Último paso! Como ya no quedan columnas, el ${numeroALetras(stepData.carryIn)} que nos llevábamos baja directamente al resultado. `;
        desc += getRandomPhrase(finalResultPhrases);
        return desc.trim();
    }

    desc += `Vamos con la columna de las ${columnName}. `;
    const nonZeroDigits = [];
    let zeroCount = 0;
    let containsPaddingZeroInColumn = false;

    stepData.digits.forEach((digit, rowIndex) => {
        if (digit === 0) {
            zeroCount++;
            if (isPaddingZeroMatrix?.[rowIndex]?.[digitIndexInString]) {
                containsPaddingZeroInColumn = true;
            }
        } else {
            nonZeroDigits.push(digit);
        }
    });

    if (nonZeroDigits.length === 0 && stepData.carryIn === 0 && zeroCount > 0) {
        desc += 'Aquí solo hay ceros, así que el resultado es cero. ¡Sencillo! ';
    } else {
        if (nonZeroDigits.length > 0) {
            desc += `Sumamos ${nonZeroDigits.map(numeroALetras).join(' más ')}. `;
        }
        if (zeroCount > 0) {
            desc += zeroCount === 1
                ? 'También hay un cero, que no cambia el valor. '
                : `También hay ${numeroALetras(zeroCount)} ceros, que no cambian el valor. `;
        }
        if (containsPaddingZeroInColumn && !hasExplainedPaddingZero) {
            desc += 'Uno de esos ceros lo pusimos para alinear los números. ';
            setHasExplainedPaddingZero(true);
        }
        if (stepData.carryIn > 0) {
            desc += `Y sumamos el ${numeroALetras(stepData.carryIn)} que nos llevábamos. `;
        }
        desc += `En total da ${numeroALetras(stepData.sum)}. Escribimos el ${numeroALetras(stepData.resultDigit)}. `;
    }

    if (stepData.carryOut > 0) {
        const nextColumnName = getPlaceValueLabel(stepIndex + 1, decimalPosition, false);
        desc += `${getRandomPhrase(columnCompletePhrases)} Nos llevamos ${numeroALetras(stepData.carryOut)} a las ${nextColumnName}. `;
    } else if (!(nonZeroDigits.length === 0 && stepData.carryIn === 0 && zeroCount > 0)) {
        desc += `${getRandomPhrase(noCarryPhrases)} `;
    }

    if (isDecimalColumn && stepIndex === decimalPosition - 1) {
        desc += '¡Momento clave! Como terminamos los decimales, ahora ponemos la coma. ';
    }

    return desc.replace(/ +/g, ' ').trim();
}
