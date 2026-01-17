/**
 * js/services/userHistory.service.js
 * Carga segura del historial del usuario (NO bloqueante)
 */

import { getSupabase } from './supabaseClient.js';
import { mutations } from '../state/mutations.js';
import { state } from '../state.js';
import { showToast } from '../ui/toast.ui.js';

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

  const supabase = getSupabase();

  try {
    // 1. Perfil (Premium + Favoritos) - Usamos maybeSingle() para evitar error 406
    const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('user_favorites, is_premium')
        .eq('id', userId)
        .maybeSingle();

    if (profileError) {
        console.warn('⚠️ Error cargando perfil:', profileError);
    }

    const isPremium = profile?.is_premium || false;
    const userFavorites = profile?.user_favorites || [];

    // 2. Historial de Exámenes
    const { data: examHistory, error: historyError } = await supabase
        .from('exam_history')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (historyError) console.warn('⚠️ Error cargando historial:', historyError);

    // 3. Fallos acumulados
    const { data: failureAnalysis, error: failureError } = await supabase
        .from('user_failures')
        .select('*, questions(*)') // ✅ JOIN para obtener el texto y datos de la pregunta
        .eq('user_id', userId);

    if (failureError) console.warn('⚠️ Error cargando fallos:', failureError);

    // Aplanamos la estructura para que sea más fácil de usar en la UI
    const flattenedFailures = (failureAnalysis || []).map(f => {
        if (f.questions) {
            // Combinamos datos del fallo (como la fecha) con los de la pregunta
            return {
                ...f.questions, // id, question_text, module, etc.
                question_id: f.question_id, // Mantenemos el ID original del fallo
                created_at: f.created_at,
                user_id: f.user_id
            };
        }
        return null; // Si la pregunta ya no existe, la ignoramos
    }).filter(Boolean); // Limpiamos nulos

    // Guardamos en el estado global
    mutations.setExamHistory(examHistory || []);
    mutations.setFailureAnalysis(flattenedFailures || []);
    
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
        console.error("Error eliminando fallo:", error);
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
