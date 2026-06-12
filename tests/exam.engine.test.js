/**
 * tests/exam.engine.test.js
 * Tests para el motor de exámenes
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ExamEngine, extractFailures } from '../js/core/exam.engine.js';

describe('ExamEngine', () => {
  let mockExamData;
  let mockAnswers;

  beforeEach(() => {
    // Mock de datos de examen PER (45 preguntas)
    mockExamData = {
      title: 'Test PER 2024',
      region: 'Madrid',
      year: 2024,
      licenseType: 'PER',
      questions: Array.from({ length: 45 }, (_, i) => ({
        id: i + 1,
        question: `Pregunta ${i + 1}`,
        options: ['a', 'b', 'c', 'd'],
        correct_answer: 'a',
        topic: i < 4 ? 'Nomenclatura náutica' : 'Otro',
        explanation: 'Explicación de prueba',
        topic_number: Math.floor(i / 4) + 1
      }))
    };

    // Usuario responde todo correctamente
    mockAnswers = {};
    for (let i = 0; i < 45; i++) {
      mockAnswers[i] = 'a';
    }
  });

  describe('calculateScore', () => {
    it('debería calcular puntaje perfecto correctamente', () => {
      const result = ExamEngine.calculateScore(mockExamData, mockAnswers);

      expect(result.correctCount).toBe(45);
      expect(result.score).toBe(100);
      expect(result.passed).toBe(true);
    });

    it('debería calcular puntaje con algunos fallos', () => {
      // Fallar 10 preguntas
      for (let i = 0; i < 10; i++) {
        mockAnswers[i] = 'b'; // Respuesta incorrecta
      }

      const result = ExamEngine.calculateScore(mockExamData, mockAnswers);

      expect(result.correctCount).toBe(35);
      expect(result.passed).toBe(true); // 35 > 32 (mínimo PER)
    });

    it('debería suspender con menos del mínimo requerido', () => {
      // Solo responder correctamente 30 (menos que 32 mínimo)
      for (let i = 30; i < 45; i++) {
        mockAnswers[i] = 'b'; // Respuestas incorrectas
      }

      const result = ExamEngine.calculateScore(mockExamData, mockAnswers);

      expect(result.correctCount).toBe(30);
      expect(result.passed).toBe(false);
    });

    it('debería detectar preguntas sin responder', () => {
      delete mockAnswers[10];
      delete mockAnswers[20];

      const result = ExamEngine.calculateScore(mockExamData, mockAnswers);

      expect(result.unansweredCount).toBe(2);
    });
  });

  describe('checkCriticalTopics', () => {
    it('debería aprobar temas críticos con suficientes aciertos', () => {
      const result = ExamEngine.calculateScore(mockExamData, mockAnswers);

      expect(result.criticalTopicResults).toBeDefined();

      // Balizamiento (preguntas 13-17, necesita 3/5)
      const balizamiento = result.criticalTopicResults.find(t => t.name === 'Balizamiento');
      expect(balizamiento.passed).toBe(true);
    });

    it('debería suspender si falla temas críticos', () => {
      // Fallar todas las preguntas de RIPA (18-27, necesita 5/10)
      for (let i = 17; i < 27; i++) {
        mockAnswers[i] = 'b'; // Todas incorrectas
      }

      const result = ExamEngine.calculateScore(mockExamData, mockAnswers);

      expect(result.passed).toBe(false);

      const ripa = result.criticalTopicResults.find(t => t.name === 'Reglamento (RIPA)');
      expect(ripa.passed).toBe(false);
      expect(ripa.correct).toBe(0);
    });
  });

  describe('extractFailures', () => {
    it('debería extraer preguntas falladas correctamente', () => {
      mockAnswers[5] = 'b'; // Fallo
      mockAnswers[10] = 'c'; // Fallo
      mockAnswers[15] = null; // Sin respuesta

      const failures = extractFailures(mockExamData, mockAnswers);

      expect(failures).toHaveLength(2); // Solo las falladas (no las sin respuesta)
      expect(failures[0].question_id).toBe(mockExamData.questions[5].id);
      expect(failures[1].question_id).toBe(mockExamData.questions[10].id);
    });

    it('debería incluir datos completos de cada fallo', () => {
      mockAnswers[0] = 'b';

      const failures = extractFailures(mockExamData, mockAnswers);

      expect(failures[0]).toMatchObject({
        question_id: expect.any(Number),
        user_answer: 'b',
        correct_answer: 'a',
        topic: expect.any(String)
      });
    });
  });

  describe('validateExamData', () => {
    it('debería validar datos de examen correctos', () => {
      const isValid = ExamEngine.validateExamData(mockExamData);
      expect(isValid).toBe(true);
    });

    it('debería rechazar examen sin preguntas', () => {
      mockExamData.questions = [];
      const isValid = ExamEngine.validateExamData(mockExamData);
      expect(isValid).toBe(false);
    });

    it('debería rechazar examen con cantidad incorrecta de preguntas', () => {
      mockExamData.questions = mockExamData.questions.slice(0, 20); // Solo 20 en lugar de 45
      const isValid = ExamEngine.validateExamData(mockExamData);
      expect(isValid).toBe(false);
    });
  });
});
