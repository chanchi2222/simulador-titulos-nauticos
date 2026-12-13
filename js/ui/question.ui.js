/**
 * js/ui/question.ui.js
 * Componentes de UI para renderizar preguntas y opciones.
 */
import { state } from '../state.js';
import { getCorrectOption, isOfficiallyAnnulled } from '../core/exam.engine.js';

export function createOptionsGrid(q, index) {
    const grid = document.createElement('div');
    grid.className = "space-y-2";

    grid.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-opt]');
        if (
            !btn ||
            state.exam.isFinished ||
            (state.exam.mode === 'survival' && state.exam.answers[index])
        ) return;

        btn.classList.add('scale-105');
        setTimeout(() => btn.classList.remove('scale-105'), 250);

        document.dispatchEvent(new CustomEvent('option-selected', {
            detail: { index, option: btn.dataset.opt }
        }));
    });

    const isAnswered = !!state.exam.answers[index];
    const showFeedback = state.exam.isFinished ||
        ((state.exam.isStudyMode || state.exam.mode === 'survival') && isAnswered);

    const correctOpt = getCorrectOption(q);

    // ── Detección de pregunta anulada ─────────────────────────────────────────
    // Se usa q.correct_index === -1 directamente, NO correctOpt === null.
    //
    // Fundamento: ci=null (respuesta desconocida) y ci=-1 (anulada oficial)
    // producen el mismo correctOpt=null y no son distinguibles por ese camino.
    // Solo correct_index === -1 identifica una anulación oficial.
    //
    // Comportamiento cuando annulled === true:
    //   · Antes de terminar: opciones clicables normalmente (el alumno puede
    //     responder; gracias al RD 875/2014 se le adjudica acierto de todos modos).
    //   · Al mostrar feedback: banner verde + opciones en tono neutro verde claro.
    //     La opción seleccionada se destaca en verde suave (no rojo, no amarillo).
    //     Ninguna opción se muestra como incorrecta.
    //
    // Comportamiento cuando ci=null/undefined (datos incompletos / VACÍO):
    //   · showFeedback: ninguna opción en verde (correctOpt=null, isCorrect=false
    //     para todas las letras). La opción seleccionada aparece en ROJO.
    //     Indica al alumno que esa pregunta no tiene respuesta oficial en el
    //     sistema. No es una anulación. Comportamiento anterior mantenido.
    // ─────────────────────────────────────────────────────────────────────────
    const annulled = isOfficiallyAnnulled(q);

    // Banner de pregunta anulada (solo si showFeedback está activo)
    if (annulled && showFeedback) {
        const banner = document.createElement('div');
        banner.className = [
            'mb-3 px-3 py-2 rounded-lg border',
            'border-emerald-400 bg-emerald-50',
            'flex items-center gap-2',
            'text-sm font-semibold text-emerald-800'
        ].join(' ');
        banner.setAttribute('role', 'status');
        banner.setAttribute('aria-label', 'Pregunta anulada oficialmente — acierto para todos');
        banner.innerHTML = `
            <span class="text-emerald-500 text-base" aria-hidden="true">✅</span>
            <span>
                PREGUNTA ANULADA OFICIALMENTE —
                Se adjudica como acierto a todos los aspirantes (RD 875/2014).
            </span>
        `;
        grid.appendChild(banner);
    }

    const letters = ['a', 'b', 'c', 'd'];
    let options;
    if (Array.isArray(q.options) && q.options.length > 0) {
        options = q.options;
    } else if (q.options && typeof q.options === 'object') {
        options = letters.map(l => q.options[l] || '');
    } else {
        options = letters.map(l => q[`option_${l}`] || q[l] || '');
    }

    options.forEach((optText, i) => {
        if (!optText) return;
        const letter = letters[i];
        const btn = document.createElement('button');
        btn.dataset.opt = letter;

        const isSelected = state.exam.answers[index] === letter;
        const isCorrect = letter === correctOpt;

        let styles = `w-full text-left p-3 rounded-lg border transition-all flex items-center gap-3 `;

        if (showFeedback) {
            if (annulled) {
                // ── Pregunta anulada oficialmente (ci === -1) ──────────────────
                // Todas las opciones son "neutras correctas" (adjudicada a todos).
                // La opción seleccionada se muestra en verde suave para indicar
                // que cuenta como acierto. Las no seleccionadas en gris opaco.
                // NUNCA se muestra ninguna opción en rojo.
                if (isSelected) {
                    styles += 'border-emerald-400 bg-emerald-50 text-emerald-800 font-medium';
                } else {
                    styles += 'border-gray-200 bg-white opacity-50';
                }
            } else if (isCorrect) {
                // ── Respuesta correcta (ci ∈ {0,1,2,3}) ──────────────────────
                styles += 'border-emerald-500 bg-emerald-100 text-emerald-900 font-medium animate-pop';
            } else if (isSelected) {
                // ── Respuesta incorrecta ───────────────────────────────────────
                // También cubre ci=null/undefined (datos incompletos):
                // si el alumno eligió esta opción y correctOpt=null,
                // se muestra en rojo (datos incompletos ≠ anulada oficial).
                styles += 'border-red-500 bg-red-100 text-red-900 animate-pop';
            } else {
                styles += 'border-gray-200 bg-white opacity-50';
            }
        } else {
            if (isSelected) styles += 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 font-medium';
            else styles += 'border-gray-200 bg-white hover:bg-slate-100';
        }
        btn.className = styles;

        const letterEl = document.createElement('span');
        letterEl.className = 'font-bold uppercase';
        letterEl.textContent = `${letter})`;

        const textEl = document.createElement('span');
        textEl.textContent = optText;

        btn.append(letterEl, textEl);
        grid.appendChild(btn);
    });
    return grid;
}
