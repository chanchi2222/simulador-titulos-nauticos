/**
 * js/services/report.service.js
 * Servicio para gestionar reportes de errores en preguntas.
 */
import { getSupabase } from './supabaseClient.js';
import { state } from '../state.js';

export const ReportService = {
  async sendReport(reportData) {
    const supabase = getSupabase();
    if (!supabase || !state.user.data) return { error: { message: 'Debes iniciar sesión' } };

    return await supabase.from('reports').insert({
      user_id: state.user.data.id,
      ...reportData,
      timestamp: new Date().toISOString()
    });
  }
};