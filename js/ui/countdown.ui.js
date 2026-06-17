/**
 * js/ui/countdown.ui.js
 * Cuenta atrás hasta la fecha del examen + sugerencia diaria.
 */

import { state } from '../state.js';
import { showToast } from './toast.ui.js';
import { getLicenseConfig } from '../config.js';

const STORAGE_KEY = 'per_exam_date';

const DAILY_SUGGESTIONS = [
  { topic: 'Reglamento (RIPA)', icon: '🚢' },
  { topic: 'Balizamiento', icon: '🔴' },
  { topic: 'Seguridad', icon: '🦺' },
  { topic: 'Maniobra', icon: '⚓' },
  { topic: 'Nomenclatura náutica', icon: '📐' },
  { topic: 'Legislación', icon: '📜' },
  { topic: 'Carta', icon: '🗺️' },
];

export function getExamDate() {
  return localStorage.getItem(STORAGE_KEY);
}

export function setExamDate(dateStr) {
  if (dateStr) {
    localStorage.setItem(STORAGE_KEY, dateStr);
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
  renderCountdown();
}

export function getDaysUntilExam() {
  const dateStr = getExamDate();
  if (!dateStr) return null;
  const examDate = new Date(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  examDate.setHours(0, 0, 0, 0);
  return Math.ceil((examDate - today) / 86400000);
}

function getDailySuggestion(daysLeft) {
  if (daysLeft === null || daysLeft <= 0) return null;
  const dayOfWeek = new Date().getDay();
  const suggestion = DAILY_SUGGESTIONS[dayOfWeek % DAILY_SUGGESTIONS.length];

  if (daysLeft <= 3) {
    return { text: `Repasa Balizamiento y RIPA (temas eliminatorios)`, icon: '🔥' };
  }
  if (daysLeft <= 7) {
    return { text: `Haz un simulacro oficial completo`, icon: '⏱️' };
  }
  return { text: `Hoy toca: ${suggestion.topic}`, icon: suggestion.icon };
}

export function renderCountdown() {
  const container = document.getElementById('exam-countdown-container');
  if (!container) return;

  const daysLeft = getDaysUntilExam();

  if (daysLeft === null) {
    container.innerHTML = `
      <div class="flex items-center gap-2 text-xs text-slate-500 cursor-pointer hover:text-blue-600 transition" data-action="openExamDatePicker">
        <span>📅</span> <span>Pon la fecha de tu examen</span>
      </div>`;
    return;
  }

  if (daysLeft < 0) {
    container.innerHTML = `
      <div class="flex items-center gap-2 text-xs text-emerald-600 font-bold cursor-pointer" data-action="openExamDatePicker">
        <span>🎉</span> <span>¡Tu examen ya pasó! Pon nueva fecha</span>
      </div>`;
    return;
  }

  const suggestion = getDailySuggestion(daysLeft);
  const urgencyColor = daysLeft <= 3 ? 'text-red-600' : daysLeft <= 7 ? 'text-orange-600' : 'text-blue-600';

  container.innerHTML = `
    <div class="flex items-center gap-3 text-xs cursor-pointer" data-action="openExamDatePicker">
      <span class="font-black text-lg ${urgencyColor}">${daysLeft}</span>
      <div class="flex flex-col">
        <span class="font-bold ${urgencyColor}">días para tu examen</span>
        ${suggestion ? `<span class="text-slate-500">${suggestion.icon} ${suggestion.text}</span>` : ''}
      </div>
    </div>`;
}

export function openExamDatePicker() {
  const current = getExamDate() || '';
  const min = new Date().toISOString().split('T')[0];

  const modal = document.createElement('div');
  modal.id = 'exam-date-modal';
  modal.className = 'fixed inset-0 bg-slate-900/80 flex items-center justify-center p-4 z-50';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Fecha de examen');
  modal.innerHTML = `
    <div class="bg-white rounded-xl p-6 max-w-sm w-full shadow-2xl">
      <h3 class="font-bold text-lg text-slate-800 mb-4">📅 ¿Cuándo es tu examen?</h3>
      <input type="date" id="exam-date-input" value="${current}" min="${min}"
        class="w-full p-3 border border-slate-300 rounded-lg mb-4 text-sm outline-none focus:border-blue-500">
      <div class="flex gap-2">
        <button id="exam-date-save" class="flex-1 bg-blue-600 text-white font-bold py-2 rounded-lg hover:bg-blue-700 transition text-sm">Guardar</button>
        <button id="exam-date-clear" class="px-4 bg-slate-100 text-slate-600 font-bold py-2 rounded-lg hover:bg-slate-200 transition text-sm">Borrar</button>
        <button id="exam-date-cancel" class="px-4 bg-slate-100 text-slate-600 font-bold py-2 rounded-lg hover:bg-slate-200 transition text-sm">Cancelar</button>
      </div>
    </div>`;

  document.body.appendChild(modal);

  modal.querySelector('#exam-date-save').addEventListener('click', () => {
    const val = document.getElementById('exam-date-input').value;
    if (val) {
      setExamDate(val);
      showToast('📅 Fecha de examen guardada', 'success');
    }
    modal.remove();
  });

  modal.querySelector('#exam-date-clear').addEventListener('click', () => {
    setExamDate(null);
    modal.remove();
  });

  modal.querySelector('#exam-date-cancel').addEventListener('click', () => {
    modal.remove();
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.remove();
  });
}
