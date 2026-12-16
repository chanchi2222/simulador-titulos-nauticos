/**
 * js/state/mutations.js
 * Mutaciones únicas y seguras del estado global
 * Refactor serio: separación EXAMEN / SUPERVIVENCIA
 */

import { state } from '../state.js';
import { getSupabase } from '../services/supabaseClient.js';
import { logger } from '../utils/logger.js';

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

  setSelectedRegion(region) {
    state.ui.selectedRegion = region;
  },

  setSelectedYear(year) {
    state.ui.selectedYear = year;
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

  setUserAdmin(isAdmin) {
    state.user.isAdmin = !!isAdmin;
  },

  setTrialActive(isActive, hoursLeft = 0) {
    state.user.isTrialActive = isActive;
    state.user.trialHoursLeft = hoursLeft;
  },

  setUsage(usage) {
    state.usage = usage;
  },

  setStreak(count) {
    if (!state.user.streak) state.user.streak = {};
    state.user.streak.count = count;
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
    state.exam.activeFilter = 'all';
    state.exam.usageType = 'exam';
    state.exam.timer = { interval: null, timeLeft: 5400 };
  },

  /* =========================
   * EXAMEN NORMAL
   * ========================= */
  setExamData(data) {
    state.exam.data = data;
  },

  setUsageType(type) {
    state.exam.usageType = type;
  },

  setExamFilter(topic) {
    state.exam.activeFilter = topic;
  },

  setTimerEnabled(enabled) {
    state.exam.timerEnabled = enabled;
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
    state.survival.isResolving = false;
    state.survival.lives = 3;
    state.survival.score = 0;
    state.survival.currentQuestion = null;
    state.survival.answered = [];
  },

  addSurvivalAnswer(item) {
    state.survival.answered.push(item);
  },

  setSurvivalActive(val) {
    state.survival.isActive = val;
  },

  setSurvivalQuestion(question) {
    state.survival.currentQuestion = question;
  },

  setSurvivalResolving(val) {
    state.survival.isResolving = val;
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

  removeFailure(questionId) {
    if (!questionId) return;
    state.history.allHistoricalFailures = state.history.allHistoricalFailures.filter(
        f => String(f.question_id || f.q) !== String(questionId)
    );
  },

  setSavedQuestions(list) {
    state.history.savedQuestions = list;
  },

  setUniqueCorrectCount(count) {
    state.history.uniqueCorrectCount = count;
  },

  setVipStars(ids) {
    if (!state.history.vipReview) state.history.vipReview = { starredIds: [] };
    state.history.vipReview.starredIds = Array.isArray(ids) ? ids : [];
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
  },

  /* =========================
   * VIP REVIEW (ESTRELLAS)
   * ========================= */
  toggleVipQuestion(questionId) {
    if (!state.history.vipReview) state.history.vipReview = { starredIds: [] };
    const list = state.history.vipReview.starredIds;
    const index = list.indexOf(questionId);
    if (index === -1) list.push(questionId);
    else list.splice(index, 1);

    localStorage.setItem('per_vip_starred', JSON.stringify(list));

    // ☁️ SYNC SUPABASE (user_favorites)
    if (state.user.data) {
      const supabase = getSupabase();
      supabase.from('profiles')
        .update({ user_favorites: list })
        .eq('id', state.user.data.id)
        .then(({ error }) => { if(error) logger.error("Error guardando VIPs:", error); });
    }
  },

  clearVipQuestions() {
    if (state.history.vipReview) state.history.vipReview.starredIds = [];
    localStorage.removeItem('per_vip_starred');
  },

  loadVipFromStorage() {
    try {
      const saved = localStorage.getItem('per_vip_starred');
      if (saved && state.history.vipReview) {
        state.history.vipReview.starredIds = JSON.parse(saved);
      }
    } catch (e) { logger.error("Error cargando VIPs", e); }
  },

  /* =========================
   * LICENCIAS
   * ========================= */
  setActiveLicense(licenseType) {
    state.app.activeLicense = licenseType;

    try {
      localStorage.setItem('preferred_license', licenseType);
    } catch (e) {
      logger.error('Error saving license preference:', e);
    }

    document.dispatchEvent(new CustomEvent('license-changed', {
      detail: { licenseType }
    }));
  },

  setExamLicenseType(licenseType) {
    state.exam.licenseType = licenseType;
  },

  setSurvivalLicenseType(licenseType) {
    state.survival.licenseType = licenseType;
  }

};
