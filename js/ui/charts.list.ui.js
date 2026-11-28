/**
 * js/ui/charts.list.ui.js
 * Renderizado de listas y barras de dominio del historial.
 */

import { state } from '../state.js';
import { escapeHtml } from '../utils/html.js';
import { getLicenseConfig } from '../config.js';
import { showHistoryListSkeleton } from './skeleton.ui.js';
import { renderNoHistoryEmptyState, renderNoFailuresEmptyState } from './emptyStates.ui.js';

const ICONS = {
  'Nomenclatura náutica': '🧭',
  'Elementos de amarre y fondeo': '⚓',
  'Seguridad': '⛑️',
  'Legislación': '⚖️',
  'Balizamiento': '🔴🟢',
  'Reglamento (RIPA)': '🚢',
  'Maniobra': '⚙️',
  'Emergencias en el mar': '🆘',
  'Meteorología': '☁️',
  'Teoría de la navegación': '🗺️',
  'Navegación: Carta Náutica': '📐',
};

const allModuleNames = Object.keys(ICONS);

export function renderExamList() {
  const listEl = document.getElementById('exam-history-list');
  const noMsg = document.getElementById('no-history-msg');

  if (!listEl) return;

  const history = state.history.examHistoryCache || [];

  // Mostrar skeleton si está cargando
  if (state.history.isLoading) {
    showHistoryListSkeleton(5);
    if (noMsg) noMsg.classList.add('hidden');
    return;
  }

  if (history.length === 0) {
    renderNoHistoryEmptyState('exam-history-list');
    if (noMsg) noMsg.classList.add('hidden');
    return;
  }

  listEl.innerHTML = '';
  if (noMsg) noMsg.classList.add('hidden');

  const examTitles = {};
  if (state.exams?.allExams) {
    Object.values(state.exams.allExams).forEach(ex => {
      if (ex.db_id) examTitles[ex.db_id] = ex.title;
    });
  }

  history.forEach(e => {
    const score = Number(e.score !== undefined ? e.score : e.general_correct) || 0;
    const total = Number(e.total_questions !== undefined ? e.total_questions : e.general_total) || 0;
    const percent = total > 0 ? Math.round((score / total) * 100) : 0;

    // El aprobado depende del título (PNB 17/27, PER 32/45, PY y CY 28/40).
    // Usamos el porcentaje para que también sea correcto en prácticas cortas.
    const licenseConfig = getLicenseConfig(e.license_type || state.app.activeLicense || 'PER');
    const isApto = e.is_apto !== undefined
      ? Boolean(e.is_apto)
      : total > 0 && percent / 100 >= licenseConfig.passingPercentage;

    const status = isApto ? 'Apto' : 'No Apto';
    const statusClass = isApto ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700';
    const date = new Date(e.created_at).toLocaleDateString();

    let title = e.exam_title || 'Examen realizado';
    if (e.mode === 'topic') title = 'Práctica por tema';
    else if (e.mode === 'simulacro') title = 'Simulacro';
    else if (e.mode === 'survival') title = 'Supervivencia';
    if (e.exam_id) {
      if (examTitles[e.exam_id]) {
        title = examTitles[e.exam_id];
      } else if (e.exam_id === 'random-custom') {
        title = 'Test Aleatorio';
      } else if (e.exam_id === 'mix-national') {
        title = 'Mix Nacional';
      }
    }

    listEl.innerHTML += `
      <div class="flex justify-between items-center p-3 bg-white border border-slate-200 rounded-lg shadow-sm hover:shadow-md transition">
        <div class="flex flex-col items-start">
          <span class="text-sm font-bold text-slate-800">${escapeHtml(title)}</span>
          <span class="text-xs text-slate-500">${escapeHtml(date)}</span>
        </div>
        <div class="flex items-center gap-3">
          <div class="px-2 py-1 rounded text-xs font-bold ${statusClass}">${status} (${percent}%)</div>
        </div>
      </div>
    `;
  });
}

