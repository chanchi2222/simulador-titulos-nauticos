/**
 * js/ui/questionTimer.ui.js
 * Motor del temporizador por pregunta (Modo Contrarreloj).
 *
 * Al activarse, muestra una barra de cuenta atrás en la pregunta activa
 * (la primera sin responder o la más visible).
 * Cuando llega a 0, registra la pregunta como "sin responder" y avanza.
 *
 * Flujo:
 *   QuestionTimer.start(secondsPerQuestion)  — Arranca
 *   QuestionTimer.stop()                     — Para y limpia
 *   QuestionTimer.nextQuestion(index)        — Resetea para la siguiente
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from './toast.ui.js';

const DEFAULT_SECS = 30;

let _interval   = null;
let _timeLeft   = 0;
let _secs       = DEFAULT_SECS;
let _questionIdx = 0;

// ─── Helpers DOM ─────────────────────────────────────────────────
function getBar()   { return document.getElementById('question-timer-bar'); }
function getCount() { return document.getElementById('question-timer-count'); }
function getWrap()  { return document.getElementById('question-timer-wrap'); }

/** Crea la barra de progreso en el DOM si no existe */
function ensureBar() {
  if (getWrap()) return;

  const wrap = document.createElement('div');
  wrap.id = 'question-timer-wrap';
  wrap.style.cssText = `
    position: fixed; bottom: 4.5rem; left: 0; right: 0; z-index: 200;
    padding: 0 1rem;
    pointer-events: none;
    display: flex; align-items: center; gap: 0.75rem;
  `;

  wrap.innerHTML = `
    <span id="question-timer-count" style="
      font-size:0.875rem; font-weight:800; color:#ef4444;
      min-width:2.5rem; text-align:right;
    ">30s</span>
    <div style="flex:1; height:8px; background:#e2e8f0; border-radius:9999px; overflow:hidden;">
      <div id="question-timer-bar" style="
        height:100%; width:100%; border-radius:9999px;
        background: linear-gradient(90deg,#10b981,#3b82f6);
        transition: width 0.9s linear, background 0.3s;
      "></div>
    </div>
    <span style="font-size:0.75rem; color:#94a3b8; font-weight:600;">⏱ por preg.</span>
  `;

  document.body.appendChild(wrap);
}

/** Actualiza la barra visualmente */
function updateBar() {
  const bar   = getBar();
  const count = getCount();

  const pct = (_timeLeft / _secs) * 100;

  if (bar) {
    bar.style.width = `${pct}%`;
    // Cambio de color según urgencia
    if (pct > 60) bar.style.background = 'linear-gradient(90deg,#10b981,#3b82f6)';
    else if (pct > 30) bar.style.background = 'linear-gradient(90deg,#f59e0b,#ef4444)';
    else bar.style.background = '#ef4444';
  }

  if (count) count.textContent = `${_timeLeft}s`;
}

/** Avanza a la siguiente pregunta sin responder */
function advanceToNext() {
  const questions = state.exam.data?.questions || [];

  // Buscar siguiente sin responder
  let nextIdx = _questionIdx + 1;
  while (nextIdx < questions.length && state.exam.answers[nextIdx] !== undefined) {
    nextIdx++;
  }

  if (nextIdx >= questions.length) {
    // Fin del examen
    stop();
    showToast('⏱️ Tiempo agotado en todas las preguntas', 'warning');
    return;
  }

  // Scroll a la siguiente pregunta
  const card = document.getElementById(`question-card-${nextIdx}`);
  if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });

  _questionIdx = nextIdx;
  _timeLeft    = _secs;
  updateBar();
}

// ─── API Pública ──────────────────────────────────────────────────

export const QuestionTimer = {

  /** Arranca el contrarreloj. Llama a advanceToNext cuando acaba el tiempo. */
  start(secondsPerQuestion = DEFAULT_SECS) {
    stop(); // Limpieza previa

    _secs        = secondsPerQuestion;
    _timeLeft    = secondsPerQuestion;
    _questionIdx = this._findFirstUnanswered();

    ensureBar();
    updateBar();

    _interval = setInterval(() => {
      if (state.exam.isFinished || state.exam.mode !== 'exam') {
        stop();
        return;
      }

      _timeLeft--;
      updateBar();

      if (_timeLeft <= 0) {
        showToast('⏱ ¡Tiempo! Siguiente pregunta…', 'warning');
        advanceToNext();
      }
    }, 1000);
  },

  /** Para el temporizador y oculta la barra */
  stop() {
    stop();
  },

  /** Resetea el contador cuando el usuario responde manualmente */
  onAnswered(questionIndex) {
    if (_interval === null) return; // No está activo

    // Si respondió la pregunta que estábamos contando
    if (questionIndex === _questionIdx) {
      _questionIdx = this._findFirstUnanswered();
      _timeLeft    = _secs;
      updateBar();
    }
  },

  /** Busca el primer índice sin responder */
  _findFirstUnanswered() {
    const questions = state.exam.data?.questions || [];
    for (let i = 0; i < questions.length; i++) {
      if (state.exam.answers[i] === undefined) return i;
    }
    return 0;
  },

  /** Verdadero si el contrarreloj está activo */
  get isActive() { return _interval !== null; }
};

/** Limpieza interna */
function stop() {
  if (_interval) {
    clearInterval(_interval);
    _interval = null;
  }
  const wrap = getWrap();
  if (wrap) wrap.remove();
}
