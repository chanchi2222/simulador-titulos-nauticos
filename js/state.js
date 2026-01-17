/**
 * js/state.js
 * Estado global único de la aplicación
 * Refactor serio: separación clara entre EXAMEN y SUPERVIVENCIA
 */

export const state = {

  /* =========================
   * USUARIO
   * ========================= */
  user: {
    data: null,          // { id, email, nick }
    isPremium: false,
    isTrialActive: false,
    trialHoursLeft: 0,
    streak: { count: 0 }
  },

  /* =========================
   * LÍMITES DE USO (FREE)
   * ========================= */
  usage: {
    examsCount: 0,
    topicsCount: 0,
    simulacrosCount: 0,
    lastDate: null
  },

  /* =========================
   * EXAMEN NORMAL
   * ========================= */
  exam: {
    mode: null,          // 'exam' | 'survival'
    data: null,          // Datos del examen (SOLO modo examen)
    answers: {},         // { [index]: 'a' | 'b' | 'c' | 'd' }
    isFinished: false,
    isStudyMode: false,

    timer: {
      interval: null,
      timeLeft: 5400
    }
  },

  /* =========================
   * SUPERVIVENCIA
   * ========================= */
  survival: {
    isActive: false,
    lives: 3,
    score: 0,
    currentQuestion: null
  },

  /* =========================
   * UI
   * ========================= */
  ui: {
    filteredKeys: [],
    currentExamLimit: 6,
    homeInitialized: false,
    filtersInitialized: false,
    authMode: 'login',
    selectedPlan: null
  },

  /* =========================
   * HISTORIAL
   * ========================= */
  history: {
    examHistoryCache: [],
    allHistoricalFailures: [],
    savedQuestions: [],
    vipReview: { starredIds: [] },
    uniqueCorrectCount: 0,
    weaknessAnalysis: {}
  },

  /* =========================
   * EXÁMENES DISPONIBLES
   * ========================= */
  exams: {
    allExams: {},
    filteredKeys: []
  }

};
