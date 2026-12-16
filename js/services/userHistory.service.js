/**
 * js/services/userHistory.service.js
 * Carga segura del historial del usuario (NO bloqueante).
 *
 * En modo multi-título, historial, fallos y racha se calculan para
 * la licencia activa.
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
 * Carga el historial de exámenes.
 * Se lee de `exam_results` (la tabla donde la app escribe realmente) y, si
 * está vacía o falla, se cae a `exam_history` por compatibilidad con datos
 * antiguos o instalaciones donde esa tabla sea la canónica.
 */
async function loadExamHistory(supabase, userId, activeLicense) {
  const primary = await supabase
      .from('exam_results')
      .select('*')
      .eq('user_id', userId)
      .eq('license_type', activeLicense)
      .order('created_at', { ascending: false });

  if (primary.error) {
      logger.warn('⚠️ Error cargando exam_results:', primary.error.message);
  } else if ((primary.data || []).length > 0) {
      return primary.data;
  }

  const legacy = await supabase
      .from('exam_history')
      .select('*')
      .eq('user_id', userId)
      .eq('license_type', activeLicense)
      .order('created_at', { ascending: false });

  if (legacy.error) {
      logger.warn('⚠️ Error cargando exam_history:', legacy.error.message);
      return primary.data || [];
  }

  return legacy.data || primary.data || [];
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
  const activeLicense = state.app.activeLicense || 'PER';

  try {
    // 1. Perfil (Premium + Favoritos + Racha guardada en nube)
    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('user_favorites, is_premium, is_admin, premium_until, premium_expiry')
        .eq('id', userId)
        .maybeSingle();

    if (profileError) {
        logger.warn('⚠️ Error cargando perfil:', profileError);
    }

    // 🛡️ Rol administrador: acceso total e ilimitado en toda la app
    const isAdmin = profile?.is_admin === true;
    mutations.setUserAdmin(isAdmin);

    // FIX: validar expiración en cliente usando premium_until (date) o
    // premium_expiry (timestamptz legacy) — el que esté disponible
    let isPremium = profile?.is_premium || false;
    const expiryRaw = profile?.premium_until || profile?.premium_expiry;
    if (isPremium && expiryRaw) {
      const expiresAt = new Date(expiryRaw);
      if (expiresAt < new Date()) {
        isPremium = false;
        logger.log('⏰ Suscripción PRO caducada localmente');
      }
    }

    const userFavorites  = profile?.user_favorites || [];

    // 2. Historial de Exámenes
    const examHistory = await loadExamHistory(supabase, userId, activeLicense);

    // 3. Fallos acumulados
    const { data: failureAnalysis, error: failureError } = await supabase
        .from('user_failures')
        .select('*, questions(*)')
        .eq('user_id', userId)
        .eq('license_type', activeLicense);

    if (failureError) logger.warn('⚠️ Error cargando fallos:', failureError);

    // Aplanamos la estructura
    const flattenedFailures = (failureAnalysis || []).map(f => {
        if (f.questions) {
            return {
                ...f.questions,
                question_id: f.question_id,
                created_at:  f.created_at,
                user_id:     f.user_id,
                license_type: f.license_type || activeLicense
            };
        }
        return null;
    }).filter(Boolean);

    // Guardamos en el estado global
    mutations.setExamHistory(examHistory || []);
    mutations.setFailureAnalysis(flattenedFailures || []);
    
    // 🔥 Calcular racha local
    const localStreak = calculateStreak(examHistory || []);

    // En modo multi-título, la racha visible pertenece al título activo.
    // No persistimos este valor en profiles.streak_count porque esa columna es global.
    const finalStreak = localStreak;
    mutations.setStreak(finalStreak);

    // ⭐ Estado Premium (los administradores tienen acceso equivalente a PRO)
    mutations.setUserPremium(!!isPremium || isAdmin);

    // ⭐ Fusión inteligente de favoritos (Local + Nube)
    if (userFavorites && Array.isArray(userFavorites)) {
        const localIds = state.history.vipReview?.starredIds || [];
        const mergedIds = [...new Set([...localIds, ...userFavorites])];

        mutations.setVipStars(mergedIds);
        localStorage.setItem('per_vip_starred', JSON.stringify(mergedIds));
    }

    logger.log('📜 Historial cargado correctamente', {
      license:  activeLicense,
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
