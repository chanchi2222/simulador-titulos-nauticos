/**
 * js/state.js
 * Fuente única de verdad para el estado de la aplicación.
 */
export const state = {
  user: {
    data: null,
    isPremium: false,
    isTrialActive: false
  },

  exam: {
  data: null,
  answers: {},
  isStudyMode: false,
  isSurvivalMode: false,

  timer: {
    interval: null,
    timeLeft: 5400
  },

  survival: {
    lives: 3,
    score: 0
  }
},

  ui: {
    filteredKeys: [],
    currentExamLimit: 6,
    homeInitialized: false,
    filtersInitialized: false
  },

  history: {
  examHistoryCache: [],
  allHistoricalFailures: [],
  savedQuestions: []
},
};