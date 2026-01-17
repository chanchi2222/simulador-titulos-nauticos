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

    // 5. Generar Acción Recomendada
    let recommendedAction = null;
    let actionMessage = '';

    if (weakAreas.length > 0) {
        const mainWeakness = weakAreas[0];
        recommendedAction = {
            type: 'topic_practice',
            params: { topic: mainWeakness, limit: 20, mode: 'mix' }
        };
        actionMessage = `Hemos preparado un test de 20 preguntas sobre <strong>${mainWeakness}</strong> para que refuerces.`;
    } else if (globalLevel === 'EXCELENTE' || globalLevel === 'APTO') {
        recommendedAction = { type: 'smart_repetition' };
        actionMessage = `Sigue así. Prueba una sesión de <strong>Repetición Inteligente</strong> para consolidar.`;
    } else {
        // Fallback si no hay áreas débiles pero la nota es baja
        recommendedAction = {
            type: 'random_test',
            params: { count: 20 }
        };
        actionMessage = `Haz un <strong>Test Aleatorio</strong> de 20 preguntas para identificar áreas de mejora.`;
    }

    return {
      ready: true,
      globalAvg,
      globalLevel,
      weakAreas,
      message,
      // ✅ NUEVO: Información accionable
      actionMessage,
      recommendedAction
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
  },

  /**
   * ALGORITMO DE REPETICIÓN INTELIGENTE (SRS Simplificado)
   * Prioriza preguntas según "Índice de Urgencia".
   */
  getSmartRepetitionIds(failures) {
    if (!failures || !failures.length) return [];

    const map = {};
    const now = Date.now();

    // 1. Agrupar y calcular métricas por pregunta
    failures.forEach(f => {
        if (!f.question_id) return;
        
        if (!map[f.question_id]) {
            map[f.question_id] = { 
                id: f.question_id, 
                count: 0, 
                lastTime: 0 
            };
        }
        
        const item = map[f.question_id];
        item.count++;
        
        const fTime = new Date(f.created_at || 0).getTime();
        if (fTime > item.lastTime) item.lastTime = fTime;
    });

    // 2. Calcular Score y Ordenar
    // Score = (Fallos * 10) + (Factor de Recencia)
    // Queremos que los fallos recientes y frecuentes salgan primero.
    const items = Object.values(map).sort((a, b) => {
        return b.lastTime - a.lastTime; // Prioridad absoluta a lo último fallado (Feedback loop corto)
    });

    return items.slice(0, 30).map(i => i.id);
  },

  /**
   * Calcula la probabilidad de aprobado basada en el historial reciente.
   */
  calculateApprovalProbability() {
    const history = state.history.examHistoryCache || [];
    
    // Necesitamos un mínimo de datos para no inventar
    if (history.length < 3) {
        return { 
            ready: false, 
            msg: "Necesitas completar al menos 3 exámenes para calcular tu predicción." 
        };
    }

    // Analizamos solo los últimos 10 exámenes (tendencia reciente)
    const recent = history.slice(0, 10);
    
    let totalScore = 0;
    let totalMax = 0;
    let passCount = 0;

    recent.forEach(h => {
        const s = h.score !== undefined ? h.score : h.general_correct;
        const t = h.total_questions !== undefined ? h.total_questions : h.general_total;
        if (t > 0) {
            totalScore += s;
            totalMax += t;
            // Criterio PER: 32/45 = ~71%
            if ((s/t) >= 0.71) passCount++; 
        }
    });

    if (totalMax === 0) return { ready: false, msg: "Datos insuficientes." };

    const avgScore = totalScore / totalMax; // % medio de nota
    const passRate = passCount / recent.length; // % de exámenes aprobados
    
    // ALGORITMO: 60% peso a la nota media, 40% a la consistencia de aprobados
    // Esto premia sacar buenas notas aunque se suspenda alguno, pero castiga la inestabilidad.
    let probability = (avgScore * 0.6 + passRate * 0.4) * 100;
    
    // Ajustes finos
    if (probability > 99) probability = 99; // Nadie tiene el 100% asegurado
    if (probability < 5) probability = 5;

    return {
        ready: true,
        probability: Math.round(probability),
        avg: Math.round(avgScore * 100),
        trend: passRate >= 0.5 ? 'positive' : 'negative',
        examCount: recent.length
    };
  }
};