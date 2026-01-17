/**
 * js/ui/actions.js
 * Mapeo centralizado de data-action → funciones
 */

import {
  startRandomTest,
  startNationalMixExam,
  startSmartRepetition,
  startSavedQuestionsExam,
  startTopicPracticeExam,
  startSurvivalMode,
  startLastWeekMode,
  correctExam,
  toggleStudyMode,
  toggleTimer,
  toggleNav,
  jumpToQuestion,
} from '../exam.js';

import {
  openAuthModal,
  closeAuthModal,
  toggleAuthMode,
  showPremiumModal,
  closePremiumModal,
  openSettings,
  closeSettings,
  openHistory,
  closeHistory,
  openRanking,
  closeResults,
  openGraduateModal,
  closeWelcomeModal,
  openLegalModal,
  closeImageModal,
  showCheatsheet,
  closePredictionModal
} from './modals.ui.js';
import { showHomeScreen } from './navigation.ui.js';
import { loadMoreExams, handleApprovalPrediction } from './home.ui.js';
import { exitExam } from './navigation.ui.js';

/**
 * Mapa de acciones
 */
export const actionsMap = {
  // AUTH
  openAuthModal: (el) => openAuthModal(el.dataset.mode),
  closeAuthModal,
  toggleAuthMode,
  showHomeScreen,
  exitExam,

  // PREMIUM / SETTINGS
  showPremiumModal,
  closePremiumModal,
  openSettings,
  closeSettings,

  // HISTORIAL / RANKING
  openHistory,
  closeHistory,
  openRanking,

  // EXÁMENES
  startRandomTest,
  startNationalMixExam,
  startSavedQuestionsExam,
  startTopicPracticeExam,
  startSmartRepetition,
  startSurvivalMode,
  startLastWeekMode,

  // EXAMEN ACTIVO
  correctExam,
  toggleStudyMode,
  toggleTimer,
  toggleNav,
  jumpToQuestion: (el) =>
    jumpToQuestion(parseInt(el.dataset.index, 10)),

  // HOME
  loadMoreExams,
  handleApprovalPrediction,

  // OTROS
  openGraduateModal,
  closeResults,
  closeWelcomeModal,
  openLegalModal: (el) => openLegalModal(el.dataset.tab),
  closeImageModal,
  showCheatsheet,
  closePredictionModal
};
