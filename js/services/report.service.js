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

    // La tabla reports tiene: user_id, question_text, issue_type, comment, status, created_at
    // No tiene: question_id (FK no existe), timestamp (no existe)
    return await supabase.from('reports').insert({
      user_id:       state.user.data.id,
      question_text: reportData.question_text || null,
      issue_type:    reportData.issue_type    || null,
      comment:       reportData.comment       || null,
      status:        'pending'
    });
  }
};