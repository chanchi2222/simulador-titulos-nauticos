/**
 * js/ui/charts.ui.js
 * Gráficas Chart.js y orquestación del modal de historial.
 */

import { state } from '../state.js';
import { escapeHtml } from '../utils/html.js';
import { renderExamList, renderMasteryBars, renderFailuresList } from './charts.list.ui.js';

let Chart = null;

async function loadChart() {
  if (!Chart) {
    const module = await import('chart.js/auto');
    Chart = module.default;
  }
  return Chart;
}

let failureChartInstance = null;
let progressChartInstance = null;
let radarChartInstance = null;
let resultsRadarChartInstance = null; // era window.resultsRadarChartInstance

export function renderHistoryCharts() {
  const summary = document.getElementById('summary-content');
  const history = document.getElementById('history-content');
  const progress = document.getElementById('progress-content');

  if (!summary || !history || !progress) return;

  if (summary) summary.innerHTML = '';
  if (history) history.innerHTML = '';
  if (progress) progress.innerHTML = '';

  const historyData = state.history.examHistoryCache || [];
  const failuresData = state.history.allHistoricalFailures || [];

  const totalExams = historyData.length;
  const uniqueFailureIds = new Set(failuresData.map(f => f.question_id || f.q));

  summary.innerHTML = `
    <div class="grid grid-cols-2 gap-4 mb-6">
      <div class="bg-blue-50 p-5 rounded-xl text-center">
        <div class="text-3xl font-black text-blue-700">${totalExams}</div>
        <div class="text-xs text-slate-600 uppercase tracking-wide">Exámenes realizados</div>
      </div>
      <div class="bg-red-50 p-5 rounded-xl text-center">
        <div class="text-3xl font-black text-red-600">${uniqueFailureIds.size}</div>
        <div class="text-xs text-slate-600 uppercase tracking-wide">Fallos totales</div>
      </div>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-100 mb-6">
      <h4 class="font-bold text-slate-700 mb-4 uppercase text-xs tracking-wider">Tu Nivel de Capitán</h4>
      <div id="mastery-status"></div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-100 flex flex-col items-center">
        <h4 class="font-bold text-slate-700 mb-2 text-sm">Dominio por Temas</h4>
        <div class="relative w-full h-64">
          <canvas id="radar-chart-canvas"></canvas>
        </div>
      </div>
      <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-100">
        <h4 class="font-bold text-red-500 mb-2 text-sm">Tus Puntos Débiles</h4>
        <div class="relative w-full h-64">
          <canvas id="failure-chart-canvas"></canvas>
        </div>
      </div>
    </div>
  `;

  history.innerHTML = `
    <div id="exam-history-list" class="space-y-3"></div>
    <div id="no-history-msg" class="hidden text-center py-12 text-slate-400">
      <p class="text-4xl mb-2">📭</p>
      <p>Aún no has hecho ningún examen.</p>
    </div>
  `;

  progress.innerHTML = `
    <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-100 h-80">
      <h4 class="font-bold text-blue-600 mb-4 text-sm">Tu evolución temporal</h4>
      <div class="relative w-full h-full pb-6">
        <canvas id="progress-chart-canvas"></canvas>
      </div>
    </div>
  `;

  const failuresContent = document.createElement('div');
  failuresContent.id = 'failures-content';
  failuresContent.className = 'hidden animate-fade-in space-y-3';
  summary.parentElement.appendChild(failuresContent);

  renderExamList();
  renderMasteryBars();
  renderFailuresList();

  // Lazy-load Chart.js solo cuando se abre el historial
  loadChart().then(() => {
    renderFailureChart();
    renderRadarChart();
    renderProgressChart();
  });
}

function renderFailureChart() {
  const ctx = document.getElementById('failure-chart-canvas')?.getContext('2d');
  if (!ctx) return;
  if (failureChartInstance) failureChartInstance.destroy();

  const counts = {};
  (state.history.allHistoricalFailures || []).forEach(f => {
    const topic = f.topic || f.module || f.modulo || 'General';
    counts[topic] = (counts[topic] || 0) + 1;
  });

  const sortedLabels = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 5);
  const sortedData = sortedLabels.map(l => counts[l]);

  failureChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sortedLabels,
      datasets: [{
        label: 'Errores',
        data: sortedData,
        backgroundColor: 'rgba(239, 68, 68, 0.7)',
        borderRadius: 4,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
    },
  });
}

