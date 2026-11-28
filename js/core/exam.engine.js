/**
 * js/core/exam.engine.js
 * EL CEREBRO: Lógica pura para exámenes náuticos.
 * Ahora soporta múltiples licencias (PNB, PER, PY, CY) con validación dinámica.
 */

import { PER_STRUCTURE, getLicenseConfig } from '../config.js';
import { state } from '../state.js';

export { PER_STRUCTURE };

export function extractFailures(questions = [], userAnswers = {}) {
    const failures = [];

    questions.forEach((q, index) => {
        // 1️⃣ Averiguamos la respuesta correcta
        const correct = getCorrectOption(q);

        // 2️⃣ Respuesta del usuario
        const user = userAnswers[index];

        // 3️⃣ Si respondió y está mal → es un fallo
        if (user && user !== correct) {
            failures.push({
                question_id: q.id || `${q.exam_id || 'local'}-${index}`,
                topic: q.module_name || q.topic || q.modulo || 'General',
                selected: user,
                correct: correct
            });
        }
    });

    return failures;
}


export function getCorrectOption(question) {
    if (!question) return null;

    // La BD almacena correct_index (0=a, 1=b, 2=c, 3=d) — es el campo canónico
    if (typeof question.correct_index === 'number') {
        return ['a', 'b', 'c', 'd'][question.correct_index] ?? null;
    }

    // Fallbacks para datos legacy o tests con otros formatos
    return question.correct_option || question.correct_answer || question.answer || question.correct || null;
}

// Alias interno para uso dentro de este módulo
const _getCorrectOption = getCorrectOption;

export const ExamEngine = {
    
    submitAnswer(question, selectedOption) {
        const correctOption = _getCorrectOption(question);
        return {
            selectedOption,
            correctOption,
            isCorrect: (selectedOption === correctOption)
        };
    },

    calculateResults(questions = [], userAnswers = {}) {
        let score = 0;
        let reasons = [];
        let isPass = true;

        // Obtener configuración de la licencia actual
        const licenseType = state.exam?.licenseType || 'PER';
        const config = getLicenseConfig(licenseType);

        // 1. Inicializar contadores por tema usando configuración dinámica
        const topicStats = {};
        config.topics.forEach(t => {
            topicStats[t.name] = {
                correct: 0,
                total: 0,
                min: 0,
                isKiller: false
            };
        });

        // Marcar temas críticos
        config.criticalTopics?.forEach(ct => {
            const topic = config.topics.find(t => t.id === ct.topicId);
            if (topic && topicStats[topic.name]) {
                topicStats[topic.name].min = ct.minCorrect;
                topicStats[topic.name].isKiller = true;
            }
        });

        // 2. Recorrer todas las preguntas
        questions.forEach((q, idx) => {
            const questionNum = idx + 1;
            const correctOpt = _getCorrectOption(q);
            const isCorrect = userAnswers[idx] === correctOpt;

            if (isCorrect) score++;

            // Detectar tema según el índice usando config de licencia
            const topicRule = config.topics.find(t => questionNum >= t.start && questionNum <= t.end);
            if (topicRule && topicStats[topicRule.name]) {
                topicStats[topicRule.name].total++;
                if (isCorrect) topicStats[topicRule.name].correct++;
            }
        });

        // Un examen oficial tiene exactamente la longitud del título.
        // En prácticas (10 preguntas, un tema, repaso...) la nota se escala
        // proporcionalmente; si no, cualquier test corto sería "NO APTO".
        const isFullLength = questions.length >= config.totalQuestions;
        const usageType = state.exam?.usageType;
        // Los temas eliminatorios solo se evalúan en el examen oficial real,
        // no en un simulacro aleatorio (las preguntas no ocupan su posición).
        const isOfficialExam = isFullLength && (usageType === undefined || usageType === 'exam');

        // 3. Validar condiciones eliminatorias (temas críticos).
        // Solo tienen sentido cuando el test tiene la estructura oficial completa.
        if (isOfficialExam) {
            Object.entries(topicStats).forEach(([name, stat]) => {
                if (stat.isKiller && stat.total > 0) {
                    if (stat.correct < stat.min) {
                        isPass = false;
                        reasons.push(`Has fallado en ${name} (${stat.correct}/${stat.total} aciertos. Mínimo necesario: ${stat.min}).`);
                    }
                }
            });
        }

        // 4. Validar puntuación global usando configuración de licencia
        const passMark = isFullLength
            ? config.passingScore
            : Math.ceil(questions.length * config.passingPercentage);

        if (score < passMark) {
            isPass = false;
            reasons.push(`Nota insuficiente (${score}/${questions.length}). Necesitas ${passMark}.`);
        }

        return {
            score,
            total: questions.length,
            isPass,
            reasons,
            topicStats,
            licenseType,
            passMark,
            isFullLength,
            isOfficialExam
        };
    }
};