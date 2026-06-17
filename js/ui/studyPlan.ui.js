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

  container.classList.remove('hidden');
  container.innerHTML = `
    <div class="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl p-4 mb-4">
      <h3 class="text-sm font-bold text-slate-700 mb-3">📋 Tu plan de esta semana</h3>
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
