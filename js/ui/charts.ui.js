/**
 * js/ui/charts.ui.js
 * Encargado de renderizar gráficas y barras de progreso en el Historial.
 */
import { state } from '../state.js';
import { escapeHtml } from '../utils/html.js';
import Chart from 'chart.js/auto';

let resultsChartInstance = null;
let failureChartInstance = null;
let progressChartInstance = null;
let radarChartInstance = null;

// TUS ICONOS CLÁSICOS RECUPERADOS
const ICONS = { 
    "Nomenclatura náutica": "🧭", 
    "Elementos de amarre y fondeo": "⚓", 
    "Seguridad": "⛑️", 
    "Legislación": "⚖️", 
    "Balizamiento": "🔴🟢", 
    "Reglamento (RIPA)": "🚢", 
    "Maniobra": "⚙️", 
    "Emergencias en el mar": "🆘", 
    "Meteorología": "☁️", 
    "Teoría de la navegación": "🗺️", 
    "Navegación: Carta Náutica": "📐" 
};

const allModuleNames = Object.keys(ICONS);

// --- FUNCIÓN PRINCIPAL ---
export function renderHistoryCharts() {
  console.log('📈 renderHistoryCharts ejecutado');
   console.log('📦 state.history:', state.history);

   const summary = document.getElementById('summary-content');
  const history = document.getElementById('history-content');
  const progress = document.getElementById('progress-content');

  // 🔥 RESET DURO (CLAVE) para evitar duplicados al reabrir
  if (summary) summary.innerHTML = '';
  if (history) history.innerHTML = '';
  if (progress) progress.innerHTML = '';

  // ✅ USAMOS LOS NOMBRES CORRECTOS DEL ESTADO
  const historyData = state.history.examHistoryCache || [];
  const failuresData = state.history.allHistoricalFailures || [];

  const totalExams = historyData.length;
  // Contamos fallos únicos para la tarjeta de resumen
  const uniqueFailureIds = new Set(failuresData.map(f => f.question_id || f.q));

  // 1️⃣ RECONSTRUIR PESTAÑA RESUMEN (HTML + CANVASES)
  summary.innerHTML = `
    <div class="grid grid-cols-2 gap-4 mb-6">
      <div class="bg-blue-50 p-5 rounded-xl text-center">
        <div class="text-3xl font-black text-blue-700">${totalExams}</div>
        <div class="text-xs text-slate-600 uppercase tracking-wide">
          Exámenes realizados
        </div>
      </div>

      <div class="bg-red-50 p-5 rounded-xl text-center">
        <div class="text-3xl font-black text-red-600">${uniqueFailureIds.size}</div>
        <div class="text-xs text-slate-600 uppercase tracking-wide">
          Fallos totales
        </div>
      </div>
    </div>

    <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-100 mb-6">
        <h4 class="font-bold text-slate-700 mb-4 uppercase text-xs tracking-wider">Tu Nivel de Capitán</h4>
        <div id="mastery-status">
            <!-- Aquí se inyectan las barras -->
        </div>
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

  // 2️⃣ RECONSTRUIR PESTAÑA HISTORIAL
  history.innerHTML = `
    <div id="exam-history-list" class="space-y-3"></div>
    <div id="no-history-msg" class="hidden text-center py-12 text-slate-400">
        <p class="text-4xl mb-2">📭</p>
        <p>Aún no has hecho ningún examen.</p>
    </div>
  `;

  // 3️⃣ RECONSTRUIR PESTAÑA PROGRESO
  progress.innerHTML = `
    <div class="bg-white p-5 rounded-xl shadow-sm border border-slate-100 h-80">
        <h4 class="font-bold text-blue-600 mb-4 text-sm">Tu evolución temporal</h4>
        <div class="relative w-full h-full pb-6">
            <canvas id="progress-chart-canvas"></canvas>
        </div>
    </div>
  `;

  // 4️⃣ RECONSTRUIR PESTAÑA FALLOS
  const failuresContent = document.createElement('div');
  failuresContent.id = 'failures-content';
  failuresContent.className = 'hidden animate-fade-in space-y-3';
  summary.parentElement.appendChild(failuresContent);

  // 4️⃣ LLAMAR A LOS RENDERIZADORES (Ahora sí existen los elementos)
  renderExamList();
  renderMasteryBars();
  renderFailureChart();
  renderRadarChart();
  renderProgressChart();
  renderFailuresList();
}


// --- 1. LISTADO DE EXÁMENES ---
function renderExamList() {
    const listEl = document.getElementById('exam-history-list');
    const noMsg = document.getElementById('no-history-msg');
    
    if (!listEl) return;
    listEl.innerHTML = '';

    // ✅ CORREGIDO: examHistoryCache
    const history = state.history.examHistoryCache || [];

    if (history.length === 0) {
        if(noMsg) noMsg.classList.remove('hidden');
        return;
    }
    
    if(noMsg) noMsg.classList.add('hidden');

    // 🗺️ MAPA DE TÍTULOS (Optimización)
    const examTitles = {};
    if (state.exams?.allExams) {
        Object.values(state.exams.allExams).forEach(ex => {
            if (ex.db_id) examTitles[ex.db_id] = ex.title;
        });
    }

    history.forEach(e => {
        // ✅ CORREGIDO: Soporte para nombres de columnas nuevos y viejos
        const score = e.score !== undefined ? e.score : e.general_correct;
        const total = e.total_questions !== undefined ? e.total_questions : e.general_total;
        
        // Calculamos apto si no viene dado (suponiendo 45 preguntas -> 32 aciertos)
        const isApto = e.is_apto !== undefined ? e.is_apto : (score >= 32);
        
        const status = isApto ? 'Apto' : 'No Apto';
        const statusClass = isApto ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700';
        const percent = total > 0 ? Math.round((score / total) * 100) : 0;
        const date = new Date(e.created_at).toLocaleDateString();
        
        // 🏷️ RESOLUCIÓN DE TÍTULO
        let title = e.exam_title || `Examen realizado`;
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

// --- 2. BARRAS DE DOMINIO (RECUPERADAS DEL 4.3) ---
function renderMasteryBars() {
    const container = document.getElementById('mastery-status');
    if (!container) return;

    // ✅ CORREGIDO: allHistoricalFailures
    const failures = state.history.allHistoricalFailures || [];
    // Comprobamos si hay actividad real (exámenes hechos)
    const hasActivity = (state.history.examHistoryCache || []).length > 0;
    
    // Lógica original de cálculo
    const uniqueFailuresByModule = {};
    const totalQuestionsByModule = {};
    const DUMMY_TOTAL_QUESTIONS = 40; // Estimación base para calcular %

    allModuleNames.forEach(m => {
        uniqueFailuresByModule[m] = new Set();
        totalQuestionsByModule[m] = DUMMY_TOTAL_QUESTIONS;
    });

    // Procesar fallos reales
    failures.forEach(f => {
        // 1. Normalizar nombre del tema (puede venir como topic, module o modulo)
        const topic = f.topic || f.module || f.modulo;
        // 2. Usar ID para unicidad (o texto como fallback)
        const uniqueId = f.question_id || f.q || f.question_text;

        if (topic && uniqueFailuresByModule[topic] && uniqueId) {
            uniqueFailuresByModule[topic].add(uniqueId);
        }
    });

    let html = '';
    
    // Renderizar cada barra
    allModuleNames.forEach(module => {
        const totalFailed = uniqueFailuresByModule[module].size;
        const totalQ = totalQuestionsByModule[module];
        
        // Calculamos "Dominio" como lo inverso a los fallos
        const totalCorrectUnique = Math.max(0, totalQ - totalFailed);
        
        let masteryPercent = 0;
        let barColor = 'bg-slate-200';
        let statusText = 'Pendiente';
        let percentClass = 'text-slate-400';
        
        if (hasActivity) {
            masteryPercent = Math.round((totalCorrectUnique / totalQ) * 100);
            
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
                    ${hasActivity ? `Fallos únicos: ${escapeHtml(totalFailed)} de ${escapeHtml(totalQ)}` : 'Sin actividad registrada'}
                </p>
            </div>
        `;
    });

    container.innerHTML = html;
}

