// js/exportCard.js
// Tarjeta descargable y compartible con estética de cuaderno escolar clásico.

import { getPlaceValueLabel, formatDecimal, sumDigits, reduceToSingleDigit } from './utils.js';

const VERIFY_ROW_COLORS = ['#8b5cf6', '#ec4899', '#0ea5e9', '#f59e0b', '#14b8a6'];
const VERIFY_RESULT_COLOR = '#16a34a';

export function generateSumCardBlob(calcData, steps = []) {
    return new Promise((resolve, reject) => {
        try {
            const canvas = renderSumCardCanvas(calcData, steps);
            canvas.toBlob((blob) => {
                if (blob) resolve(blob);
                else reject(new Error('No se pudo generar la imagen.'));
            }, 'image/png');
        } catch (err) {
            reject(err);
        }
    });
}

export async function downloadSumCard(calcData, steps = []) {
    const blob = await generateSumCardBlob(calcData, steps);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const prefix = calcData.operation === 'sub' ? 'Resta' : 'Suma';
    link.download = `${prefix}_Facundo_${Date.now()}.png`;
    link.href = url;
    link.click();
    URL.revokeObjectURL(url);
}

function renderSumCardCanvas(calcData, steps = []) {
    const {
        paddedNumbers,
        decimalPosition = 0,
        originalNumbers,
        resultString,
        isPaddingZeroMatrix,
        operation = 'add'
    } = calcData;

    const isSub = operation === 'sub';
    const opSymbol = isSub ? '−' : '+';
    const isDark = document.body.classList.contains('dark-mode');

    const palette = isDark
        ? {
            bg: '#242b3a',
            grid: 'rgba(148,163,184,0.08)',
            border: '#3f4b63',
            title: '#f8fafc',
            digit: '#f8fafc',
            result: '#4ade80',
            sign: '#f87171',
            line: '#f8fafc',
            label: '#cbd5e1',
            labelTotal: '#4ade80',
            arrow: '#f87171',
            arrowTotal: '#4ade80',
            labelInt: '#94a3b8',
            labelDec: '#2dd4bf',
            divider: 'rgba(255,255,255,0.12)',
            stepText: 'rgba(255,255,255,0.8)',
            sectionLabel: 'rgba(255,255,255,0.5)',
            expr: 'rgba(255,255,255,0.55)',
            brand: 'rgba(255,255,255,0.3)',
            accentOrange: '#fb923c',
        }
        : {
            bg: '#ffffff',
            grid: 'rgba(59,130,246,0.085)',
            border: '#dbe4f0',
            title: '#0f172a',
            digit: '#0f172a',
            result: '#0f172a',
            sign: '#dc2626',
            line: '#0f172a',
            label: '#334155',
            labelTotal: '#15803d',
            arrow: '#dc2626',
            arrowTotal: '#16a34a',
            labelInt: '#64748b',
            labelDec: '#0d9488',
            divider: 'rgba(15,23,42,0.12)',
            stepText: '#334155',
            sectionLabel: '#64748b',
            expr: '#475569',
            brand: '#94a3b8',
            accentOrange: '#ea580c',
        };

    const numDigits = paddedNumbers[0].length;
    const numRows = paddedNumbers.length;
    const resultDigits = resultString.replace('-', '').replace('.', '');
    const maxCols = Math.max(numDigits, resultDigits.length);

    const SCALE = 2;
    const COL_W = 48;
    const ROW_H = 62;
    const PROC_W = steps.length > 0 ? 310 : 0;
    const calcW = Math.max(520, maxCols * COL_W + 300);
    const CARD_W = PROC_W + calcW;

    const PAD_TOP = 84;
    const ROWS_START_Y = PAD_TOP + 62;
    const calcAreaH = ROWS_START_Y + (numRows + 1) * ROW_H + 106;
    const PROC_TOP = PAD_TOP + 12;
    const STEP_LINE_H = 22;
    const procAreaH = PROC_TOP + steps.length * STEP_LINE_H + 68;
    const CARD_H = Math.max(calcAreaH, procAreaH) + 12;

    const canvas = document.createElement('canvas');
    canvas.width = CARD_W * SCALE;
    canvas.height = CARD_H * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);

    // Fondo estilo cuaderno cuadriculado
    ctx.save();
    roundRect(ctx, 0, 0, CARD_W, CARD_H, 22);
    ctx.clip();
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, CARD_W, CARD_H);

    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    for (let x = 24; x < CARD_W; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CARD_H);
        ctx.stroke();
    }
    for (let y = 24; y < CARD_H; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CARD_W, y);
        ctx.stroke();
    }
    // Franja superior de toldo de circo
    const stripeColors = ['#e11d48', '#fff7ed', '#f59e0b', '#fff7ed'];
    const stripeWidths = [28, 24, 10, 24];
    let sx = 0;
    let si = 0;
    while (sx < CARD_W) {
        const w = stripeWidths[si % stripeWidths.length];
        ctx.fillStyle = stripeColors[si % stripeColors.length];
        ctx.fillRect(sx, 0, w, 10);
        sx += w;
        si++;
    }
    ctx.restore();

    roundRect(ctx, 1, 1, CARD_W - 2, CARD_H - 2, 22);
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Título
    ctx.font = `800 22px 'Fredoka', 'Nunito', 'Segoe UI', sans-serif`;
    ctx.fillStyle = isDark ? '#fde68a' : '#9f1239';
    ctx.textAlign = 'center';
    ctx.fillText('La Calculadora de Facundo +', CARD_W / 2, 48);

    // Panel izquierdo: procedimiento resumido
    if (steps.length > 0) {
        const sepX = PROC_W;
        ctx.beginPath();
        ctx.moveTo(sepX, PAD_TOP - 8);
        ctx.lineTo(sepX, CARD_H - 42);
        ctx.strokeStyle = palette.divider;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = `800 12px 'Nunito', 'Segoe UI', sans-serif`;
        ctx.fillStyle = palette.sectionLabel;
        ctx.textAlign = 'left';
        ctx.fillText('PROCEDIMIENTO', 22, PROC_TOP);

        steps.forEach((step, idx) => {
            const sy = PROC_TOP + 26 + idx * STEP_LINE_H;
            ctx.beginPath();
            ctx.arc(28, sy - 4, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = VERIFY_ROW_COLORS[idx % VERIFY_ROW_COLORS.length];
            ctx.fill();

            let text;
            if (isSub) {
                ctx.fillStyle = step.borrowed ? palette.accentOrange : palette.stepText;
                const col = getPlaceValueLabel(step.stepIndex, decimalPosition, true);
                text = `${col}: ${step.topDigit} − ${step.bottomDigit}${step.borrowed ? ' (prest.)' : ''} = ${step.resultDigit}`;
            } else if (step.isFinalCarry) {
                ctx.fillStyle = palette.accentOrange;
                text = `Llevada ${step.carryIn} baja → ${step.resultDigit}`;
            } else {
                ctx.fillStyle = palette.stepText;
                const col = getPlaceValueLabel(step.stepIndex, decimalPosition, true);
                const carry = step.carryIn > 0 ? `+${step.carryIn}↑ ` : '';
                text = `${col}: ${step.digits.join('+')} ${carry}= ${step.sum} → ${step.resultDigit}`;
            }

            ctx.font = `700 12px 'Nunito', 'Segoe UI', sans-serif`;
            ctx.save();
            ctx.beginPath();
            ctx.rect(36, sy - 14, PROC_W - 46, STEP_LINE_H);
            ctx.clip();
            ctx.fillText(text, 38, sy - 1);
            ctx.restore();
        });
    }

    // Geometría centrada del gráfico clásico
    const calcCenterX = PROC_W + calcW / 2 - 18;
    const digitsWidth = maxCols * COL_W;
    const endX = calcCenterX + digitsWidth / 2 - COL_W / 2;
    const colX = (i) => endX - i * COL_W;
    const signX = colX(maxCols - 1) - COL_W * 0.95;

    // Etiquetas posicionales
    for (let i = 0; i < maxCols; i++) {
        ctx.font = `800 13px 'Nunito', sans-serif`;
        ctx.fillStyle = i < decimalPosition ? palette.labelDec : palette.labelInt;
        ctx.textAlign = 'center';
        ctx.fillText(getPlaceValueLabel(i, decimalPosition, true), colX(i), ROWS_START_Y - 40);
    }

    const drawComma = (y, color = palette.digit) => {
        if (decimalPosition > 0) {
            ctx.font = `700 42px 'Fredoka', 'Nunito', sans-serif`;
            ctx.fillStyle = color;
            ctx.textAlign = 'center';
            ctx.fillText(',', colX(decimalPosition) + COL_W / 2, y);
        }
    };

    const drawArrow = (x1, y1, x2, y2, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        const angle = Math.atan2(y2 - y1, x2 - x1);
        const s = 7;
        ctx.beginPath();
        ctx.moveTo(x2 - s * Math.cos(angle - Math.PI / 6), y2 - s * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - s * Math.cos(angle + Math.PI / 6), y2 - s * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
    };

    // Operandos
    for (let row = 0; row < numRows; row++) {
        const y = ROWS_START_Y + row * ROW_H;
        const padRow = isPaddingZeroMatrix?.[row] || null;
        for (let i = 0; i < numDigits; i++) {
            const dIdx = numDigits - 1 - i;
            ctx.save();
            ctx.font = `700 42px 'Fredoka', 'Nunito', sans-serif`;
            ctx.fillStyle = palette.digit;
            ctx.globalAlpha = padRow && padRow[dIdx] ? 0.2 : 1;
            ctx.textAlign = 'center';
            ctx.fillText(paddedNumbers[row][dIdx], colX(i), y);
            ctx.restore();
        }
        drawComma(y);

        // Flecha + etiqueta clásica derecha
        const aStart = endX + COL_W * 0.52;
        const aEnd = aStart + 30;
        drawArrow(aStart, y - 13, aEnd, y - 13, palette.arrow);
        ctx.font = `700 15px 'Nunito', sans-serif`;
        ctx.fillStyle = palette.label;
        ctx.textAlign = 'left';
        ctx.fillText(isSub ? (row === 0 ? 'Minuendo' : 'Sustraendo') : 'Sumando', aEnd + 8, y - 8);
    }

    // Signo rojo clásico (+ / −)
    const signY = ROWS_START_Y + (numRows - 1) * ROW_H;
    ctx.font = `800 44px 'Fredoka', 'Nunito', sans-serif`;
    ctx.fillStyle = palette.sign;
    ctx.textAlign = 'center';
    ctx.fillText(opSymbol, signX, signY);

    ctx.font = `800 14px 'Nunito', sans-serif`;
    ctx.fillStyle = palette.sign;
    ctx.textAlign = 'center';
    ctx.fillText('Signo', signX - 24, signY - 40);
    drawArrow(signX - 18, signY - 32, signX - 8, signY - 18, palette.sign);

    // Línea divisoria gruesa y redondeada
    const lineY = ROWS_START_Y + numRows * ROW_H - ROW_H * 0.34;
    ctx.strokeStyle = palette.line;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(signX - 20, lineY);
    ctx.lineTo(endX + COL_W * 0.5, lineY);
    ctx.stroke();

    // Resultado
    const resultY = ROWS_START_Y + (numRows + 1) * ROW_H - 8;
    ctx.font = `800 42px 'Fredoka', 'Nunito', sans-serif`;
    ctx.fillStyle = palette.result;
    ctx.textAlign = 'center';
    for (let i = 0; i < resultDigits.length; i++) {
        ctx.fillText(resultDigits[resultDigits.length - 1 - i], colX(i), resultY);
    }
    drawComma(resultY, palette.result);

    const aStart = endX + COL_W * 0.52;
    const aEnd = aStart + 30;
    drawArrow(aStart, resultY - 13, aEnd, resultY - 13, palette.arrowTotal);
    ctx.font = `800 15px 'Nunito', sans-serif`;
    ctx.fillStyle = palette.labelTotal;
    ctx.textAlign = 'left';
    ctx.fillText(isSub ? 'Diferencia' : 'Suma o Total', aEnd + 8, resultY - 8);

    // Resumen y comprobación abajo
    const exprY = resultY + 44;
    const expr = `${originalNumbers.map(formatDecimal).join(` ${opSymbol} `)} = ${formatDecimal(resultString)}`;
    ctx.font = `700 15px 'Nunito', sans-serif`;
    ctx.fillStyle = palette.expr;
    ctx.textAlign = 'center';
    if (!isSub) {
        const rs = originalNumbers.map((n) => sumDigits(n));
        const lr = reduceToSingleDigit(rs.reduce((a, b) => a + b, 0));
        const rr = reduceToSingleDigit(sumDigits(resultString));
        ctx.fillText(`${expr}   ·   Prueba del 9: ${lr.value} = ${rr.value} ✓`, (PROC_W + CARD_W) / 2, exprY);
    } else {
        const subs = originalNumbers.slice(1).map(formatDecimal).join(' + ');
        ctx.fillText(`${expr}   ·   ${formatDecimal(resultString)} + ${subs} = ${formatDecimal(originalNumbers[0])} ✓`, (PROC_W + CARD_W) / 2, exprY);
    }

    // Branding
    ctx.font = `600 11px 'Nunito', sans-serif`;
    ctx.fillStyle = palette.brand;
    ctx.textAlign = 'center';
    ctx.fillText('hectordanielayarachifuentes.github.io/La-Calculadora-de-Facundo-SUMA', CARD_W / 2, CARD_H - 16);

    return canvas;
}

function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}
