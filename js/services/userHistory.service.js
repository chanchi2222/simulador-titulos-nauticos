/**
 * js/services/userHistory.service.js
 * Carga segura del historial del usuario (NO bloqueante)
 */

import { HistoryService } from '../history/history.service.js';
import { mutations } from '../state/mutations.js';
import { state } from '../state.js';

// 🧠 Lógica de cálculo de Racha
function calculateStreak(history) {
  if (!history || !history.length) return 0;

  // 1. Obtener días únicos de actividad (normalizados a medianoche)
  const uniqueDays = new Set(history.map(h => {
    const d = new Date(h.created_at);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }));

  const sortedDays = [...uniqueDays].sort((a, b) => b - a);
  if (!sortedDays.length) return 0;

  // 2. Definir "Hoy" y "Ayer"
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTime = today.getTime();

  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);
  const yesterdayTime = yesterday.getTime();

  // 3. Si la última actividad fue antes de ayer, la racha se rompió
  if (sortedDays[0] < yesterdayTime) return 0;

  let streak = 0;
  let checkTime = (sortedDays[0] === todayTime) ? todayTime : yesterdayTime;

  for (const day of sortedDays) {
    if (day === checkTime) {
      streak++;
      checkTime -= 86400000; // Restar 24h
    } else break;
  }
  return streak;
}

/**
 * Carga el historial del usuario de forma segura.
 * ⚠️ Nunca debe romper la app ni bloquear el arranque.
 */
export async function loadUserHistorySafe(userId) {
  if (!userId) {
    console.warn('⚠️ loadUserHistorySafe llamado sin userId');
    return;
  }

  try {
    const { examHistory, failureAnalysis, userFavorites, isPremium } =
      await HistoryService.loadUserHistory(userId);

    // Guardamos en el estado global
    mutations.setExamHistory(examHistory || []);
    mutations.setFailureAnalysis(failureAnalysis || []);
    
    // 🔥 Calcular y guardar Racha
    const streak = calculateStreak(examHistory || []);
    mutations.setStreak(streak);

    // ⭐ Estado Premium
    mutations.setUserPremium(!!isPremium);

    // ⭐ Fusión inteligente de favoritos (Local + Nube)
    if (userFavorites && Array.isArray(userFavorites)) {
        const localIds = state.history.vipReview?.starredIds || [];
        // Unimos y quitamos duplicados
        const mergedIds = [...new Set([...localIds, ...userFavorites])];
        
        state.history.vipReview.starredIds = mergedIds;
        // Actualizamos localStorage para mantenerlo sincronizado
        localStorage.setItem('per_vip_starred', JSON.stringify(mergedIds));
    }

    console.log('📜 Historial cargado correctamente', {
      exams: examHistory?.length || 0,
      failures: failureAnalysis?.length || 0,
    });
  } catch (e) {
    // ⚠️ IMPORTANTE: solo warning, nunca throw
    console.warn('⚠️ No se pudo cargar el historial del usuario', e);
  }
}
