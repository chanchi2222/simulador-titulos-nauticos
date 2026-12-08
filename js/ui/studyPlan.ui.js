/**
 * js/ui/studyPlan.ui.js
 * Plan de estudio semanal generado automáticamente.
 */

import { state } from '../state.js';
import { getExamDate, getDaysUntilExam } from './countdown.ui.js';
import { escapeHtml } from '../utils/html.js';

const TOPICS_ROTATION = [
  { topic: 'Reglamento (RIPA)', icon: '🚢', priority: 'high' },
  { topic: 'Balizamiento', icon: '🔴', priority: 'high' },
  { topic: 'Seguridad', icon: '🦺', priority: 'medium' },
  { topic: 'Maniobra', icon: '⚓', priority: 'medium' },
  { topic: 'Carta', icon: '🗺️', priority: 'medium' },
  { topic: 'Nomenclatura náutica', icon: '📐', priority: 'low' },
  { topic: 'Legislación', icon: '📜', priority: 'low' },
];

const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function getWeakTopics() {
  const failures = state.history.allHistoricalFailures || [];
  const counts = {};
  failures.forEach(f => {
    const topic = f.topic || f.module || f.modulo || 'General';
    counts[topic] = (counts[topic] || 0) + 1;
  });
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]);
}

function generateWeekPlan() {
  const daysLeft = getDaysUntilExam();
  const weakTopics = getWeakTopics();
  const plan = [];

  for (let i = 0; i < 7; i++) {
    const date = new Date();
    date.setDate(date.getDate() + i);
    const dayName = DAY_NAMES[date.getDay()];

    let activity;
    if (daysLeft !== null && daysLeft <= 3 && i < daysLeft) {
      activity = { type: 'simulacro', text: 'Simulacro Oficial', icon: '⏱️' };
    } else if (i === 6 || (daysLeft !== null && i === daysLeft - 1)) {
      activity = { type: 'simulacro', text: 'Simulacro Completo', icon: '⏱️' };
    } else if (weakTopics.length > 0 && i % 2 === 0) {
      const topic = weakTopics[Math.floor(i / 2) % weakTopics.length];
      activity = { type: 'topic', text: topic, icon: '📝' };
    } else {
      const rotation = TOPICS_ROTATION[i % TOPICS_ROTATION.length];
      activity = { type: 'topic', text: rotation.topic, icon: rotation.icon };
    }

    plan.push({ dayName, date: date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }), ...activity });
  }

  return plan;
}

export function renderStudyPlan() {
  const container = document.getElementById('study-plan-container');
  if (!container) return;

  const examDate = getExamDate();
  if (!examDate) {
    container.classList.add('hidden');
    return;
  }

  const plan = generateWeekPlan();
  const today = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
  const daysLeft = getDaysUntilExam();
  const weakTopics = getWeakTopics();
  const focus = weakTopics[0] || plan[0].text;

  const todayBlock = daysLeft !== null && daysLeft <= 3
    ? { text: 'Simulacro oficial', detail: 'Un examen completo, con tiempo real.', action: 'startOfficialSimulacro', limit: 0 }
    : { text: focus, detail: '10 preguntas de lo que más fallas.', action: 'startTopicPracticeExam', limit: 10 };

  const actionAttrs = todayBlock.action === 'startOfficialSimulacro'
    ? 'data-action="startOfficialSimulacro"'
    : `data-action="startTopicPracticeExam" data-topic="${escapeHtml(todayBlock.text)}" data-limit="${todayBlock.limit}" data-mode="failures"`;

  container.classList.remove('hidden');
  container.innerHTML = `
    <div class="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl p-4 mb-4">
      <div class="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3 class="text-sm font-bold text-slate-700">📋 Hoy toca</h3>
          <p class="text-base font-extrabold text-slate-800 leading-tight">${escapeHtml(todayBlock.text)}</p>
          <p class="text-[11px] text-slate-500">${escapeHtml(todayBlock.detail)}</p>
        </div>
        <button ${actionAttrs}
          class="shrink-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3 py-2 rounded-lg transition">
          Empezar
        </button>
      </div>
      <div class="grid grid-cols-7 gap-1 text-center">
        ${plan.map(day => `
          <div class="flex flex-col items-center gap-1 p-1 rounded-lg ${day.date === today ? 'bg-blue-100 ring-2 ring-blue-400' : ''}">
            <span class="text-[10px] font-bold text-slate-500">${day.dayName}</span>
            <span class="text-lg">${day.icon}</span>
            <span class="text-[9px] text-slate-600 leading-tight truncate w-full">${escapeHtml(day.text.split('(')[0].trim())}</span>
          </div>
        `).join('')}
      </div>
    </div>`;
}
