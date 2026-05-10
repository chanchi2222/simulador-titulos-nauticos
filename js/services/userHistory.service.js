/**
 * js/services/userHistory.service.js
 * Carga segura del historial del usuario (NO bloqueante).
 *
 * MEJORAS:
 * - La racha (streak) se persiste en profiles.streak_count para que no
 *   se pierda si el usuario borra cookies o LocalStorage.
 * - Al cargar el perfil se toma el mayor entre el streak calculado
 *   localmente y el guardado en la nube.
 */

import { getSupabase } from './supabaseClient.js';
import { mutations } from '../state/mutations.js';
import { state } from '../state.js';
import { showToast } from '../ui/toast.ui.js';
import { logger } from '../utils/logger.js';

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
 * Persiste la racha en Supabase (profiles.streak_count).
 * Solo se llama si el streak nuevo es mayor que el guardado en BD,
 * o cuando llega a 0 (racha rota).
 */
async function persistStreak(userId, newStreak, cloudStreak) {
  if (!userId) return;
  // Solo actualizamos si cambió el valor
  if (newStreak === cloudStreak) return;

  const supabase = getSupabase();
  const { error } = await supabase
    .from('profiles')
    .update({ streak_count: newStreak })
    .eq('id', userId);

  if (error) {
    logger.warn('⚠️ No se pudo guardar la racha en Supabase:', error.message);
  } else {
    logger.log(`🔥 Racha guardada en nube: ${newStreak} días`);
  }
}

/**
 * Carga el historial del usuario de forma segura.
 * ⚠️ Nunca debe romper la app ni bloquear el arranque.
 */
export async function loadUserHistorySafe(userId) {
  if (!userId) {
    logger.warn('⚠️ loadUserHistorySafe llamado sin userId');
    return;
  }

  const supabase = getSupabase();

  try {
    // 1. Perfil (Premium + Favoritos + Racha guardada en nube)
    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('user_favorites, is_premium, streak_count')
        .eq('id', userId)
        .maybeSingle();

    if (profileError) {
        logger.warn('⚠️ Error cargando perfil:', profileError);
    }

    const isPremium      = profile?.is_premium    || false;
    const userFavorites  = profile?.user_favorites || [];
    const cloudStreak    = profile?.streak_count   || 0;

    // 2. Historial de Exámenes
    const { data: examHistory, error: historyError } = await supabase
        .from('exam_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (historyError) logger.warn('⚠️ Error cargando historial:', historyError);

    // 3. Fallos acumulados
    const { data: failureAnalysis, error: failureError } = await supabase
        .from('user_failures')
        .select('*, questions(*)')
        .eq('user_id', userId);

    if (failureError) logger.warn('⚠️ Error cargando fallos:', failureError);

    // Aplanamos la estructura
    const flattenedFailures = (failureAnalysis || []).map(f => {
        if (f.questions) {
            return {
                ...f.questions,
                question_id: f.question_id,
                created_at:  f.created_at,
                user_id:     f.user_id
            };
        }
        return null;
    }).filter(Boolean);

    // Guardamos en el estado global
    mutations.setExamHistory(examHistory || []);
    mutations.setFailureAnalysis(flattenedFailures || []);
    
    // 🔥 Calcular racha local
    const localStreak = calculateStreak(examHistory || []);

    // Tomamos el mayor entre local y nube (la nube puede tener un registro más largo)
    const finalStreak = Math.max(localStreak, cloudStreak);
    mutations.setStreak(finalStreak);

    // Si el streak calculado localmente cambió respecto a lo que hay en la nube, actualizar
    // (incluyendo cuando se rompe la racha: localStreak = 0 < cloudStreak → reseteamos nube)
    await persistStreak(userId, localStreak, cloudStreak);

    // ⭐ Estado Premium
    mutations.setUserPremium(!!isPremium);

    // ⭐ Fusión inteligente de favoritos (Local + Nube)
    if (userFavorites && Array.isArray(userFavorites)) {
        const localIds = state.history.vipReview?.starredIds || [];
        const mergedIds = [...new Set([...localIds, ...userFavorites])];
        
        state.history.vipReview.starredIds = mergedIds;
        localStorage.setItem('per_vip_starred', JSON.stringify(mergedIds));
    }

    logger.log('📜 Historial cargado correctamente', {
      exams:    examHistory?.length    || 0,
      failures: failureAnalysis?.length || 0,
      streak:   finalStreak,
    });
  } catch (e) {
    // ⚠️ IMPORTANTE: solo warning, nunca throw
    logger.warn('⚠️ No se pudo cargar el historial del usuario', e);
  }
}

/**
 * Marca un fallo como aprendido, eliminándolo de la base de datos y del estado local.
 * @param {string|number} questionId - El ID de la pregunta a eliminar.
 */
export async function markFailureAsLearned(questionId) {
    if (!questionId) return;

    const userId = state.user.data?.id;
    if (!userId) {
        showToast("Debes iniciar sesión para gestionar tus fallos.", "warning");
        return;
    }

    const supabase = getSupabase();
    
    // 1. Eliminar de la base de datos
    const { error } = await supabase
        .from('user_failures')
        .delete()
        .eq('user_id', userId)
        .eq('question_id', questionId);

    if (error) {
        logger.error("Error eliminando fallo:", error);
        showToast("No se pudo marcar como aprendida.", "error");
        return;
    }

    // 2. Actualizar estado local
    mutations.removeFailure(questionId);

    // 3. Feedback y re-render
    showToast("¡Un fallo menos! Bien hecho.", "success");
    
    // Disparamos un evento para que el modal de historial se actualice
    document.dispatchEvent(new CustomEvent('history-updated'));
}
