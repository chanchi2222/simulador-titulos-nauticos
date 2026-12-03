/**
 * js/ui/question.ui.js
 * Componentes de UI para renderizar preguntas y opciones.
 */
import { state } from '../state.js';
import { getCorrectOption } from '../core/exam.engine.js';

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

        // Despacha un evento personalizado en lugar de llamar a una función directamente.
        // Esto desacopla la UI de la lógica.
        document.dispatchEvent(new CustomEvent('option-selected', {
            detail: { index, option: btn.dataset.opt }
        }));
    });

    const isAnswered = !!state.exam.answers[index];
    const showFeedback = state.exam.isFinished || 
        ((state.exam.isStudyMode || state.exam.mode === 'survival') && isAnswered);
    
    const correctOpt = getCorrectOption(q);

    const letters = ['a', 'b', 'c', 'd'];
    // Soporta tanto array ["op1","op2",...] como objeto {a:"op1",b:"op2",...}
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
            if (isCorrect) styles += 'border-emerald-500 bg-emerald-100 text-emerald-900 font-medium animate-pop';
            else if (isSelected) styles += 'border-red-500 bg-red-100 text-red-900 animate-pop';
            else styles += 'border-gray-200 bg-white opacity-50';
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
