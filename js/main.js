// js/main.js

import {
    Elements,
    UIState,
    addNumber,
    renderOperands,
    handleDeleteNumber,
    handleEnterEditMode,
    handleSaveEdit,
    resetCalculator,
    updateOperationLabels,
    loadPracticeStats,
    updatePracticeStatsUI,
    setUIMode
} from './ui.js';
import { setExplanation, setSpeedMultiplier, showToast } from './utils.js';
import { loadHistory, getCalculationHistory, deleteHistoryItem, clearHistory } from './history.js';
import { applyInitialTheme, toggleTheme } from './theme.js';
import { readRandomMotivation, stopSpeaking } from './voiceAssistant.js';
import {
    startCalculation,
    showStaticResult,
    resetCalculationState,
    togglePause,
    stepCalculation,
    refreshBoardVisuals,
    currentCalculationData,
    procedureSteps
} from './calculation.js';
import { downloadSumCard, generateSumCardBlob } from './exportCard.js';
import { Icons } from './icons.js';

const APP_URL = 'https://hectordanielayarachifuentes.github.io/La-Calculadora-de-Facundo-SUMA/';

const renderOperandsUI = () => renderOperands(saveEditHandler);
const saveEditHandler = (event) => handleSaveEdit(event, renderOperandsUI);

function scrollWhiteboardOnMobile() {
    if (window.innerWidth < 1024) {
        document.getElementById('whiteboard')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }
}

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Genera ejercicios aleatorios según nivel y operación activa.
 */
function generateExercise(level) {
    const isSub = UIState.operation === 'sub';
    let nums = [];

    if (level === 'easy') {
        if (isSub) {
            const a = randomInt(5, 9);
            const b = randomInt(1, a - 1);
            nums = [String(a), String(b)];
        } else {
            const a = randomInt(1, 5);
            const b = randomInt(1, 4);
            nums = [String(a), String(b)];
        }
    } else if (level === 'medium') {
        nums = [String(randomInt(15, 89)), String(randomInt(12, 79))];
    } else if (level === 'hard') {
        if (isSub) {
            const m = randomInt(500, 999);
            const s1 = randomInt(100, 290);
            const s2 = randomInt(40, Math.min(200, m - s1 - 10));
            nums = [String(m), String(s1), String(s2)];
        } else {
            nums = [
                String(randomInt(120, 899)),
                String(randomInt(110, 799)),
                String(randomInt(15, 250))
            ];
        }
    } else if (level === 'decimals') {
        const a = (randomInt(11, 98) + randomInt(1, 9) / 10).toFixed(1);
        const b = (randomInt(5, 79) + randomInt(1, 99) / 100).toFixed(2);
        nums = [a, b];
    }

    UIState.editingIndex = null;
    UIState.numbersToSum = nums;
    resetCalculationState();
    setUIMode('input');
    renderOperandsUI();
    setExplanation(
        UIState.isPracticeMode
            ? '¡Ejercicio listo! Pulsa el botón verde para resolverlo.'
            : '¡Ejercicio listo! Pulsa el botón verde para ver el paso a paso.'
    );
}

async function handleShare() {
    const title = 'La Calculadora de Facundo +';
    const text = currentCalculationData?.resultString
        ? `¡Mira esta cuenta resuelta paso a paso en La Calculadora de Facundo +! Resultado: ${currentCalculationData.resultString.replace('.', ',')}`
        : 'Una herramienta visual e interactiva para aprender a sumar y restar paso a paso.';

    try {
        if (navigator.share) {
            const shareData = { title, text, url: APP_URL };
            if (currentCalculationData?.resultString && navigator.canShare) {
                try {
                    const blob = await generateSumCardBlob(currentCalculationData, procedureSteps);
                    const file = new File([blob], 'operacion_facundo.png', { type: 'image/png' });
                    if (navigator.canShare({ files: [file] })) {
                        shareData.files = [file];
                    }
                } catch {
                    // Continuar compartiendo solo el enlace
                }
            }
            await navigator.share(shareData);
            return;
        }
    } catch (err) {
        if (err && err.name === 'AbortError') return;
    }

    // Fallback: copiar enlace al portapapeles
    try {
        await navigator.clipboard.writeText(APP_URL);
        showToast('Enlace copiado para compartir');
    } catch {
        window.open(
            `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(APP_URL)}`,
            '_blank',
            'noopener,noreferrer'
        );
    }
}

