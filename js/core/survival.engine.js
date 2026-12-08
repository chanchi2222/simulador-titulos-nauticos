/**
 * js/core/survival.engine.js
 * Motor lógico del modo Supervivencia
 * NO depende del DOM
 * NO depende del estado global
 */

import { QuestionService } from '../services/questions.service.js';
import { getCorrectOption } from './exam.engine.js';
import { logger } from '../utils/logger.js';

let questionQueue = [];
let isFetching = false;

export const SurvivalEngine = {

  reset() {
    questionQueue = [];
    isFetching = false;
  },

  /**
   * Obtiene la siguiente pregunta aleatoria
   * (Usa sistema de cola para evitar latencia)
   * @returns {Object|null}
   */
  async nextQuestion(licenseType = 'PER') {
    // Estrategia de carga inteligente:
    // Si quedan pocas preguntas, lanzamos petición.
    if (questionQueue.length <= 2) {
      const fetchPromise = this.fetchBatch(licenseType);
      // Si la cola está VACÍA, nos vemos obligados a esperar a que termine
      if (questionQueue.length === 0) await fetchPromise;
    }

    return questionQueue.pop() || null;
  },

  async fetchBatch(licenseType = 'PER') {
    if (isFetching) return;
    isFetching = true;
    try {
      // Usamos el nuevo método optimizado getSurvivalRandom
      const questions = await QuestionService.getSurvivalRandom(10, licenseType);
      if (questions && questions.length > 0) {
        questionQueue.push(...questions);
      } else {
        logger.warn("⚠️ SurvivalEngine: Servidor devolvió 0 preguntas.");
      }
    } catch (e) {
      logger.error('Error recargando cola de supervivencia', e);
    } finally {
      isFetching = false;
    }
  },

  /**
   * Comprueba si la respuesta es correcta
   * @param {Object} question
   * @param {string} option
   * @returns {boolean}
   */
  isCorrect(question, option) {
    if (!question) return false;
    return option === getCorrectOption(question);
  }

};
