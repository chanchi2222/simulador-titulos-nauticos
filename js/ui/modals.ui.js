/**
 * js/ui/modals.ui.js
 * Gestión centralizada de todas las ventanas modales de la aplicación.
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { updateAuthModalUI } from '../auth.js';
import { renderHistoryCharts, switchTab } from './charts.ui.js';
import { renderRanking } from './ranking.ui.js';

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


// --- SETTINGS ---
export function openSettings() { openModal('settings-modal'); }
export function closeSettings() { closeModal('settings-modal'); }

// --- PREMIUM ---
export function showPremiumModal() { openModal('premium-modal'); }
export function closePremiumModal() { closeModal('premium-modal'); }

// --- REPORTES ---
export function openReportModal() { openModal('report-modal'); }
export function closeReportModal() { closeModal('report-modal'); }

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
    if(title) title.textContent = tab.charAt(0).toUpperCase() + tab.slice(1);
    if(content) content.innerHTML = `<p class="p-4">Información legal sobre: <strong>${tab}</strong>.</p>`;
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
export function closeImageModal() { closeModal('image-modal'); }