/**
 * js/ui/charts.ui.js
 * Encargado de renderizar gráficas y barras de progreso en el Historial.
 */
import { state } from '../state.js';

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

  // 🔥 RESET DURO (CLAVE)
  if (summary) summary.innerHTML = '';
  if (history) history.innerHTML = '';
  if (progress) progress.innerHTML = '';

  // ✅ USAMOS LOS NOMBRES CORRECTOS DEL ESTADO
  const historyData = state.history.examHistoryCache || [];
  const failuresData = state.history.allHistoricalFailures || [];

  const totalExams = historyData.length;
  const totalFailures = failuresData.length;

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
        <div class="text-3xl font-black text-red-600">${totalFailures}</div>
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

  // 4️⃣ LLAMAR A LOS RENDERIZADORES (Ahora sí existen los elementos)
  renderExamList();
  renderMasteryBars();
  renderFailureChart();
  renderRadarChart();
  renderProgressChart();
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
                    <span class="text-sm font-bold text-slate-800">${title}</span>
                    <span class="text-xs text-slate-500">${date}</span>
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
        if (f.module && uniqueFailuresByModule[f.module]) {
            uniqueFailuresByModule[f.module].add(f.q); // Usamos el texto de la pregunta como ID único
        }
    });

    let html = '';
    
    // Renderizar cada barra
    allModuleNames.forEach(module => {
        const totalFailed = uniqueFailuresByModule[module].size;
        const totalQ = totalQuestionsByModule[module];
        
        // Calculamos "Dominio" como lo inverso a los fallos
        const totalCorrectUnique = Math.max(0, totalQ - totalFailed);
        const masteryPercent = Math.round((totalCorrectUnique / totalQ) * 100);
        
        let barColor = 'bg-slate-300';
        let statusText = 'Pendiente';
        
        if (masteryPercent > 90) {
            barColor = 'bg-green-500'; // Verde brillante
            statusText = 'Maestría (100%) ✅';
        } else if (masteryPercent >= 70) {
            barColor = 'bg-blue-500'; // Azul standard
            statusText = 'Aceptable';
        } else if (masteryPercent > 40) {
            barColor = 'bg-yellow-500'; // Amarillo aviso
            statusText = 'Mejorable';
        } else {
            barColor = 'bg-red-500'; // Rojo peligro
            statusText = 'Débil 🚩';
        }

        const icon = ICONS[module] || '⚓'; 

        html += `
            <div class="space-y-1 mb-3">
                <div class="flex justify-between items-center text-xs font-bold text-slate-600">
                    <span>${icon} ${module}</span>
                    <span class="${masteryPercent > 80 ? 'text-green-600' : 'text-slate-500'}">${masteryPercent}%</span>
                </div>
                <div class="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                    <div class="h-full ${barColor} transition-all duration-1000 ease-out" style="width: ${masteryPercent}%;"></div>
                </div>
                <p class="text-[10px] text-slate-400 text-right">Fallos únicos: ${totalFailed}</p>
            </div>
        `;
    });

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
        counts[f.module] = (counts[f.module] || 0) + 1;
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
    
    progressChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: history.map((_, i) => `Examen ${i + 1}`),
            datasets: [{
                label: 'Nota',
                data: history.map(h => {
                    const score = h.score !== undefined ? h.score : h.general_correct;
                    const total = h.total_questions !== undefined ? h.total_questions : h.general_total;
                    return total > 0 ? (score / total) * 10 : 0;
                }),
                borderColor: 'rgb(99, 102, 241)',
                tension: 0.4,
                fill: true,
                backgroundColor: 'rgba(99, 102, 241, 0.1)'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, max: 10 } }
        }
    });
}

// --- UTILIDAD PESTAÑAS ---
export function switchTab(tab) {
  ['summary','history','progress'].forEach(t => {
    document.getElementById(`tab-${t}`)?.classList.remove('active');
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
