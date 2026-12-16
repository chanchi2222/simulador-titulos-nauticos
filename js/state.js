/**
 * js/state.js
 * Estado global único de la aplicación
 * Refactor serio: separación clara entre EXAMEN y SUPERVIVENCIA
 */

export const state = {

  /* =========================
   * APP CONFIG
   * ========================= */
  app: {
    activeLicense: 'PER',
    isLoading: false
  },

  /* =========================
   * USUARIO
   * ========================= */
  user: {
    data: null,          // { id, email, nick }
    isPremium: false,
    isAdmin: false,      // Administrador: acceso total e ilimitado en la app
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
    licenseType: null,   // Tipo de licencia del examen en curso
    usageType: 'exam',   // 'exam' | 'topic' | 'simulacro' | 'survival'
    data: null,          // Datos del examen (SOLO modo examen)
    answers: {},         // { [index]: 'a' | 'b' | 'c' | 'd' }
    isFinished: false,
    isStudyMode: false,
    activeFilter: 'all',
    timerEnabled: true,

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
    isResolving: false,
    licenseType: null,   // Tipo de licencia en modo survival
    lives: 3,
    score: 0,
    currentQuestion: null,
    answered: []         // [{ question_id, selected }] para verificar la puntuación en servidor
  },

  /* =========================
   * UI
   * ========================= */
  ui: {
    currentScreen: 'home',
    selectedRegion: 'all',
    selectedYear: 'all',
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
