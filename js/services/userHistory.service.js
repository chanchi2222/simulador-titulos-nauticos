/**
 * js/services/userHistory.service.js
 * Carga segura del historial del usuario (NO bloqueante)
 */

import { HistoryService } from '../history/history.service.js';
import { mutations } from '../state/mutations.js';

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
    const { examHistory, failureAnalysis } =
      await HistoryService.loadUserHistory(userId);

    // Guardamos en el estado global
    mutations.setExamHistory(examHistory || []);
    mutations.setFailureAnalysis(failureAnalysis || []);

    console.log('📜 Historial cargado correctamente', {
      exams: examHistory?.length || 0,
      failures: failureAnalysis?.length || 0,
    });
  } catch (e) {
    // ⚠️ IMPORTANTE: solo warning, nunca throw
    console.warn('⚠️ No se pudo cargar el historial del usuario', e);
  }
}
