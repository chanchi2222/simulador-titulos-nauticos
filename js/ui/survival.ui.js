/**
 * js/ui/survival.ui.js
 * Render del modo Supervivencia (usa el mismo motor visual del examen)
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { createOptionsGrid } from './question.ui.js';
import { escapeHtml } from '../utils/html.js';
import { getCorrectOption } from '../core/exam.engine.js';

let lastRenderedLives = null;

export function renderSurvivalQuestion() {

// FIN DE PARTIDA → mostrar resumen
if (state.survival.lives <= 0) {
  renderSurvivalSummary({
    score: state.survival.score,
    lives: state.survival.lives
  });
  return;
}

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
      <div class="flex items-center gap-2 text-sm">
  <div id="survival-lives"></div>
  <div id="survival-score" class="text-slate-500"></div>
</div>
    </div>
    <h3 class="text-lg font-bold text-slate-800 mb-4">
      ${escapeHtml(q.question_text || q.question)}
    </h3>
  `;

  const livesEl = card.querySelector('#survival-lives');
const scoreEl = card.querySelector('#survival-score');

if (livesEl) {
livesEl.innerHTML = '';

for (let i = 0; i < state.survival.lives; i++) {
  livesEl.innerHTML += `<span class="heart">❤️</span>`;
}

// 🎯 Animación si se ha perdido una vida
if (
  lastRenderedLives !== null &&
  state.survival.lives < lastRenderedLives
) {
  const hearts = livesEl.querySelectorAll('.heart');
  const lostIndex = hearts.length; // índice del que falta

  // Creamos un corazón "fantasma" para animar la pérdida
  const ghost = document.createElement('span');
  ghost.className = 'heart heart-loss';
  ghost.textContent = '❤️';

  // Lo insertamos en la posición donde estaba
  livesEl.appendChild(ghost);

  setTimeout(() => ghost.remove(), 400);
}

lastRenderedLives = state.survival.lives;

}

if (scoreEl) {
  scoreEl.textContent = `⭐ ${state.survival.score}`;
}


  // 📷 Imagen de la pregunta
  if (q.image_url) {
    const imgContainer = document.createElement('div');
    imgContainer.className = "mb-4 flex justify-center";
    const img = document.createElement('img');
    img.src = q.image_url;
    img.alt = "Imagen de la pregunta";
    img.className = "max-h-48 rounded-lg border border-slate-200 cursor-pointer hover:opacity-90 transition shadow-sm";
    img.loading = "lazy";
    img.addEventListener('click', () => {
      const modal = document.getElementById('image-modal');
      const modalImg = document.getElementById('modal-image-content');
      if (modal && modalImg) {
        modalImg.src = q.image_url;
        modal.classList.add('active');
        modal.style.display = 'flex';
      }
    });
    img.addEventListener('error', () => { imgContainer.remove(); });
    imgContainer.appendChild(img);
    card.appendChild(imgContainer);
  }

  // 👇 AQUÍ ESTÁ LA CLAVE
  card.appendChild(createOptionsGrid(q, 0));

  // Mostrar explicación tras responder
  const isAnswered = !!state.exam.answers[0];
  if (isAnswered && (q.explanation || q.rationale)) {
    const feedbackDiv = document.createElement('div');
    feedbackDiv.className = "mt-4 p-4 bg-blue-50 border-l-4 border-blue-500 text-slate-700 text-sm rounded-r-lg shadow-sm";
    feedbackDiv.innerHTML = `<div class="flex items-start gap-3"><span class="text-xl">💡</span><div><span class="font-bold text-blue-900 block mb-1">Explicación:</span><div class="leading-relaxed">${escapeHtml(q.explanation || q.rationale)}</div></div></div>`;
    card.appendChild(feedbackDiv);
  }

  container.appendChild(card);
}


export function renderSurvivalSummary({ score, lives }) {
  console.log('🧾 Mostrando resumen supervivencia', score, lives);
  const container = document.getElementById('options-container');
  if (!container) return;

  container.innerHTML = `
    <div class="max-w-md mx-auto mt-10 p-6 bg-white rounded-2xl shadow-lg text-center animate-fade-in">
      
      <div class="text-5xl mb-4">💀</div>

      <h2 class="text-2xl font-extrabold text-slate-800 mb-2">
        Fin de la partida
      </h2>

      <p class="text-slate-500 mb-6">
        Has luchado hasta el final
      </p>

      <div class="bg-slate-50 rounded-xl p-4 mb-6 space-y-2 text-sm">
        <div class="flex justify-between">
          <span>⭐ Puntuación</span>
          <span class="font-bold">${escapeHtml(score)}</span>
        </div>
        <div class="flex justify-between">
          <span>❤️ Vidas restantes</span>
          <span class="font-bold">${escapeHtml(lives)}</span>
        </div>
      </div>

      <div class="flex flex-col gap-3">
        <button data-action="startSurvivalMode"
          class="bg-red-600 hover:bg-red-700 text-white font-bold py-2 rounded-lg transition">
          🔁 Jugar otra vez
        </button>

        <button data-action="exitExam"
          class="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2 rounded-lg transition">
          ⬅ Volver al menú
        </button>
      </div>
    </div>
  `;
 }
