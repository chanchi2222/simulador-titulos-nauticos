/**
 * tests/exam.engine.test.js
 * Tests para el motor de exámenes
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ExamEngine, extractFailures, getCorrectOption } from '../js/core/exam.engine.js';

// El engine lee state.exam.licenseType — lo mockeamos
vi.mock('../js/state.js', () => ({
  state: {
    exam: { licenseType: 'PER' }
  }
}));

// Genera un array de N preguntas con correct_answer = 'a'
function makeQuestions(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    question_text: `Pregunta ${i + 1}`,
    options: ['Opción A', 'Opción B', 'Opción C', 'Opción D'],
    correct_answer: 'a',
    module: 'General',
  }));
}

// Respuestas todas correctas
function allCorrect(n) {
  return Object.fromEntries(Array.from({ length: n }, (_, i) => [i, 'a']));
}

describe('getCorrectOption', () => {
  it('lee correct_answer', () => {
    expect(getCorrectOption({ correct_answer: 'b' })).toBe('b');
  });

  it('lee correct_option con prioridad sobre correct_answer', () => {
    expect(getCorrectOption({ correct_option: 'c', correct_answer: 'a' })).toBe('c');
  });

  it('convierte correct_index a letra', () => {
    expect(getCorrectOption({ correct_index: 2 })).toBe('c');
  });

  it('devuelve null/falsy para pregunta vacía', () => {
    expect(getCorrectOption(null)).toBeNull();
    expect(getCorrectOption({})).toBeFalsy();
  });
});

describe('ExamEngine.calculateResults', () => {
  it('puntaje perfecto: 45/45 aprueba', () => {
    const questions = makeQuestions(45);
    const answers = allCorrect(45);
    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.score).toBe(45);
    expect(result.total).toBe(45);
    expect(result.isPass).toBe(true);
    expect(result.reasons).toHaveLength(0);
  });

  it('suspende con nota insuficiente (< 32 para PER)', () => {
    const questions = makeQuestions(45);
    const answers = allCorrect(45);
    // Fallar las últimas 15 → 30 aciertos
    for (let i = 30; i < 45; i++) answers[i] = 'b';

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.score).toBe(30);
    expect(result.isPass).toBe(false);
    expect(result.reasons.some(r => r.includes('Nota insuficiente'))).toBe(true);
  });

  it('aprueba con exactamente el mínimo (32 para PER)', () => {
    const questions = makeQuestions(45);
    const answers = allCorrect(45);
    // Fallar 13 → 32 aciertos
    for (let i = 32; i < 45; i++) answers[i] = 'b';

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.score).toBe(32);
    expect(result.isPass).toBe(true);
  });

  it('suspende por tema crítico RIPA aunque la nota sea suficiente', () => {
    const questions = makeQuestions(45);
    const answers = allCorrect(45);
    // RIPA = preguntas 18-27 (índices 17-26), necesita ≥5
    // Fallar todas las de RIPA → 0/10 en RIPA → suspende el tema
    for (let i = 17; i < 27; i++) answers[i] = 'b';

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.isPass).toBe(false);
    expect(result.reasons.some(r => r.toLowerCase().includes('ripa') || r.toLowerCase().includes('reglamento'))).toBe(true);
  });

  it('devuelve topicStats con contadores correctos', () => {
    const questions = makeQuestions(45);
    const answers = allCorrect(45);

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.topicStats).toBeDefined();
    const totalFromStats = Object.values(result.topicStats).reduce((s, t) => s + t.total, 0);
    expect(totalFromStats).toBe(45);
  });

  it('preguntas sin responder no cuentan como acierto', () => {
    const questions = makeQuestions(45);
    const answers = allCorrect(45);
    delete answers[0];
    delete answers[1];

    const result = ExamEngine.calculateResults(questions, answers);
    expect(result.score).toBe(43);
  });

  it('escala la nota en tests de práctica cortos (10 preguntas)', () => {
    const questions = makeQuestions(10);
    const answers = allCorrect(10);
    answers[8] = 'b'; // 8/10 = 80% >= 71,1%
    answers[9] = 'b';

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.score).toBe(8);
    expect(result.passMark).toBe(8);
    expect(result.isFullLength).toBe(false);
    expect(result.isPass).toBe(true);
  });

  it('suspende un test corto solo si baja del porcentaje del título', () => {
    const questions = makeQuestions(10);
    const answers = allCorrect(10);
    for (let i = 7; i < 10; i++) answers[i] = 'b'; // 7/10 = 70% < 71,1%

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.passMark).toBe(8);
    expect(result.isPass).toBe(false);
    expect(result.reasons.some(r => r.includes('Nota insuficiente'))).toBe(true);
  });

  it('no aplica temas eliminatorios fuera de la estructura oficial', () => {
    const questions = makeQuestions(10);
    const answers = allCorrect(10);

    const result = ExamEngine.calculateResults(questions, answers);

    expect(result.isFullLength).toBe(false);
    expect(result.reasons).toHaveLength(0);
  });
});

describe('extractFailures', () => {
  it('extrae solo las preguntas falladas', () => {
    const questions = makeQuestions(10);
    const answers = allCorrect(10);
    answers[2] = 'b'; // fallo
    answers[5] = 'c'; // fallo

    const failures = extractFailures(questions, answers);

    expect(failures).toHaveLength(2);
    expect(failures[0].question_id).toBe(questions[2].id);
    expect(failures[1].question_id).toBe(questions[5].id);
  });

  it('no incluye preguntas sin responder', () => {
    const questions = makeQuestions(5);
    const answers = allCorrect(5);
    delete answers[3]; // sin responder

    const failures = extractFailures(questions, answers);
    expect(failures).toHaveLength(0);
  });

  it('incluye correct en cada fallo', () => {
    const questions = makeQuestions(3);
    const answers = { 0: 'b', 1: 'a', 2: 'a' };

    const failures = extractFailures(questions, answers);

    expect(failures).toHaveLength(1);
    expect(failures[0].correct).toBe('a');
    expect(failures[0].selected).toBe('b');
  });
});