document.addEventListener('DOMContentLoaded', () => {
    applyInitialTheme();
    loadPracticeStats();
    updateOperationLabels();
    loadHistory();
    renderOperandsUI();

    // Cambio de operación (Suma / Resta)
    Elements.opBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const nextOp = btn.dataset.op === 'sub' ? 'sub' : 'add';
            if (nextOp === UIState.operation) return;
            UIState.operation = nextOp;
            updateOperationLabels();
            resetCalculationState();
            setUIMode('input');
            renderOperandsUI();
        });
    });

    // Entrada y sanitización numérica
    Elements.addBtn.addEventListener('click', () => addNumber(renderOperandsUI));
    Elements.numberInput.addEventListener('input', (e) => {
        let value = e.target.value.replace(/,/g, '.').replace(/[^0-9.]/g, '');
        const parts = value.split('.');
        if (parts.length > 2) {
            value = parts[0] + '.' + parts.slice(1).join('');
        }
        e.target.value = value;
    });
    Elements.numberInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            addNumber(renderOperandsUI);
        }
    });

    // Generador rápido de ejercicios
    Elements.genBtns.forEach((btn) => {
        btn.addEventListener('click', () => generateExercise(btn.dataset.level));
    });

    // Acciones principales
    Elements.calculateBtn.addEventListener('click', () => startCalculation(UIState.numbersToSum));
    Elements.resetBtn.addEventListener('click', () => resetCalculator(renderOperandsUI, resetCalculationState));
    Elements.replayBtn.addEventListener('click', () => {
        if (currentCalculationData) {
            startCalculation(currentCalculationData.originalNumbers, currentCalculationData);
        }
    });

    // Controles de reproducción paso a paso
    Elements.pauseBtn?.addEventListener('click', togglePause);
    Elements.prevStepBtn?.addEventListener('click', () => stepCalculation(-1));
    Elements.nextStepBtn?.addEventListener('click', () => stepCalculation(1));

    // Opciones visuales de la pizarra (Etiquetas / Comprobación)
    Elements.toggleLabelsBtn?.addEventListener('click', () => {
        UIState.showLabels = !UIState.showLabels;
        Elements.toggleLabelsBtn.classList.toggle('active', UIState.showLabels);
        Elements.toggleLabelsBtn.setAttribute('aria-pressed', UIState.showLabels ? 'true' : 'false');
        refreshBoardVisuals();
    });
    Elements.toggleVerifyBtn?.addEventListener('click', () => {
        UIState.showVerification = !UIState.showVerification;
        Elements.toggleVerifyBtn.classList.toggle('active', UIState.showVerification);
        Elements.toggleVerifyBtn.setAttribute('aria-pressed', UIState.showVerification ? 'true' : 'false');
        refreshBoardVisuals();
    });

    // Editar / eliminar operandos (mouse y teclado)
    Elements.operandsContainer.addEventListener('click', (e) => {
        if (UIState.editingIndex !== null) return;
        const delBtn = e.target.closest('.delete-btn');
        const textEl = e.target.closest('.operand-text');
        if (delBtn) handleDeleteNumber(parseInt(delBtn.dataset.index, 10), renderOperandsUI);
        else if (textEl) handleEnterEditMode(textEl.dataset.index, renderOperandsUI);
    });
    Elements.operandsContainer.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            const textEl = e.target.closest('.operand-text');
            if (textEl) {
                e.preventDefault();
                handleEnterEditMode(textEl.dataset.index, renderOperandsUI);
            }
        }
    });

    // Historial (ver, cargar para editar/practicar, borrar ítem, limpiar todo)
    Elements.historyList.addEventListener('click', (e) => {
        const delBtn = e.target.closest('.history-delete-btn');
        if (delBtn) {
            e.stopPropagation();
            deleteHistoryItem(parseInt(delBtn.dataset.index, 10));
            showToast('Operación eliminada del historial.');
            return;
        }

        const loadBtn = e.target.closest('.history-load-btn');
        if (loadBtn) {
            e.stopPropagation();
            const entry = getCalculationHistory()[parseInt(loadBtn.dataset.index, 10)];
            if (entry) {
                UIState.operation = entry.operation === 'sub' ? 'sub' : 'add';
                UIState.numbersToSum = [...entry.originalNumbers];
                UIState.editingIndex = null;
                setExpandedPanel(null);
                updateOperationLabels();
                resetCalculationState();
                setUIMode('input');
                renderOperandsUI();
                scrollWhiteboardOnMobile();
            }
            return;
        }

        const li = e.target.closest('li[data-index]');
        if (li) {
            const entry = getCalculationHistory()[parseInt(li.dataset.index, 10)];
            if (entry) {
                UIState.operation = entry.operation === 'sub' ? 'sub' : 'add';
                updateOperationLabels();
                showStaticResult(entry);
                scrollWhiteboardOnMobile();
            }
        }
    });
    Elements.historyList.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            const li = e.target.closest('li[role="button"]');
            if (li && e.target === li) {
                e.preventDefault();
                li.click();
            }
        }
    });
    Elements.clearHistoryBtn?.addEventListener('click', () => {
        clearHistory();
        showToast('Historial vaciado.');
    });

    // Scroll suave en móvil al elegir un paso del procedimiento
    Elements.procedureList.addEventListener('click', (e) => {
        if (e.target.closest('li')) scrollWhiteboardOnMobile();
    });

    // Modo Práctica
    Elements.practiceModeToggle?.addEventListener('change', (e) => {
        UIState.isPracticeMode = e.target.checked;
        updatePracticeStatsUI();
        if (currentCalculationData) {
            stopSpeaking();
            startCalculation(currentCalculationData.originalNumbers, currentCalculationData);
        }
    });

    // Velocidad de animación
    Elements.speedBtns.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const targetBtn = e.currentTarget;
            Elements.speedBtns.forEach((b) => {
                const isActive = b === targetBtn;
                b.classList.toggle('active', isActive);
                b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            setSpeedMultiplier(parseFloat(targetBtn.dataset.speed));
        });
    });

    // Descargar tarjeta
    Elements.downloadBtn?.addEventListener('click', async () => {
        if (!currentCalculationData || !currentCalculationData.resultString) return;
        try {
            await downloadSumCard(currentCalculationData, procedureSteps);
            showToast('Tarjeta descargada');
        } catch (error) {
            console.error('Error al generar la tarjeta:', error);
            showToast('No se pudo generar la tarjeta.');
        }
    });

    // Motivación, tema y compartir
    Elements.motivationForKidBtn.addEventListener('click', () => readRandomMotivation('kid'));
    Elements.motivationForAdultBtn.addEventListener('click', () => readRandomMotivation('adult'));
    Elements.themeToggleBtn.addEventListener('click', toggleTheme);
    Elements.shareBtn?.addEventListener('click', handleShare);

    // Expandir / contraer paneles (Historial / Procedimiento)
    const sideColumn = document.querySelector('.side-column');
    const expandBtns = document.querySelectorAll('.btn-expand-panel');
    let expandedPanel = null;

    const setExpandedPanel = (panel) => {
        expandedPanel = panel;
        if (!sideColumn) return;
        sideColumn.classList.toggle('is-expanded-history', panel === 'history');
        sideColumn.classList.toggle('is-expanded-procedure', panel === 'procedure');
        expandBtns.forEach((btn) => {
            const isThis = btn.dataset.panel === panel;
            btn.setAttribute('aria-expanded', isThis ? 'true' : 'false');
            btn.classList.toggle('is-active', isThis);
            btn.innerHTML = isThis ? Icons.collapse : Icons.expand;
            const label = isThis
                ? `Contraer ${btn.dataset.panel === 'history' ? 'historial' : 'procedimiento'}`
                : `Expandir ${btn.dataset.panel === 'history' ? 'historial' : 'procedimiento'}`;
            btn.title = label;
            btn.setAttribute('aria-label', label);
        });
    };

    expandBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.panel;
            setExpandedPanel(expandedPanel === target ? null : target);
        });
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && expandedPanel) {
            setExpandedPanel(null);
        }
    });

    // Registro del Service Worker (PWA) solo en HTTP(S)
    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
});
