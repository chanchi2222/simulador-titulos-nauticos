/**
 * js/ui/modals.ui.js
 * Gestión centralizada de todas las ventanas modales de la aplicación.
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { updateAuthModalUI } from '../auth.js';
import { renderHistoryCharts, switchTab } from './charts.ui.js';
import { renderRanking } from './ranking.ui.js';
import { ReportService } from '../services/report.service.js';
import { showToast } from './toast.ui.js';

// --- AUTH ---
export function openAuthModal(mode = 'login') {
    mutations.setAuthMode(mode);
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex'; 
        updateAuthModalUI();
    }
}


export function closeAuthModal() {
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}

export function toggleAuthMode() {
    const newMode = state.ui.authMode === 'login' ? 'signup' : 'login';
    mutations.setAuthMode(newMode);
    updateAuthModalUI();
}

// --- GENERIC MODAL HANDLERS ---
function openModal(id) {
    const modal = document.getElementById(id);
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if(modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}

// Cerrar modales con Escape
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const modals = document.querySelectorAll('[role="dialog"]:not(.hidden)');
    if (modals.length > 0) {
        const topModal = modals[modals.length - 1];
        topModal.classList.add('hidden');
        topModal.style.display = 'none';
    }
});


// --- SETTINGS ---
export function openSettings() { openModal('settings-modal'); }
export function closeSettings() { closeModal('settings-modal'); }

// --- PREMIUM ---
export function showPremiumModal() { openModal('premium-modal'); }
export function closePremiumModal() { closeModal('premium-modal'); }

// --- REPORTES ---
let currentReportingQuestion = null;

export function openReportModal(index) { 
    if (index === undefined || index === null) return;
    
    // Buscamos la pregunta en el estado actual
    const question = state.exam.data?.questions?.[index];
    if (!question) return;

    currentReportingQuestion = question;
    
    const previewEl = document.getElementById('report-question-preview');
    if (previewEl) previewEl.textContent = (question.question_text || question.question || '').substring(0, 60) + '...';
    
    openModal('report-modal'); 
}

export function closeReportModal() { closeModal('report-modal'); }

export async function sendReport() {
    const type = document.getElementById('report-type')?.value;
    const comment = document.getElementById('report-comment')?.value;

    if (!comment) return showToast("Por favor, describe el error", "warning");

    const { error } = await ReportService.sendReport({
        question_id: currentReportingQuestion?.id,
        question_text: currentReportingQuestion?.question_text || currentReportingQuestion?.question,
        issue_type: type,
        comment: comment
    });

    if (error) {
        showToast("Error enviando reporte: " + error.message, "error");
    } else {
        showToast("✅ Reporte enviado. ¡Gracias!", "success");
        closeReportModal();
        document.getElementById('report-comment').value = ''; // Limpiar
    }
}

// --- HISTORIAL ---
export function openHistory() {
  console.log('📊 openHistory ejecutado');

  const modal = document.getElementById('history-modal');
  if (!modal) return;

  modal.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
  modal.classList.add('opacity-100');

  // 🔑 Forzar pestaña visible
  switchTab('summary');

  // 🔑 Renderizar datos
  renderHistoryCharts();
}




export function closeHistory() {
  const modal = document.getElementById('history-modal');
  if (!modal) return;

  // 🔒 Ocultar correctamente
  modal.classList.add(
    'opacity-0',
    'pointer-events-none'
  );

  // Esperar a la animación antes de ocultar
  setTimeout(() => {
    modal.classList.add('hidden');
    modal.classList.remove('opacity-100');
  }, 200);
}


// --- RANKING ---
export function openRanking() { 
    openModal('ranking-modal'); 
    renderRanking('global'); // Cargar por defecto global
}
export function closeRanking() { closeModal('ranking-modal'); }

// --- GRADUADO ---
export function openGraduateModal() { openModal('graduate-modal'); }
export function closeGraduateModal() { closeModal('graduate-modal'); }

// --- RESULTADOS ---
export function openResultsModal() { openModal('results-modal'); }
export function closeResults() { closeModal('results-modal'); }

// --- CHULETA / REPASO ---
export function showCheatsheet() { openModal('cheatsheet-modal'); }
export function closeCheatsheet() { closeModal('cheatsheet-modal'); }

// --- LEGAL ---
export function openLegalModal(tab) {
    openModal('legal-modal');
    const title = document.getElementById('legal-title');
    const content = document.getElementById('legal-content');
    
    if (tab === 'privacidad') {
        if(title) title.textContent = "Política de Privacidad";
        if(content) content.innerHTML = `<p class="text-sm text-slate-600"><strong>1. Responsable:</strong> Simulador PER Pro.<br><strong>2. Datos:</strong> Recopilamos tu email y progreso para sincronizar tus dispositivos.<br><strong>3. Derechos:</strong> Puedes solicitar el borrado de tus datos en cualquier momento.</p>`;
    } else if (tab === 'terminos') {
        if(title) title.textContent = "Términos de Uso";
        if(content) content.innerHTML = `<p class="text-sm text-slate-600">Esta aplicación es una herramienta educativa de apoyo. No garantizamos el aprobado oficial ni sustituimos a una escuela náutica certificada.</p>`;
    } else {
        if(title) title.textContent = "Soporte";
        if(content) content.innerHTML = `<p class="text-sm text-slate-600">Para cualquier duda o incidencia, contáctanos en:<br><strong class="text-blue-600">soporte@simuladorper.pro</strong></p>`;
    }
}
export function closeLegalModal() { closeModal('legal-modal'); }

// --- GOOGLE PAY ---
export function openGooglePay() {
    const sheet = document.getElementById('gplay-sheet-backdrop');
    if(sheet) {
        sheet.classList.remove('hidden');
        setTimeout(() => sheet.classList.add('visible'), 10);
    }
}
export function closeGooglePay() {
    const sheet = document.getElementById('gplay-sheet-backdrop');
    if(sheet) {
        sheet.classList.remove('visible');
        setTimeout(() => sheet.classList.add('hidden'), 300);
    }
}

// --- WELCOME MODAL ---
export function openWelcomeModal() { openModal('welcome-modal'); }
export function closeWelcomeModal() { closeModal('welcome-modal'); }

// --- UTILIDADES ---
export function closeImageModal() {
  const modal = document.getElementById('image-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
}

// --- PREDICCIÓN DE APROBADO ---
export function openPredictionModal(data) {
    const modal = document.getElementById('prediction-modal');
    if (!modal) return;

    const probEl = document.getElementById('prediction-value');
    const circleEl = document.getElementById('prediction-circle');
    const msgEl = document.getElementById('prediction-message');
    const subEl = document.getElementById('prediction-details');

    if (probEl) probEl.textContent = `${data.probability}%`;
    
    // Color del círculo según probabilidad
    let colorClass = 'text-red-500';
    let message = "Probabilidad Baja";
    if (data.probability >= 80) { colorClass = 'text-green-500'; message = "¡Lo tienes hecho!"; }
    else if (data.probability >= 60) { colorClass = 'text-blue-500'; message = "Vas por buen camino"; }
    else if (data.probability >= 40) { colorClass = 'text-yellow-500'; message = "Zona de riesgo"; }

    if (circleEl) {
        circleEl.className = `text-6xl font-black mb-2 ${colorClass}`;
    }

    if (msgEl) msgEl.textContent = message;
    if (subEl) subEl.textContent = `Basado en tus últimos ${data.examCount} exámenes (Media: ${data.avg}%)`;

    openModal('prediction-modal');
}

export function closePredictionModal() {
    closeModal('prediction-modal');
}