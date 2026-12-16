/**
 * js/ui/home.ui.js
 * Orquestación del home: auth UI, banners y pantalla inicial.
 */

import { state } from '../state.js';
import { AccessService } from '../services/access.service.js';
import { renderLicenseSelector } from './licenseSelector.ui.js';
import {
  bindHomeFiltersOnce,
  applyCombinedFilters,
  refreshHomeForActiveLicense,
  populateRegionSelect,
  populateYearSelect,
} from './home.grid.ui.js';
import {
  updateDiagnosticUI,
  updateGraduateCount,
  updateDailyGoalBanner,
} from './home.diagnostic.ui.js';

// Re-exportar para compatibilidad con importadores externos
export { loadMoreExams, populateYearSelect, populateRegionSelect, applyCombinedFilters } from './home.grid.ui.js';
export { handleApprovalPrediction, updateDailyGoalBanner, registerAsGraduate } from './home.diagnostic.ui.js';

// =======================================================
// UI LOGIN / LOGOUT (HEADER)
// =======================================================
export function updateHomeAuthUI() {
  const loggedUI = document.getElementById('logged-ui');
  const authBtn = document.getElementById('auth-modal-btn');
  const emailEl = document.getElementById('user-display-email');
  const subStatus = document.getElementById('subscription-status');
  const goPremiumBtn = document.getElementById('go-premium-btn');
  const welcomeBanner = document.getElementById('welcome-banner');

  if (!loggedUI || !authBtn) return;

  if (state.user?.data) {
    loggedUI.classList.remove('hidden');
    loggedUI.classList.add('flex');
    authBtn.classList.add('hidden');
    // Ocultar banner de bienvenida si ya está logueado
    if (welcomeBanner) welcomeBanner.classList.add('hidden');

    if (emailEl) {
      emailEl.textContent =
        state.user.data.nick ||
        state.user.data.email?.split('@')[0] ||
        'Usuario';
    }

    const subText = document.getElementById('subscription-text');
    const adminLink = document.getElementById('admin-link');

    if (state.user.isAdmin) {
      if (subStatus) subStatus.classList.remove('hidden');
      if (subText) subText.textContent = '🛡️ Administrador · Acceso total';
      if (goPremiumBtn) goPremiumBtn.classList.add('hidden');
      if (adminLink) adminLink.classList.remove('hidden');
    } else if (state.user.isPremium) {
      if (subStatus) subStatus.classList.remove('hidden');
      if (subText) subText.textContent = 'PRO Activo';
      if (goPremiumBtn) goPremiumBtn.classList.add('hidden');
      if (adminLink) adminLink.classList.add('hidden');
    } else {
      if (subStatus) subStatus.classList.add('hidden');
      if (goPremiumBtn) goPremiumBtn.classList.remove('hidden');
      if (adminLink) adminLink.classList.add('hidden');
    }
  } else {
    loggedUI.classList.add('hidden');
    authBtn.classList.remove('hidden');
    if (subStatus) subStatus.classList.add('hidden');
    if (goPremiumBtn) goPremiumBtn.classList.remove('hidden');
    document.getElementById('admin-link')?.classList.add('hidden');
  }

  AccessService.updateDailyLimitUI();
}

// =======================================================
// BANNER DE PRUEBA (TRIAL)
// =======================================================
export function updateTrialBannerUI() {
  const banner = document.getElementById('trial-banner');
  const countdownEl = document.getElementById('trial-countdown');

  if (!banner || !countdownEl) return;

  if (state.user.isTrialActive) {
    banner.classList.remove('hidden');
    const displayTime =
      state.user.trialHoursLeft > 24
        ? `${Math.ceil(state.user.trialHoursLeft / 24)} días`
        : `${state.user.trialHoursLeft}h`;
    countdownEl.textContent = displayTime;
  } else {
    banner.classList.add('hidden');
  }
}

// =======================================================
// BANNER RESTAURAR SESIÓN
// =======================================================
export function updateRestoreBanner() {
  const banner = document.getElementById('restore-banner');
  if (!banner) return;

  const saved = localStorage.getItem('per_exam_session');
  if (saved) {
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

// =======================================================
// CONTADOR VIP
// =======================================================
export function updateVipCounter() {
  const count = state.history.vipReview?.starredIds?.length || 0;
  const el = document.getElementById('saved-count-btn');
  if (el) el.textContent = count;
}

// =======================================================
// UI RACHA (STREAK)
// =======================================================
export function updateStreakUI() {
  const el = document.getElementById('streak-status');
  const countEl = document.getElementById('streak-count-display');

  if (!el || !countEl) return;
  const count = state.user.streak?.count || 0;

  if (count > 0) {
    el.classList.remove('hidden');
    countEl.textContent = count;

    // Comprobar si el usuario ha practicado hoy
    const history = state.history.examHistoryCache || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const practicedToday = history.some(h => {
      const d = new Date(h.created_at);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === today.getTime();
    });

    if (!practicedToday && count >= 3) {
      el.title = `¡${count} días seguidos! Practica hoy para no perder tu racha`;
      el.classList.add('animate-pulse');
    } else {
      el.title = `${count} días consecutivos practicando`;
      el.classList.remove('animate-pulse');
    }
  } else {
    el.classList.add('hidden');
  }
}

// =======================================================
// INICIALIZAR HOME
// =======================================================
export function initHomeScreen() {
  renderLicenseSelector();
  refreshHomeForActiveLicense();
  bindHomeFiltersOnce();
  updateVipCounter();
  updateDiagnosticUI();
  updateGraduateCount();
  updateStreakUI();
  updateDailyGoalBanner();

  const history = state.history.examHistoryCache || [];
  if (history.length === 0) {
    document.getElementById('onboarding-steps')?.classList.remove('hidden');
  } else {
    document.getElementById('onboarding-steps')?.classList.add('hidden');
  }

  const topicSelect = document.getElementById('topic-practice-select');
  const topicBtn = document.getElementById('topic-btn');

  if (topicSelect && topicBtn) {
    topicBtn.disabled = topicSelect.value === '';
    topicSelect.onchange = (e) => {
      topicBtn.disabled = e.target.value === '';
    };
  }
}