function renderFailuresList() {
    const container = document.getElementById('failures-content');
    if (!container) return;

    const failures = state.history.allHistoricalFailures || [];
    if (failures.length === 0) {
        container.innerHTML = `
            <div class="text-center py-12 text-slate-400">
                <p class="text-4xl mb-2">🎉</p>
                <p>¡Felicidades! No tienes fallos registrados.</p>
            </div>`;
        return;
    }

    // Agrupar para mostrar preguntas únicas y contar repeticiones
    const uniqueFailures = {};
    failures.forEach(f => {
        const id = f.question_id || f.q;
        if (!id) return; // Ignorar fallos sin ID

        if (!uniqueFailures[id]) {
            uniqueFailures[id] = {
                ...f,
                count: 0
            };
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

// --- 3. GRÁFICAS (Chart.js) ---

function renderFailureChart() {
    const ctx = document.getElementById('failure-chart-canvas')?.getContext('2d');
    if (!ctx) return;
    if (failureChartInstance) failureChartInstance.destroy();

    // Agrupar fallos por módulo
    const counts = {};
    // ✅ CORREGIDO: allHistoricalFailures
    (state.history.allHistoricalFailures || []).forEach(f => {
        const topic = f.topic || f.module || f.modulo || 'General';
        counts[topic] = (counts[topic] || 0) + 1;
    });

    // Ordenar para mostrar los peores primero
    const sortedLabels = Object.keys(counts).sort((a,b) => counts[b] - counts[a]).slice(0, 5);
    const sortedData = sortedLabels.map(l => counts[l]);

    failureChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: sortedLabels,
            datasets: [{
                label: 'Errores',
                data: sortedData,
                backgroundColor: 'rgba(239, 68, 68, 0.7)',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } }
        }
    });
}

function renderRadarChart() {
    const ctx = document.getElementById('radar-chart-canvas')?.getContext('2d');
    if (!ctx) return;
    if (radarChartInstance) radarChartInstance.destroy();

    // Datos simulados para el radar (idealmente vendrían de estadísticas más complejas)
    // Aquí usamos una inversa de los fallos para simular "fuerza"
    const labels = ["RIPA", "Balizamiento", "Maniobra", "Seguridad", "Carta"];
    const data = [80, 65, 90, 70, 50]; // Placeholder, se puede conectar a lógica real luego

    radarChartInstance = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Nivel',
                data: data,
                fill: true,
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                borderColor: 'rgb(59, 130, 246)',
                pointBackgroundColor: 'rgb(59, 130, 246)',
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { r: { suggestedMin: 0, suggestedMax: 100 } }
        }
    });
}

