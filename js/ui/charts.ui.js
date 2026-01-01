/**
 * js/ui/charts.ui.js
 * Módulo encargado de renderizar gráficas y listas de historial.
 * Usa Chart.js para la visualización de datos.
 */
import { state } from '../state.js';

// Variables para guardar las instancias de los gráficos y poder destruirlas antes de redibujar
let failureChartInstance = null;
let progressChartInstance = null;

/**
 * Función principal llamada al abrir el modal de historial.
 * Orquesta el renderizado de todas las secciones.
 */
export function renderHistoryCharts() {
    console.log("📊 Renderizando estadísticas...");
    
    renderMastery();
    renderHistoryList();
    renderFailureChart();
    renderProgressChart();
}

/**
 * Renderiza la barra de "Dominio" (Mastery) en la pestaña de Resumen.
 */
function renderMastery() {
    const container = document.getElementById('mastery-status');
    if (!container) return; // Protección contra errores si el elemento no existe

    // Datos simulados o reales del estado
    const totalQuestionsDB = 1000; // Total estimado
    const uniqueCorrect = state.history?.uniqueCorrectCount || 0; 
    const percentage = Math.round((uniqueCorrect / totalQuestionsDB) * 100) || 0;

    container.innerHTML = `
        <div class="flex justify-between text-xs text-slate-500 mb-1">
            <span>Nivel de Capitán</span>
            <span>${percentage}% Dominado</span>
        </div>
        <div class="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
            <div class="bg-blue-600 h-2.5 rounded-full transition-all duration-1000" style="width: ${percentage}%"></div>
        </div>
        <p class="text-[10px] text-slate-400 mt-1 text-right">Has dominado ${uniqueCorrect} preguntas únicas.</p>
    `;
}

/**
 * Renderiza la lista de exámenes realizados en la pestaña Historial.
 */
function renderHistoryList() {
    const listContainer = document.getElementById('exam-history-list');
    const emptyMsg = document.getElementById('no-history-msg');
    
    if (!listContainer) return;

    const history = state.history?.examHistoryCache || [];

    if (history.length === 0) {
        listContainer.innerHTML = '';
        if (emptyMsg) emptyMsg.classList.remove('hidden');
        return;
    }

    if (emptyMsg) emptyMsg.classList.add('hidden');

    listContainer.innerHTML = history.slice().reverse().map(exam => {
        const isPass = exam.score >= 32; // Criterio aproximado
        return `
            <div class="flex justify-between items-center p-3 bg-white border border-slate-100 rounded-lg shadow-sm hover:shadow-md transition-shadow">
                <div>
                    <h4 class="font-bold text-slate-700 text-sm">${exam.title || 'Examen Oficial'}</h4>
                    <p class="text-xs text-slate-400">${new Date(exam.date).toLocaleDateString()} - ${exam.region || 'General'}</p>
                </div>
                <div class="text-right">
                    <div class="text-lg font-bold ${isPass ? 'text-emerald-500' : 'text-red-500'}">
                        ${exam.score}/45
                    </div>
                    <div class="text-[10px] uppercase font-bold text-slate-400">
                        ${isPass ? 'APTO' : 'NO APTO'}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

/**
 * Dibuja el gráfico de fallos por tema usando Chart.js
 */
function renderFailureChart() {
    const ctx = document.getElementById('failure-chart-canvas');
    if (!ctx) return;

    // Destruir instancia anterior si existe
    if (failureChartInstance) {
        failureChartInstance.destroy();
    }

    // Datos de ejemplo si no hay datos reales
    const weaknessData = state.history?.weaknessAnalysis || {
        "RIPA": 5, "Balizamiento": 3, "Maniobra": 8, "Carta": 2
    };

    const labels = Object.keys(weaknessData);
    const data = Object.values(weaknessData);

    if (labels.length === 0) {
        // Mostrar gráfico vacío o mensaje
        return;
    }

    failureChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Fallos acumulados',
                data: data,
                backgroundColor: 'rgba(239, 68, 68, 0.6)', // Tailwind Red-500
                borderColor: 'rgba(239, 68, 68, 1)',
                borderWidth: 1,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true, grid: { display: false } },
                x: { grid: { display: false } }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

/**
 * Dibuja el gráfico de evolución temporal usando Chart.js
 */
function renderProgressChart() {
    const ctx = document.getElementById('progress-chart-canvas');
    if (!ctx) return;

    if (progressChartInstance) {
        progressChartInstance.destroy();
    }

    const history = state.history?.examHistoryCache || [];
    // Tomamos los últimos 10 exámenes
    const recentHistory = history.slice(-10);

    const labels = recentHistory.map((_, i) => `Test ${i + 1}`);
    const scores = recentHistory.map(h => h.score);

    progressChartInstance = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Aciertos',
                data: scores,
                borderColor: 'rgba(59, 130, 246, 1)', // Tailwind Blue-500
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                fill: true,
                tension: 0.4,
                pointBackgroundColor: '#fff',
                pointBorderWidth: 2,
                pointRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { 
                    beginAtZero: true, 
                    max: 45,
                    title: { display: true, text: 'Puntuación' }
                }
            },
            plugins: {
                legend: { display: false }
            }
        }
    });
}

// Funciones para cambiar de pestaña en el modal
window.switchTab = function(tabName) {
    // Ocultar todos los contenidos
    ['summary', 'history', 'progress'].forEach(t => {
        document.getElementById(`${t}-content`)?.classList.add('hidden');
        document.getElementById(`tab-${t}`)?.classList.remove('active', 'border-blue-600', 'text-blue-600');
        document.getElementById(`tab-${t}`)?.classList.add('text-slate-500', 'border-transparent');
    });

    // Mostrar el seleccionado
    document.getElementById(`${tabName}-content`)?.classList.remove('hidden');
    
    // Activar botón
    const activeBtn = document.getElementById(`tab-${tabName}`);
    if (activeBtn) {
        activeBtn.classList.remove('text-slate-500', 'border-transparent');
        activeBtn.classList.add('active', 'border-blue-600', 'text-blue-600', 'border-b-2');
    }
};