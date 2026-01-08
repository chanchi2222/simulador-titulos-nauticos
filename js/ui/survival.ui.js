/**
 * js/ui/survival.ui.js
 * Render del modo Supervivencia (usa el mismo motor visual del examen)
 */

import { state } from '../state.js';
import { createOptionsGrid } from '../exam.js';

export function renderSurvivalQuestion() {
  const container = document.getElementById('options-container');
  if (!container) return;

  const q = state.survival.currentQuestion;
  if (!q) return;

  container.innerHTML = '';

  const card = document.createElement('div');
  card.className = "mb-8 p-4 bg-red-50 rounded-xl border border-red-200 shadow-sm animate-fade-in";

  card.innerHTML = `
    <div class="flex justify-between items-center mb-3">
      <span class="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">
        SUPERVIVENCIA
      </span>
      <span class="text-slate-500 text-xs">
        ❤️ ${state.survival.lives} · ⭐ ${state.survival.score}
      </span>
    </div>
    <h3 class="text-lg font-bold text-slate-800 mb-4">
      ${q.question_text || q.question}
    </h3>
  `;

  // 👇 AQUÍ ESTÁ LA CLAVE
  card.appendChild(createOptionsGrid(q, 0));

  container.appendChild(card);
}
