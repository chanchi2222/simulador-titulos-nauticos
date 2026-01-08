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
    renderExamList();
    renderFailureChart();
    renderProgressChart();
    renderRadarChart();
    
    // LA JOYA DE LA CORONA: Las barras de dominio antiguas
    renderMasteryBars(); 
}

// --- 1. LISTADO DE EXÁMENES ---
function renderExamList() {
    const listEl = document.getElementById('exam-history-list');
    const noMsg = document.getElementById('no-history-msg');
    
    if (!listEl) return;
    listEl.innerHTML = '';

    const history = state.history.examHistory || [];

    if (history.length === 0) {
        if(noMsg) noMsg.classList.remove('hidden');
        return;
    }
    
    if(noMsg) noMsg.classList.add('hidden');

    history.forEach(e => {
        const isApto = e.is_apto;
        const status = isApto ? 'Apto' : 'No Apto';
        const statusClass = isApto ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700';
        const percent = e.general_total > 0 ? Math.round((e.general_correct / e.general_total) * 100) : 0;
        const date = new Date(e.created_at).toLocaleDateString();

        listEl.innerHTML += `
            <div class="flex justify-between items-center p-3 bg-white border border-slate-200 rounded-lg shadow-sm hover:shadow-md transition">
                <div class="flex flex-col items-start">
                    <span class="text-sm font-bold text-slate-800">${e.exam_title}</span>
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

    const failures = state.history.failureAnalysis || [];
    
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
    (state.history.failureAnalysis || []).forEach(f => {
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

    const history = (state.history.examHistory || []).slice(0, 10).reverse();
    
    progressChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: history.map((_, i) => `Examen ${i + 1}`),
            datasets: [{
                label: 'Nota',
                data: history.map(h => (h.general_correct / h.general_total) * 10),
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
export function switchTab(tabId) {
    // 1. Quitar clase active de todos los botones
    document.querySelectorAll('.history-tab').forEach(btn => {
        btn.classList.remove('active', 'border-blue-600', 'text-blue-600');
        btn.classList.add('border-transparent', 'text-slate-500');
    });

    // 2. Ocultar todos los contenidos
    ['summary', 'history', 'progress'].forEach(section => {
        const el = document.getElementById(`${section}-content`);
        if (el) el.classList.add('hidden');
    });

    // 3. Activar el botón pulsado
    const activeBtn = document.querySelector(`[data-tab="${tabId}"]`);
    if (activeBtn) {
        activeBtn.classList.add('active', 'border-blue-600', 'text-blue-600');
        activeBtn.classList.remove('border-transparent', 'text-slate-500');
    }

    // 4. Mostrar el contenido deseado
    const activeContent = document.getElementById(`${tabId}-content`);
    if (activeContent) activeContent.classList.remove('hidden');
}
