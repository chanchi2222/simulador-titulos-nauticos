/**
 * js/core/survival.engine.js
 * Motor lógico del modo Supervivencia
 * NO depende del DOM
 * NO depende del estado global
 */

import { QuestionService } from '../services/questions.service.js';

export const SurvivalEngine = {

  /**
   * Obtiene la siguiente pregunta aleatoria
   * @returns {Object|null}
   */
  async nextQuestion() {
    try {
      const questions = await QuestionService.getRandom(1);
      if (Array.isArray(questions) && questions.length > 0) {
        return questions[0];
      }
    } catch (e) {
      console.error('Error obteniendo pregunta de supervivencia', e);
    }
    return null;
  },

  /**
   * Comprueba si la respuesta es correcta
   * @param {Object} question
   * @param {string} option
   * @returns {boolean}
   */
  isCorrect(question, option) {
    if (!question) return false;

    const correct =
      question.correct_option ||
      question.correct_answer ||
      question.correct ||
      (typeof question.correct_index === 'number'
        ? ['a', 'b', 'c', 'd'][question.correct_index]
        : null);

    return option === correct;
  }

};
