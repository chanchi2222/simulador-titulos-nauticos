/**
 * js/ui/modals.ui.js
 * Gestión centralizada de todas las ventanas modales de la aplicación.
 */
import { state } from '../state.js';
import { updateAuthModalUI } from '../auth.js';

// --- AUTH ---
export function openAuthModal(mode = 'login') {
    state.ui.authMode = mode;
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.remove('hidden');
        // Usamos flex para centrar, asegurándonos de quitar hidden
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
    state.ui.authMode = state.ui.authMode === 'login' ? 'signup' : 'login';
    updateAuthModalUI();
}

// --- SETTINGS ---
export function openSettings() { document.getElementById('settings-modal')?.classList.remove('hidden'); }
export function closeSettings() { document.getElementById('settings-modal')?.classList.add('hidden'); }

// --- PREMIUM ---
export function showPremiumModal() { 
    const modal = document.getElementById('premium-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
export function closePremiumModal() { 
    const modal = document.getElementById('premium-modal');
    if(modal) modal.classList.add('hidden');
}

// --- REPORTES ---
export function openReportModal() { 
    const modal = document.getElementById('report-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
export function closeReportModal() { document.getElementById('report-modal')?.classList.add('hidden'); }

// --- HISTORIAL ---
export function openHistory() {
    const modal = document.getElementById('history-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        if (window.renderHistoryCharts) window.renderHistoryCharts();
    }
}
export function closeHistory() { document.getElementById('history-modal')?.classList.add('hidden'); }

// --- RANKING ---
export function openRanking() { 
    const modal = document.getElementById('ranking-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
export function closeRanking() { document.getElementById('ranking-modal')?.classList.add('hidden'); }

// --- GRADUADO ---
export function openGraduateModal() { 
    const modal = document.getElementById('graduate-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
export function closeGraduateModal() { document.getElementById('graduate-modal')?.classList.add('hidden'); }

// --- RESULTADOS ---
export function openResultsModal() { 
    const modal = document.getElementById('results-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
export function closeResults() { document.getElementById('results-modal')?.classList.add('hidden'); }

// --- CHULETA / REPASO ---
export function showCheatsheet() {
    const modal = document.getElementById('cheatsheet-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}

// --- LEGAL ---
export function openLegalModal(tab) {
    const modal = document.getElementById('legal-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        const title = document.getElementById('legal-title');
        const content = document.getElementById('legal-content');
        if(title) title.textContent = tab.charAt(0).toUpperCase() + tab.slice(1);
        if(content) content.innerHTML = `<p class="p-4">Información legal sobre: <strong>${tab}</strong>.</p>`;
    }
}

// --- GOOGLE PAY (NUEVO) ---
export function openGooglePay() {
    const sheet = document.getElementById('gplay-sheet-backdrop');
    if(sheet) {
        sheet.classList.remove('hidden');
        // Forzar reflow para animación si es necesaria
        setTimeout(() => sheet.classList.add('visible'), 10);
    }
}
export function closeGooglePay() {
    const sheet = document.getElementById('gplay-sheet-backdrop');
    if(sheet) {
        sheet.classList.remove('visible');
        setTimeout(() => sheet.classList.add('hidden'), 300); // Esperar animación
    }
}

// --- WELCOME MODAL (NUEVO) ---
export function openWelcomeModal() {
    const modal = document.getElementById('welcome-modal');
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}
export function closeWelcomeModal() {
    document.getElementById('welcome-modal')?.classList.add('hidden');
}

// --- UTILIDADES ---
export function closeImageModal() { document.getElementById('image-modal')?.classList.add('hidden'); }

