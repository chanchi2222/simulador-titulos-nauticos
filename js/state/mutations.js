/**
 * js/state/mutations.js
 * Mutaciones únicas y seguras del estado global
 * Refactor serio: separación EXAMEN / SUPERVIVENCIA
 */

import { state } from '../state.js';

export const mutations = {

  /* =========================
   * UI
   * ========================= */
  setAuthMode(mode) {
    state.ui.authMode = mode;
  },

  setSelectedPlan(plan) {
    state.ui.selectedPlan = plan;
  },

  setHomeInitialized(val) {
    state.ui.homeInitialized = val;
  },

  setFiltersInitialized(val) {
    state.ui.filtersInitialized = val;
  },

  setCurrentExamLimit(limit) {
    state.ui.currentExamLimit = limit;
  },

  /* =========================
   * USUARIO
   * ========================= */
  setUser(userData) {
    state.user.data = userData;
  },

  setUserPremium(isPremium) {
    state.user.isPremium = isPremium;
  },

  setUsage(usage) {
    state.usage = usage;
  },

  /* =========================
   * MODO / CONTROL GENERAL
   * ========================= */
  setExamMode(mode) {
    state.exam.mode = mode; // 'exam' | 'survival'
  },

  resetExamState() {
    state.exam.data = null;
    state.exam.answers = {};
    state.exam.isFinished = false;
    state.exam.isStudyMode = false;
    state.exam.timer = { interval: null, timeLeft: 5400 };
  },

  /* =========================
   * EXAMEN NORMAL
   * ========================= */
  setExamData(data) {
    state.exam.data = data;
  },

  setAnswers(answers) {
    state.exam.answers = answers;
  },

  setAnswer(index, value) {
    state.exam.answers[index] = value;
  },

  setExamFinished(val) {
    state.exam.isFinished = val;
  },

  setStudyMode(val) {
    state.exam.isStudyMode = val;
  },

  setTimer(timer) {
    state.exam.timer = timer;
  },

  setTimerInterval(interval) {
    if (state.exam.timer) {
      state.exam.timer.interval = interval;
    }
  },

  setTimerTimeLeft(time) {
    if (state.exam.timer) {
      state.exam.timer.timeLeft = time;
    }
  },

  /* =========================
   * SUPERVIVENCIA
   * ========================= */
  resetSurvival() {
    state.survival.isActive = false;
    state.survival.lives = 3;
    state.survival.score = 0;
    state.survival.currentQuestion = null;
  },

  setSurvivalActive(val) {
    state.survival.isActive = val;
  },

  setSurvivalQuestion(question) {
    state.survival.currentQuestion = question;
  },

  incrementSurvivalScore() {
    state.survival.score++;
  },

  decrementSurvivalLives() {
    state.survival.lives--;
  },

  /* =========================
   * HISTORIAL
   * ========================= */
  setExamHistory(history) {
    state.history.examHistoryCache = history;
  },

  setFailureAnalysis(data) {
    state.history.allHistoricalFailures = data;
  },

  setSavedQuestions(list) {
    state.history.savedQuestions = list;
  },

  setUniqueCorrectCount(count) {
    state.history.uniqueCorrectCount = count;
  },

  setWeaknessAnalysis(obj) {
    state.history.weaknessAnalysis = obj;
  },

  /* =========================
   * EXÁMENES DISPONIBLES
   * ========================= */
  setAllExams(exams) {
    state.exams.allExams = exams;
  },

  setFilteredKeys(keys) {
    state.exams.filteredKeys = keys;
  }

};

