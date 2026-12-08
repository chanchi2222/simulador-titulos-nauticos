/**
 * js/ui/feedback.ui.js
 * Bloque de explicación de una pregunta. Lo usan el examen y la supervivencia,
 * que antes tenían cada uno su copia.
 */

import { escapeHtml } from '../utils/html.js';

/**
 * Devuelve el bloque de explicación, o null si la pregunta no trae texto.
 * @param {{explanation?: string, rationale?: string}} question
 * @returns {HTMLElement|null}
 */
export function createExplanationBlock(question) {
  const text = question?.explanation || question?.rationale;
  if (!text) return null;

  const block = document.createElement('div');
  block.className = 'mt-4 p-4 bg-blue-50 border-l-4 border-blue-500 text-slate-700 text-sm rounded-r-lg shadow-sm';
  block.innerHTML = `<div class="flex items-start gap-3"><span class="text-xl">💡</span><div><span class="font-bold text-blue-900 block mb-1">Explicación:</span><div class="leading-relaxed">${escapeHtml(text)}</div></div></div>`;
  return block;
}
