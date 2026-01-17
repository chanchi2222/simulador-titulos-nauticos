/**
 * js/ui/bindActions.js
 * Registro centralizado de acciones data-action
 * (click + submit)
 */

import { handleAuth, handleLogout } from '../auth.js';
import { showToast } from './toast.ui.js';

import {
  openResetPassword,
  closeResetPassword,
  sendPasswordReset,
} from '../auth/passwordReset.js';

import {
  openSettings,
  closeSettings,
  updateProfile,
  resetWelcomeModal
} from './settings.ui.js';

import { switchTab } from './charts.ui.js';
import { openGraduateModal, closeGraduateModal } from './modals.ui.js';
import { startFailurePracticeExam } from '../exam.js';
//import { showCheatsheet } from './cheatsheet.ui.js';
import { showHomeScreen } from '../main.js';

import { resetPassword } from '../auth.js';
import { loadMoreExams } from './home.ui.js';
import { switchRankingTab } from './ranking.ui.js';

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
  closeWelcomeModal
} from './modals.ui.js';

// Home
import { initHomeScreen } from './home.ui.js';

// Exámenes
import {
  startRandomTest,
  startNationalMixExam,
  startTopicPracticeExam,
  startSavedQuestionsExam,
  startSurvivalMode,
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
} from '../exam.js';

// Estado
import { mutations } from '../state/mutations.js';

/**
 * Acción: salir de examen y volver al menú
 */
function exitExam() {
  // Cerrar modales de resultados si están abiertos
  closeResults();

  // Resetear estado de examen
  mutations.resetExamState();
  mutations.resetSurvival();
  mutations.setExamMode(null);

  // Volver al home
  initHomeScreen();
  showHomeScreen(); // 👈 Aseguramos que se muestre el div del Home
}

function shareApp() {
  if (navigator.share) {
    navigator.share({
      title: 'Simulador PER Nacional Pro',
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
      openAuthModal: () => openAuthModal(target.dataset.mode),
      closeAuthModal,
      toggleAuthMode,
      openResetPassword,
    closeResetPassword,
      sendPasswordReset,

      // HISTORIAL / MODALES
      openHistory,
      closeHistory,
      openResultsModal,
      closeResults,
      showPremiumModal,
      closePremiumModal,
      switchTab: (target) => switchTab(target.dataset.tab),
  openGraduateModal,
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
      openWelcomeModal,
      closeWelcomeModal,

      // EXÁMENES
      startRandomTest,
      startNationalMixExam,
      startTopicPracticeExam,
      startSavedQuestionsExam,
      clearVipReview,
      startSurvivalMode,
      correctExam,
      exitExam,
       startFailurePracticeExam,
       loadMoreExams,
       openOfficialPdf,
       scrollToNextQuestion,
       jumpToQuestion: (target) => jumpToQuestion(target.dataset.index),

      // UTILIDADES
      toggleStudyMode,
      toggleNav,
      toggleTimer,
      openSettings,
       closeSettings,
        updateProfile,
        resetWelcomeModal,
        resetPassword,
        handleLogout,
        shareApp,
        rateApp,

      // SESIÓN
      restoreExamSession,
      discardExamSession,

      // HOME
      initHomeScreen,

// HOME / UI
  showHomeScreen,
  //showCheatsheet,

    };

    if (!actions[action]) {
      console.warn('⚠️ Acción no registrada:', action);
      return;
    }

    actions[action](target);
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
      console.warn('⚠️ Acción no registrada (submit):', action);
      return;
    }

    actions[action](e);
  });
}
