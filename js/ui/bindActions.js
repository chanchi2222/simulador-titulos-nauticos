/**
 * js/ui/bindActions.js
 * Registro centralizado de acciones data-action
 * (click + submit)
 */

import { handleAuth, handleLogout, signInWithGoogle } from '../auth.js';
import { showToast } from './toast.ui.js';
import { state } from '../state.js';
import { getSupabase } from '../services/supabaseClient.js';


import {
  openResetPassword,
  closeResetPassword,
  sendPasswordReset,
} from '../auth/passwordReset.js';

import {
  openSettings,
  closeSettings,
  updateProfile,
  clearHistory,
  resetWelcomeModal
} from './settings.ui.js';

import { switchTab, renderHistoryCharts } from './charts.ui.js';
import { openGraduateModal, closeGraduateModal } from './modals.ui.js';
import { startFailurePracticeExam } from '../exam.js';
import { showHomeScreen, exitExam } from './navigation.ui.js';
import { handleLicenseChange } from './licenseSelector.ui.js';

import { resetPassword } from '../auth.js';
import { loadMoreExams, handleApprovalPrediction, registerAsGraduate } from './home.ui.js';
import { resetHomeFilters, refreshHomeForActiveLicense } from './home.grid.ui.js';
import { switchRankingTab } from './ranking.ui.js';
import { goProFromLock, closeLockedModal } from './proModal.ui.js';
import { markFailureAsLearned } from '../services/userHistory.service.js';

// UI / modales
import {
  openAuthModal,
  closeAuthModal,
  toggleAuthMode,
  openHistory,
  closeHistory,
  openResultsModal,
  closeResults,
  showPremiumModal,
  closePremiumModal,
  openRanking,
  closeRanking,
  openReportModal,
  closeReportModal,
  sendReport,
  openLegalModal,
  closeLegalModal,
  showCheatsheet,
  closeCheatsheet,
  openWelcomeModal,
  closeWelcomeModal,
  closeImageModal,
  closePredictionModal
} from './modals.ui.js';

// Temario
import {
  openSyllabus,
  closeSyllabus,
  openSyllabusPdf,
} from './syllabus.ui.js';

// Tablas náuticas de referencia
import {
  openReferenceTables,
  closeReferenceTables,
  openReferenceTable,
  backToTablesList,
} from './referenceTables.ui.js';

// Home
import { initHomeScreen } from './home.ui.js';
import { openExamDatePicker } from './countdown.ui.js';
import { openSearchModal } from './search.ui.js';

// Exámenes
import {
  startRandomTest,
  startExam,
  startNationalMixExam,
  startTopicPracticeExam,
  startSavedQuestionsExam,
  startSurvivalMode,
  retryCurrentExamFailures,
  clearVipReview,
  correctExam,
  toggleStudyMode,
  toggleNav,
  toggleTimer,
  restoreExamSession,
  discardExamSession,
  openOfficialPdf,
  scrollToNextQuestion,
  jumpToQuestion,
  startSmartRepetition,
  startLastWeekMode,
  startOfficialSimulacro,
  startDifficultyExam,
  startFlashcardsMode,
  startFlashcardsRIPAMode,
  shareResults,
} from '../exam.js';
import { filterResultsFailures } from "../exam.js";

// Estado
import { mutations } from '../state/mutations.js';
import { logger } from '../utils/logger.js';

/**
 * Acción: salir de examen y volver al menú
 */
function shareApp() {
  if (navigator.share) {
    navigator.share({
      title: 'Náutica Recreo España',
      text: '¡Estoy practicando para el PER! ⚓',
      url: window.location.href
    }).catch(() => {});
  } else {
    navigator.clipboard.writeText(window.location.href);
    showToast("Enlace copiado al portapapeles", "success");
  }
}

function rateApp() {
  showToast("¡Gracias por tu valoración! ⭐⭐⭐⭐⭐", "success");
}

function hideLoading() {
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.classList.add('hidden');
  showHomeScreen();
}

function resetFilters() {
  resetHomeFilters();
  refreshHomeForActiveLicense();
}

function clearSearch() {
  resetFilters();
}

function retryLoad() {
  initHomeScreen();
}

function notifyMe() {
  showToast('Te avisaremos cuando esté disponible.', 'info');
}

function startExamFromAction(target) {
  const examKey = target?.dataset?.examKey;
  if (examKey) startExam(examKey);
}