export function renderMasteryBars() {
  const container = document.getElementById('mastery-status');
  if (!container) return;

  const failures = state.history.allHistoricalFailures || [];
  const hasActivity = (state.history.examHistoryCache || []).length > 0;
  const DUMMY_TOTAL = 40;

  const uniqueFailuresByModule = {};
  allModuleNames.forEach(m => { uniqueFailuresByModule[m] = new Set(); });

  failures.forEach(f => {
    const topic = f.topic || f.module || f.modulo;
    const uniqueId = f.question_id || f.q || f.question_text;
    if (topic && uniqueFailuresByModule[topic] && uniqueId) {
      uniqueFailuresByModule[topic].add(uniqueId);
    }
  });

  let html = '';

  allModuleNames.forEach(module => {
    const totalFailed = uniqueFailuresByModule[module].size;
    const totalCorrectUnique = Math.max(0, DUMMY_TOTAL - totalFailed);

    let masteryPercent = 0;
    let barColor = 'bg-slate-200';
    let statusText = 'Pendiente';
    let percentClass = 'text-slate-400';

    if (hasActivity) {
      masteryPercent = Math.round((totalCorrectUnique / DUMMY_TOTAL) * 100);

      if (totalFailed === 0) {
        barColor = 'bg-blue-500';
        statusText = 'Sin fallos 🛡️';
        percentClass = 'text-blue-600';
      } else if (masteryPercent > 90) {
        barColor = 'bg-green-600';
        statusText = 'Excelente ✅';
        percentClass = 'text-green-600';
      } else if (masteryPercent >= 70) {
        barColor = 'bg-yellow-500';
        statusText = 'Aceptable';
        percentClass = 'text-yellow-600';
      } else {
        barColor = 'bg-orange-500';
        statusText = 'Mejorable';
        percentClass = 'text-orange-600';
      }

      if (totalFailed > 15) {
        barColor = 'bg-red-600';
        statusText = 'Crítico 🆘';
        percentClass = 'text-red-600';
      }
    }

    const icon = ICONS[module] || '⚓';

    html += `
      <div class="space-y-1 mb-3">
        <div class="flex justify-between items-center text-sm font-semibold text-slate-700">
          <span>${escapeHtml(icon)} ${escapeHtml(module)}</span>
          <span class="${percentClass}">${masteryPercent}%</span>
        </div>
        <div class="w-full h-4 bg-slate-200 rounded-full overflow-hidden shadow-inner">
          <div class="h-full ${barColor} flex items-center justify-center text-[0.65rem] font-bold text-white transition-all duration-1000 ease-out whitespace-nowrap px-2" style="width: ${Math.max(masteryPercent, 5)}%;">
            ${masteryPercent > 25 ? statusText : ''}
          </div>
        </div>
        <p class="text-[10px] text-slate-400 text-right italic">
          ${hasActivity ? `Fallos únicos: ${escapeHtml(totalFailed)} de ${escapeHtml(DUMMY_TOTAL)}` : 'Sin actividad registrada'}
        </p>
      </div>
    `;
  });

  container.innerHTML = html;
}

export function renderFailuresList() {
  const container = document.getElementById('failures-content');
  if (!container) return;

  const failures = state.history.allHistoricalFailures || [];

  if (failures.length === 0) {
    renderNoFailuresEmptyState('failures-content');
    return;
  }

  const uniqueFailures = {};
  failures.forEach(f => {
    const id = f.question_id || f.q;
    if (!id) return;
    if (!uniqueFailures[id]) {
      uniqueFailures[id] = { ...f, count: 0 };
    }
    uniqueFailures[id].count++;
  });

  let html = '<div class="space-y-3">';
  Object.values(uniqueFailures).forEach(f => {
    const questionText = f.question_text || f.q || 'Pregunta no disponible';
    const topic = f.topic || f.module || 'General';
    const questionId = f.question_id || f.q;

    html += `
      <div class="bg-white p-4 rounded-lg border border-slate-200 flex items-center justify-between gap-4 animate-fade-in">
        <div>
          <p class="text-sm font-medium text-slate-800">${escapeHtml(questionText)}</p>
          <div class="flex items-center gap-4 mt-2">
            <span class="text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">${escapeHtml(topic)}</span>
            <span class="text-xs font-bold text-red-600">Fallada ${escapeHtml(f.count)} ${f.count > 1 ? 'veces' : 'vez'}</span>
          </div>
        </div>
        <button data-action="markFailureLearned" data-qid="${escapeHtml(questionId)}" class="p-2 rounded-full bg-emerald-100 text-emerald-600 hover:bg-emerald-200 transition shrink-0" title="Marcar como aprendida">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </button>
      </div>
    `;
  });
  html += '</div>';
  container.innerHTML = html;
}
