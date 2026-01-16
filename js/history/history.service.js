/**
 * js/history/history.service.js
 * Servicio de historial de usuario (exámenes + supervivencia)
 */

import { getSupabase } from '../services/supabaseClient.js';

export const HistoryService = {
  /**
   * Carga el historial del usuario de forma segura.
   * Nunca debe romper la app.
   */
  async loadUserHistory(userId) {
    if (!userId) {
      return {
        examHistory: [],
        failureAnalysis: [],
        userFavorites: [],
        isPremium: false
      };
    }

    const supabase = getSupabase();
    if (!supabase) {
      console.warn('⚠️ Supabase no disponible (historial)');
      return {
        examHistory: [],
        failureAnalysis: [],
        userFavorites: [],
        isPremium: false
      };
    }

    try {
      // ⚡ Cargas en paralelo
      const [examResultsRes, survivalRes, profileRes] = await Promise.all([
        // Exámenes normales
        supabase
          .from('exam_results')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),

        // Supervivencia (ranking / scores)
        supabase
          .from('survival_scores')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false }),

        // ⭐ Favoritos (Perfil: user_favorites)
        supabase
          .from('profiles')
          .select('user_favorites, is_premium')
          .eq('id', userId)
          .single()
      ]);

      if (examResultsRes.error) {
        console.warn('⚠️ Error cargando exam_results', examResultsRes.error);
      }

      if (survivalRes.error) {
        console.warn('⚠️ Error cargando survival_scores', survivalRes.error);
      }

      return {
        examHistory: examResultsRes.data || [],
        // De momento usamos survival_scores como "historial alternativo"
        failureAnalysis: survivalRes.data || [],
        userFavorites: profileRes.data?.user_favorites || [],
        isPremium: profileRes.data?.is_premium || false
      };
    } catch (e) {
      console.warn('⚠️ Excepción cargando historial', e);
      return {
        examHistory: [],
        failureAnalysis: [],
        userFavorites: [],
        isPremium: false
      };
    }
  },
};