function selectPlan(target) {
  const plan = target?.dataset?.plan;
  if (!plan) return;

  mutations.setSelectedPlan(plan);

  // Reset todas las tarjetas
  document.querySelectorAll('.plan-card').forEach(card => {
    card.classList.remove(
      'border-blue-500', 'border-yellow-400', 'border-purple-500', 'border-emerald-500',
      'bg-blue-50', 'bg-yellow-50', 'bg-purple-50', 'bg-emerald-50',
      'shadow-lg', 'shadow-md', 'ring-2', 'ring-blue-500', 'ring-yellow-400',
      'ring-purple-500', 'ring-emerald-500'
    );
    card.classList.add('border-slate-200');
  });

  // Estilos por plan
  const PLAN_STYLES = {
    monthly:   { border: 'border-blue-500',    bg: 'bg-blue-50',    ring: 'ring-blue-500',    label: 'Mensual — 7,99€/mes' },
    quarterly: { border: 'border-purple-500',  bg: 'bg-purple-50',  ring: 'ring-purple-500',  label: 'Trimestral — 15,00€' },
    yearly:    { border: 'border-emerald-500', bg: 'bg-emerald-50', ring: 'ring-emerald-500', label: 'Anual — 50,00€' },
    lifetime:  { border: 'border-yellow-400',  bg: 'bg-yellow-50',  ring: 'ring-yellow-400',  label: 'Vitalicio — 75,00€' },
  };

  const style = PLAN_STYLES[plan];
  if (!style) return;

  target.classList.remove('border-slate-200');
  target.classList.add(style.border, style.bg, 'shadow-lg', 'ring-2', style.ring);

  const payBtn = document.getElementById('pay-btn');
  if (payBtn) {
    payBtn.disabled = false;
    payBtn.textContent = `Continuar con ${style.label}`;
    payBtn.className = payBtn.className
      .replace(/bg-\S+/, '')
      .replace(/hover:bg-\S+/, '')
      .trim();
    payBtn.classList.add(
      plan === 'lifetime' ? 'bg-yellow-500' : 'bg-slate-900',
      plan === 'lifetime' ? 'hover:bg-yellow-600' : 'hover:bg-slate-800'
    );
  }
}

