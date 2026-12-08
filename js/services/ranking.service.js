/**
 * js/services/ranking.service.js
 * Servicio para gestionar las puntuaciones de Supervivencia
 */
import { getSupabase } from './supabaseClient.js';
import { state } from '../state.js';
import { logger } from '../utils/logger.js';

export const RankingService = {
  
  // Ranking Global (Top 50)
  async getGlobalRanking(limit = 50) {
    const supabase = getSupabase();
    const licenseType = state.app.activeLicense || 'PER';
    
    // 1. Intentamos la consulta optimizada (JOIN)
    // Requiere Foreign Key: survival_scores.user_id -> profiles.id
    const { data, error } = await supabase
      .from('survival_scores')
      .select('score, created_at, user_id, profiles(nick)')
      .eq('license_type', licenseType)
      .order('score', { ascending: false })
      .limit(limit);

    if (!error) return data;

    // 2. FALLBACK: Si falla el JOIN (Error PGRST200), hacemos la mezcla manual
    // Esto permite que el ranking funcione aunque falte la Foreign Key en la BD.
    if (error && error.code === 'PGRST200') {
        logger.warn("⚠️ Falta Foreign Key en survival_scores. Usando modo manual.");
        
        // A) Traemos solo scores
        const { data: scores } = await supabase
            .from('survival_scores')
            .select('score, created_at, user_id')
            .eq('license_type', licenseType)
            .order('score', { ascending: false })
            .limit(limit);
            
        if (!scores || scores.length === 0) return [];

        // B) Traemos los perfiles de esos usuarios
        const userIds = [...new Set(scores.map(s => s.user_id))];
        const { data: profiles } = await supabase
            .from('profiles')
            .select('id, nick')
            .in('id', userIds);
            
        // C) Mezclamos
        const profileMap = {};
        profiles?.forEach(p => profileMap[p.id] = p);
        
        return scores.map(s => ({
            ...s,
            profiles: profileMap[s.user_id] || { nick: 'Anónimo' }
        }));
    }

    logger.error('Error fetching ranking:', error);
    return [];
  },

  // Ranking Personal (Mis mejores puntuaciones)
  async getUserRanking(userId) {
    const supabase = getSupabase();
    const licenseType = state.app.activeLicense || 'PER';
    const { data, error } = await supabase
      .from('survival_scores')
      .select('score, created_at')
      .eq('user_id', userId)
      .eq('license_type', licenseType)
      .order('score', { ascending: false })
      .limit(20);

    return error ? [] : data;
  }
};
