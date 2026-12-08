/**
 * js/ui/results.ui.js
 * Revisión pregunta a pregunta después de corregir un examen.
 * Antes vivía dentro de js/exam.js, que ya pasaba de 1.900 líneas.
 */

import { state } from '../state.js';
import { getCorrectOption } from '../core/exam.engine.js';
import { escapeHtml } from '../utils/html.js';

const LETTERS = ['a', 'b', 'c', 'd'];

/** Devuelve las opciones de una pregunta venga como array, objeto o columnas sueltas. */
function optionsOf(question) {
  if (Array.isArray(question.options) && question.options.length > 0) return question.options;
  if (question.options && typeof question.options === 'object') {
    return LETTERS.map(letter => question.options[letter] || '');
  }
  return LETTERS.map(letter => question[`option_${letter}`] || question[letter] || '');
}

function explanationHtml(question) {
  if (!(question.explanation || question.rationale)) return '';
  const text = escapeHtml(question.explanation || question.rationale);

  if (state.user.isPremium || state.user.isTrialActive) {
    return `<div class="mt-4 p-3 bg-blue-50 border-l-4 border-blue-500 text-slate-700 text-sm rounded-r-lg"><p class="font-bold text-blue-900 mb-1">💡 Explicación:</p><div class="leading-relaxed">${text}</div></div>`;
  }

  return '<div class="mt-4 p-3 bg-gray-100 text-gray-500 text-sm rounded flex items-center gap-2 cursor-pointer" data-action="showPremiumModal"><span>🔒 Desbloquear explicación</span><span class="text-xs bg-yellow-500 text-white px-2 py-1 rounded">PRO</span></div>';
}

/** Pinta la revisión completa del examen en #results-content. */
export function renderDetailedResults() {
  const container = document.getElementById('results-content');
  if (!container) return;

  const questions = state.exam?.data?.questions || [];
  const answers = state.exam?.answers || {};

  let html = '<div class="space-y-4">';

  questions.forEach((q, index) => {
    const userAnswer = answers[index];
    const correctOpt = getCorrectOption(q);
    const isCorrect = userAnswer === correctOpt;
    const isUnanswered = userAnswer === undefined;

    let cardClasses = 'p-4 rounded-lg border review-card ';
    if (isCorrect) {
      cardClasses += 'bg-emerald-50 border-emerald-200 review-correct';
    } else if (isUnanswered) {
      cardClasses += 'bg-slate-100 border-slate-200 review-failed review-unanswered';
    } else {
      cardClasses += 'bg-red-50 border-red-200 review-failed';
    }

    html += `<div class="${cardClasses}">`;
    html += `<h4 class="font-bold text-slate-800 mb-3">${index + 1}. ${escapeHtml(q.question_text || q.question)}</h4>`;
    html += '<div class="space-y-2 mb-4">';

    optionsOf(q).forEach((optText, i) => {
      if (!optText) return;
      const letter = LETTERS[i];
      const isSelected = userAnswer === letter;
      const isTheCorrect = letter === correctOpt;

      let optClasses = 'p-3 rounded-md text-sm flex items-start gap-3 ';
      if (isTheCorrect) optClasses += 'bg-emerald-100 text-emerald-800 font-medium';
      else if (isSelected) optClasses += 'bg-red-100 text-red-800';
      else optClasses += 'bg-white text-slate-700';

      html += `<div class="${optClasses}"><span class="font-bold uppercase">${letter})</span><span>${escapeHtml(optText)}</span></div>`;
    });

    html += '</div>';
    html += explanationHtml(q);
    html += '</div>';
  });

  html += '</div>';
  container.innerHTML = html;
}
