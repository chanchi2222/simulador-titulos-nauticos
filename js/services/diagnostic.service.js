/**
 * js/services/diagnostic.service.js
 * Cerebro del Diagnóstico Inteligente.
 * Cumple el contrato: Datos reales, Criterios claros, Narrativa útil.
 */

import { state } from '../state.js';

export const DiagnosticService = {
  
  // ✅ 3.1 Umbrales REALISTAS (PER: 32/45 = 71.1%)
  LEVELS: {
    EXCELENTE: 85, // ~38 aciertos (Vas sobrado)
    BIEN: 72,      // ~32 aciertos (El corte real de Apto)
    JUSTO: 60      // ~27 aciertos (No Apto, pero cerca)
  },

  /**
   * Traduce nota numérica a concepto legible
   */
  getLevelLabel(score) {
    if (score >= this.LEVELS.EXCELENTE) return 'EXCELENTE';
    if (score >= this.LEVELS.BIEN) return 'APTO';
    if (score >= this.LEVELS.JUSTO) return 'CASI';
    return 'INSUFICIENTE';
  },

  /**
   * Análisis principal del usuario
   * @returns {Object} { ready, message, weakAreas, globalAvg }
   */
  analyze() {
    // ✅ 2. Capa de datos: Usamos caché real
    const history = state.history.examHistoryCache || [];
    const failures = state.history.allHistoricalFailures || [];

    // 1. Sin datos → Estado inicial
    if (!history.length) {
      return {
        ready: false,
        message: "Completa tu primer examen para activar el diagnóstico IA.",
        weakAreas: []
      };
    }

    // 2. Cálculo Global (Ponderado real)
    let totalScore = 0;
    let totalQuestions = 0;

    history.forEach(h => {
      // Soporte robusto para diferentes formatos de DB
      const s = h.score !== undefined ? h.score : h.general_correct;
      const t = h.total_questions !== undefined ? h.total_questions : h.general_total;
      
      // Filtro defensivo: solo exámenes válidos
      if (t > 0) {
        totalScore += s;
        totalQuestions += t;
      }
    });

    const globalAvg = totalQuestions > 0 ? (totalScore / totalQuestions) * 100 : 0;
    const globalLevel = this.getLevelLabel(globalAvg);

    // 3. Detección de Áreas Débiles (Basado en frecuencia de fallos)
    const failuresByTopic = {};
    failures.forEach(f => {
      // Normalizamos nombres de temas para evitar duplicados (ej: "RIPA" vs "Reglamento")
      const topic = f.topic || f.module || f.modulo || 'General';
      failuresByTopic[topic] = (failuresByTopic[topic] || 0) + 1;
    });

    // Ordenamos por número de fallos (Descendente)
    const sortedTopics = Object.entries(failuresByTopic)
      .sort((a, b) => b[1] - a[1]);
    
    const weakAreas = sortedTopics.slice(0, 2).map(t => t[0]); // Top 2 debilidades

    // ✅ 4. Narrativa del diagnóstico (UX inteligente)
    let message = '';
    
    if (globalLevel === 'EXCELENTE') {
      message = `¡Nivel Capitán (${Math.round(globalAvg)}%)! 🌟 Estás listo para examen. Mantén el ritmo.`;
    } else if (globalLevel === 'APTO') {
      message = weakAreas.length 
        ? `Estás en zona de Aprobado (${Math.round(globalAvg)}%), pero es arriesgado. Refuerza: ${weakAreas.join(' y ')}.`
        : `Estás Apto (${Math.round(globalAvg)}%). ⚓ Buen trabajo, sigue practicando para asegurar.`;
    } else if (globalLevel === 'CASI') {
      message = weakAreas.length
        ? `Aún No Apto (${Math.round(globalAvg)}%). Te falta poco para el 72%. Cuidado con: ${weakAreas.join(' y ')}.`
        : `Rozando el aprobado (${Math.round(globalAvg)}%). Necesitas un último empujón.`;
    } else {
      message = weakAreas.length
        ? `Peligro de naufragio (${Math.round(globalAvg)}%). 🆘 Prioridad absoluta: ${weakAreas.join(' y ')}.`
        : `Nivel bajo (${Math.round(globalAvg)}%). Céntrate en estudiar la teoría antes de hacer más tests.`;
    }

    return {
      ready: true,
      globalAvg,
      globalLevel,
      weakAreas,
      message
    };
  },

  getSmartFailureMix(failures) {
    if (!failures || !failures.length) return [];
    
    // 🛡️ FILTRO DE SEGURIDAD: Eliminar undefined/null
    const validIds = failures
      .map(f => f.question_id)
      .filter(id => id !== null && id !== undefined);

    const uniqueIds = [...new Set(validIds)];
    return uniqueIds.sort(() => Math.random() - 0.5).slice(0, 30);
  }
};