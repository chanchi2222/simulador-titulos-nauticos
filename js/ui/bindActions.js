/**
 * js/ui/bindActions.js
 * Registro centralizado de acciones data-action
 * (click + submit)
 */

import { handleAuth, handleLogout } from '../auth.js';

import {
  openResetPassword,
  closeResetPassword,
  sendPasswordReset,
} from '../auth/passwordReset.js';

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
  correctExam,
  toggleStudyMode,
  toggleNav,
  toggleTimer,
  restoreExamSession,
  discardExamSession,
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

      // EXÁMENES
      startRandomTest,
      startNationalMixExam,
      startTopicPracticeExam,
      startSavedQuestionsExam,
      startSurvivalMode,
      correctExam,
      exitExam, // ✅ AÑADIDO

      // UTILIDADES
      toggleStudyMode,
      toggleNav,
      toggleTimer,

      // SESIÓN
      restoreExamSession,
      discardExamSession,

      // HOME
      initHomeScreen,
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