function renderProgressChart() {
    const ctx = document.getElementById('progress-chart-canvas')?.getContext('2d');
    if (!ctx) return;
    if (progressChartInstance) progressChartInstance.destroy();

    // ✅ CORREGIDO: examHistoryCache
    const history = (state.history.examHistoryCache || []).slice(0, 10).reverse();
    
    // Colores dinámicos según aprobado/suspenso
    const pointColors = history.map(h => {
        const score = h.score !== undefined ? h.score : h.general_correct;
        // Criterio PER: 32 aciertos o flag is_apto
        const isPass = h.is_apto !== undefined ? h.is_apto : (score >= 32);
        return isPass ? '#16a34a' : '#dc2626'; // Green-600 vs Red-600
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
                // Estilos de puntos
                pointBackgroundColor: pointColors,
                pointBorderColor: '#ffffff',
                pointBorderWidth: 2,
                pointRadius: 6,
                pointHoverRadius: 8,
                tension: 0.3,
                fill: true,
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { 
                y: { 
                    beginAtZero: true, 
                    max: 10,
                    grid: { color: '#f1f5f9' }
                },
                x: { grid: { display: false } }
            },
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (context) => `Nota: ${context.raw.toFixed(1)}`
                    }
                }
            }
        }
    });
}

export function renderResultsRadarChart(topicStats) {
    const ctx = document.getElementById('results-radar-chart')?.getContext('2d');
    if (!ctx) return;

    // Destruir instancia previa si existe para evitar conflictos
    if (window.resultsRadarChartInstance) {
        window.resultsRadarChartInstance.destroy();
    }

    const labels = Object.keys(topicStats).filter(k => topicStats[k].total > 0);
    const data = labels.map(m => topicStats[m].total > 0 ? (topicStats[m].correct / topicStats[m].total) * 100 : 0);

    window.resultsRadarChartInstance = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                label: '% Aciertos',
                data: data,
                fill: true,
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                borderColor: 'rgb(59, 130, 246)',
                pointBackgroundColor: 'rgb(59, 130, 246)',
                pointBorderColor: '#fff',
                pointHoverBackgroundColor: '#fff',
                pointHoverBorderColor: 'rgb(59, 130, 246)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                r: {
                    angleLines: { display: false },
                    suggestedMin: 0,
                    suggestedMax: 100,
                    pointLabels: { font: { size: 10, weight: 'bold' } }
                }
            },
            plugins: { legend: { display: false } }
        }
    });
}

// --- UTILIDAD PESTAÑAS ---
export function switchTab(tab) {
  ['summary','history','progress', 'failures'].forEach(t => {
    const tabEl = document.getElementById(`tab-${t}`);
    if (!tabEl) return;
    tabEl.classList.remove('active', 'border-blue-600', 'text-blue-600');
    tabEl.classList.add('border-transparent', 'text-slate-500');
    document.getElementById(`${t}-content`)?.classList.add('hidden');
  });

  document.getElementById(`tab-${tab}`)?.classList.add('active');
  document.getElementById(`${tab}-content`)?.classList.remove('hidden');
  
  // 🔄 Forzar ajuste de gráficos ocultos (Chart.js fix)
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
