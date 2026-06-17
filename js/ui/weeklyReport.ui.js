/**
 * js/ui/weeklyReport.ui.js
 * Resumen semanal que se muestra los lunes.
 */

import { state } from '../state.js';
import { showToast } from './toast.ui.js';

const STORAGE_KEY = 'per_weekly_report_shown';

function getWeekStart() {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1);
  const monday = new Date(now.setDate(diff));
  monday.setHours(0, 0, 0, 0);
  return monday;
}

function getLastWeekExams() {
  const history = state.history.examHistoryCache || [];
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  weekAgo.setHours(0, 0, 0, 0);

  return history.filter(h => new Date(h.created_at) >= weekAgo);
}

export function showWeeklyReportIfNeeded() {
  const today = new Date();
  if (today.getDay() !== 1) return; // Solo los lunes

  const weekKey = getWeekStart().toISOString().split('T')[0];
  if (localStorage.getItem(STORAGE_KEY) === weekKey) return;

  const weekExams = getLastWeekExams();
  if (weekExams.length === 0) return;

  localStorage.setItem(STORAGE_KEY, weekKey);

  const passed = weekExams.filter(e => e.is_apto || (e.score >= 32)).length;
  const totalExams = weekExams.length;
  const avgScore = weekExams.reduce((acc, h) => {
    const s = h.score !== undefined ? h.score : h.general_correct;
    const t = h.total_questions !== undefined ? h.total_questions : h.general_total;
    return acc + (t > 0 ? (s / t) * 100 : 0);
  }, 0) / totalExams;

  const streak = state.user.streak?.count || 0;

  const container = document.getElementById('weekly-report-container');
  if (!container) return;

  container.classList.remove('hidden');
  container.innerHTML = `
    <div class="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 rounded-xl p-4 mb-4 relative">
      <button onclick="this.parentElement.parentElement.classList.add('hidden')" class="absolute top-2 right-2 text-slate-400 hover:text-slate-600">&times;</button>
      <h3 class="text-sm font-bold text-indigo-700 mb-2">📊 Tu semana en resumen</h3>
      <div class="grid grid-cols-3 gap-3 text-center">
        <div>
          <div class="text-2xl font-black text-indigo-600">${totalExams}</div>
          <div class="text-[10px] text-slate-500">Exámenes</div>
        </div>
        <div>
          <div class="text-2xl font-black text-emerald-600">${Math.round(avgScore)}%</div>
          <div class="text-[10px] text-slate-500">Media</div>
        </div>
        <div>
          <div class="text-2xl font-black text-orange-500">${streak}</div>
          <div class="text-[10px] text-slate-500">Racha</div>
        </div>
      </div>
      ${passed === totalExams && totalExams > 2 ? '<p class="text-xs text-center text-emerald-600 font-bold mt-2">Semana perfecta. ¡Sigue así!</p>' : ''}
      ${avgScore < 70 ? '<p class="text-xs text-center text-orange-600 mt-2">Refuerza tus temas débiles esta semana.</p>' : ''}
    </div>`;
}