function renderRadarChart() {
  const ctx = document.getElementById('radar-chart-canvas')?.getContext('2d');
  if (!ctx) return;
  if (radarChartInstance) radarChartInstance.destroy();

  // Calcular dominio real por tema desde historial de exámenes
  const historyData = state.history.examHistoryCache || [];
  const failuresData = state.history.allHistoricalFailures || [];

  // Contar fallos por tema
  const failsByTopic = {};
  failuresData.forEach(f => {
    const topic = f.topic || f.module || f.modulo || 'General';
    failsByTopic[topic] = (failsByTopic[topic] || 0) + 1;
  });

  // Contar preguntas totales respondidas por tema (aprox. desde exámenes completados)
  const totalByTopic = {};
  historyData.forEach(h => {
    if (h.topic_stats) {
      Object.entries(h.topic_stats).forEach(([topic, stat]) => {
        totalByTopic[topic] = (totalByTopic[topic] || 0) + (stat.total || 0);
      });
    }
  });

  // Si no hay datos de topic_stats, estimar desde fallos + nota media
  const topics = Object.keys(failsByTopic);
  if (topics.length === 0) {
    // Sin datos: mostrar mensaje en lugar de chart vacío
    ctx.canvas.parentElement.innerHTML = '<p class="text-center text-slate-400 text-sm mt-8">Realiza algunos exámenes para ver tu dominio por temas</p>';
    return;
  }

  // Calcular porcentaje de acierto: 100 - (fallos / total estimado * 100)
  const labels = topics.sort((a, b) => (failsByTopic[b] || 0) - (failsByTopic[a] || 0)).slice(0, 8);
  const data = labels.map(topic => {
    const fails = failsByTopic[topic] || 0;
    const total = totalByTopic[topic] || Math.max(fails * 2, 10);
    return Math.round(Math.max(0, ((total - fails) / total) * 100));
  });

  radarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels: labels.map(l => l.length > 15 ? l.substring(0, 15) + '…' : l),
      datasets: [{
        label: '% Dominio',
        data,
        fill: true,
        backgroundColor: 'rgba(59, 130, 246, 0.2)',
        borderColor: 'rgb(59, 130, 246)',
        pointBackgroundColor: 'rgb(59, 130, 246)',
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { r: { suggestedMin: 0, suggestedMax: 100 } },
      plugins: {
        tooltip: {
          callbacks: {
            label: ctx => `${ctx.raw}% dominio`
          }
        }
      }
    },
  });
}

function renderProgressChart() {
  const ctx = document.getElementById('progress-chart-canvas')?.getContext('2d');
  if (!ctx) return;
  if (progressChartInstance) progressChartInstance.destroy();

  const history = (state.history.examHistoryCache || []).slice(0, 10).reverse();

  const pointColors = history.map(h => {
    const score = h.score !== undefined ? h.score : h.general_correct;
    const isPass = h.is_apto !== undefined ? h.is_apto : score >= 32;
    return isPass ? '#16a34a' : '#dc2626';
  });

  progressChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: history.map((_, i) => `Examen ${i + 1}`),
      datasets: [{
        label: 'Nota (sobre 10)',
        data: history.map(h => {
          const score = h.score !== undefined ? h.score : h.general_correct;
          const total = h.total_questions !== undefined ? h.total_questions : h.general_total;
          return total > 0 ? (score / total) * 10 : 0;
        }),
        borderColor: 'rgb(99, 102, 241)',
        backgroundColor: 'rgba(99, 102, 241, 0.1)',
        pointBackgroundColor: pointColors,
        pointBorderColor: '#ffffff',
        pointBorderWidth: 2,
        pointRadius: 6,
        pointHoverRadius: 8,
        tension: 0.3,
        fill: true,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: { beginAtZero: true, max: 10, grid: { color: '#f1f5f9' } },
        x: { grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: context => `Nota: ${context.raw.toFixed(1)}`,
          },
        },
      },
    },
  });
}

export async function renderResultsRadarChart(topicStats) {
  await loadChart();
  const ctx = document.getElementById('results-radar-chart')?.getContext('2d');
  if (!ctx) return;

  if (resultsRadarChartInstance) {
    resultsRadarChartInstance.destroy();
  }

  const labels = Object.keys(topicStats).filter(k => topicStats[k].total > 0);
  const data = labels.map(m =>
    topicStats[m].total > 0 ? Math.round((topicStats[m].correct / topicStats[m].total) * 100) : 0
  );

  resultsRadarChartInstance = new Chart(ctx, {
    type: 'radar',
    data: {
      labels,
      datasets: [{
        label: '% Aciertos',
        data,
        fill: true,
        backgroundColor: 'rgba(59, 130, 246, 0.2)',
        borderColor: 'rgb(59, 130, 246)',
        pointBackgroundColor: 'rgb(59, 130, 246)',
        pointBorderColor: '#fff',
        pointHoverBackgroundColor: '#fff',
        pointHoverBorderColor: 'rgb(59, 130, 246)',
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        r: {
          angleLines: { display: false },
          suggestedMin: 0,
          suggestedMax: 100,
          pointLabels: { font: { size: 10, weight: 'bold' } },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => `${ctx.raw}% aciertos`
          }
        }
      },
    },
  });
}

export function switchTab(tab) {
  ['summary', 'history', 'progress', 'failures'].forEach(t => {
    const tabEl = document.getElementById(`tab-${t}`);
    if (!tabEl) return;
    tabEl.classList.remove('active', 'border-blue-600', 'text-blue-600');
    tabEl.classList.add('border-transparent', 'text-slate-500');
    document.getElementById(`${t}-content`)?.classList.add('hidden');
  });

  document.getElementById(`tab-${tab}`)?.classList.add('active');
  document.getElementById(`${tab}-content`)?.classList.remove('hidden');

  if (tab === 'progress' && progressChartInstance) {
    setTimeout(() => progressChartInstance.resize(), 50);
  }
  if (tab === 'summary') {
    setTimeout(() => {
      if (failureChartInstance) failureChartInstance.resize();
      if (radarChartInstance) radarChartInstance.resize();
    }, 50);
  }
}