async function processPayment() {
  if (!state.ui.selectedPlan) {
    showToast('Selecciona un plan antes de continuar', 'warning');
    return;
  }

  // FIX: abrir modal de login en lugar de un toast si no hay sesión
  if (!state.user.data) {
    showToast('Inicia sesión primero para continuar con el pago', 'warning');
    setTimeout(() => openAuthModal('login'), 400);
    return;
  }

  // FIX: evitar doble pago si el usuario ya es PRO
  if (state.user.isPremium) {
    showToast('¡Ya tienes una suscripción PRO activa! No es necesario volver a suscribirte.', 'info', 5000);
    return;
  }

  const payBtn = document.getElementById('pay-btn');
  const originalText = payBtn?.textContent ?? 'Continuar';
  if (payBtn) { payBtn.disabled = true; payBtn.textContent = '⏳ Conectando con Stripe...'; }

  try {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase no disponible');

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://lizdcgchdwoejgvsywnn.supabase.co';
    const anonKey    = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'literal:SUPABASE_PUBLISHABLE_KEY_REMOVED_FROM_HISTORY';

    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || anonKey;

    const response = await fetch(`${supabaseUrl}/functions/v1/stripe-checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // The Edge Function derives the user identity from this token server-side.
        // We do NOT send userId in the body (security: prevents impersonation).
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        plan: state.ui.selectedPlan,
        // userId and userEmail removed — server derives them from the JWT.
      })
    });

    const responseData = await response.json().catch(() => ({}));

    // FIX: manejar 409 (usuario ya PRO) con mensaje amigable
    if (response.status === 409) {
      showToast(responseData.error || '¡Ya tienes una suscripción activa!', 'info', 6000);
      if (payBtn) { payBtn.disabled = false; payBtn.textContent = originalText; }
      return;
    }

    if (!response.ok) {
      throw new Error(responseData.error || `HTTP Error ${response.status}: Revisa los logs en Supabase`);
    }

    if (!responseData?.url) {
      throw new Error('No se recibió la URL de Stripe desde el servidor');
    }

    // Redirigir al Checkout de Stripe
    window.location.href = responseData.url;

  } catch (err) {
    logger.error('Error en processPayment:', err);
    const errorMsg = err?.message || 'Fallo desconocido';
    showToast(`Error iniciando pago: ${errorMsg}`, 'error', 6000);
    if (payBtn) { payBtn.disabled = false; payBtn.textContent = originalText; }
  }
}

/**
 * Enlaza todas las acciones globales basadas en data-action
 */
export function bindGlobalActions() {

  /* -------------------------------------------------
   * CLICK ACTIONS
   * ------------------------------------------------- */
  document.body.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]:not(form)');
    if (!target) return;

    const action = target.dataset.action;

    const actions = {
      // AUTH
      handleLogout,
      signInWithGoogle,
      'hide-loading': hideLoading,
      openAuthModal: () => openAuthModal(target.dataset.mode),
      closeAuthModal,
      toggleAuthMode,
      openResetPassword,
    closeResetPassword,
      sendPasswordReset,

      // LICENCIAS
      selectLicense: (target) => handleLicenseChange(target.dataset.license),

      // HISTORIAL / MODALES
      openHistory,
      closeHistory,
      openResultsModal,
      closeResults,
      showPremiumModal,
      closePremiumModal,
      selectPlan,
      processPayment,
      switchTab: (target) => switchTab(target.dataset.tab),
  openGraduateModal,
  goProFromLock,
  closeLockedModal,
  closeGraduateModal,
      openRanking,
      closeRanking,
      switchRankingTab: (target) => switchRankingTab(target),
      
      // REPORTES Y LEGAL
      openReportModal: (target) => openReportModal(target.dataset.index),
      closeReportModal,
      sendReport,
      openLegalModal: (target) => openLegalModal(target.dataset.tab),
      closeLegalModal,
      showCheatsheet,
      closeCheatsheet,
      // TEMARIO
      openSyllabus,
      closeSyllabus,
      openSyllabusPdf: (target) => openSyllabusPdf(target),
      // TABLAS NÁUTICAS
      openReferenceTables,
      closeReferenceTables,
      openReferenceTable: (target) => openReferenceTable(target),
      backToTablesList,
      openWelcomeModal,
      closeWelcomeModal,
      closeWelcome: showHomeScreen,
      closeImageModal,

      // EXÁMENES
      startRandomTest,
      startExam: startExamFromAction,
      startNationalMixExam,
      startTopicPracticeExam,
      startSavedQuestionsExam,
      clearVipReview,
      retryCurrentExamFailures,
      startSurvivalMode,
      startSurvival: startSurvivalMode,
      startSmartRepetition,
      startLastWeekMode,
      startOfficialSimulacro,
      startDifficultyExam: (target) => startDifficultyExam(target),
      startFlashcardsMode,
      startFlashcardsRIPAMode,
      openExamDatePicker,
      openSearchModal,
      shareResults,
      exitExam,
       startFailurePracticeExam,
       loadMoreExams,
       handleApprovalPrediction,
       closePredictionModal,
       registerAsGraduate,
       openOfficialPdf,
       scrollToNextQuestion,
       jumpToQuestion: (target) => jumpToQuestion(target.dataset.index),

      // UTILIDADES
      correctExam,
      toggleStudyMode,
      toggleNav,
      toggleTimer,
      openSettings,
       closeSettings,
        updateProfile,
        clearHistory,
        resetWelcomeModal,
        resetPassword,
        // ✅ FIX Bug 3: handleLogout duplicado eliminado (ya está registrado arriba en AUTH)
        shareApp,
        rateApp,
        filterResultsFailures,

      // SESIÓN
      restoreExamSession,
      discardExamSession,

      // HOME
      initHomeScreen,
      resetFilters,
      clearSearch,
      retryLoad,
      notifyMe,
      markFailureLearned: (target) => markFailureAsLearned(target.dataset.qid),

// HOME / UI
  showHomeScreen,

    };

    if (!actions[action]) {
      logger.warn('⚠️ Acción no registrada:', action);
      return;
    }

    // Pasamos el target a la acción para que pueda usarlo (ej: checkbox)
    actions[action](target, e);
  });

  /* -------------------------------------------------
   * SUBMIT ACTIONS
   * ------------------------------------------------- */
  document.body.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-action]');
    if (!form) return;

    e.preventDefault();

    const action = form.dataset.action;

    const actions = {
      handleAuth,
    };

    if (!actions[action]) {
      logger.warn('⚠️ Acción no registrada (submit):', action);
      return;
    }

    actions[action](e);
  });

  // Escuchar evento para actualizar el modal de historial
  document.addEventListener('history-updated', renderHistoryCharts);

  // Pre-seleccionar el plan vitalicio por defecto al abrir el modal
  const defaultPlanCard = document.querySelector('.plan-card[data-plan="lifetime"]');
  if (defaultPlanCard) selectPlan(defaultPlanCard);
}
