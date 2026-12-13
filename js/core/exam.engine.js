/**
 * js/core/exam.engine.js
 * EL CEREBRO: Lógica pura para exámenes náuticos.
 * Ahora soporta múltiples licencias (PNB, PER, PY, CY) con validación dinámica.
 */

import { PER_STRUCTURE, getLicenseConfig } from '../config.js';
import { state } from '../state.js';

export { PER_STRUCTURE };

/**
 * Devuelve true solo si la pregunta está anulada OFICIALMENTE.
 *
 * Señal canónica: correct_index === -1 (entero centinela, único valor de tipo
 * number que no es índice válido 0..3).
 *
 * Distingue los cuatro estados posibles:
 *   ci === -1          → ANULADA OFICIALMENTE  (esta función devuelve true)
 *   ci ∈ {0,1,2,3}    → respuesta normal       (devuelve false)
 *   ci === null        → respuesta desconocida  (devuelve false — datos incompletos)
 *   ci === undefined   → campo ausente legacy   (devuelve false — datos incompletos)
 *
 * Usar SIEMPRE esta función para identificar anuladas; no usar correctOpt===null
 * porque ci=null y ci=-1 producen el mismo correctOpt=null y no son distinguibles
 * por ese camino.
 *
 * Fundamento normativo: Real Decreto 875/2014, Anexo II. «El tribunal adjudicará
 * la puntuación de las preguntas anuladas a todos los aspirantes.»
 * → Una pregunta anulada se trata como CORRECTA PARA TODOS.
 */
export function isOfficiallyAnnulled(question) {
    if (!question) return false;
    return question.correct_index === -1;
}

export function extractFailures(questions = [], userAnswers = {}) {
    const failures = [];

    questions.forEach((q, index) => {
        // 1️⃣ Averiguamos la respuesta correcta
        const correct = getCorrectOption(q);

        // 2️⃣ Respuesta del usuario
        const user = userAnswers[index];

        // 3️⃣ Las preguntas anuladas oficialmente (correct_index === -1) nunca
        //    generan un fallo, independientemente de la respuesta del alumno.
        //    Usamos q.correct_index === -1 directamente, no correctOpt === null,
        //    para no confundir anuladas (ci=-1) con preguntas de respuesta
        //    desconocida (ci=null) o datos incompletos (ci=undefined), que sí
        //    podrían registrar fallos mientras no se resuelvan.
        if (isOfficiallyAnnulled(q)) return;

        // 4️⃣ Si respondió y está mal → es un fallo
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
        //      ↑ ci=-1 → undefined → ?? null
        //      ↑ ci=0..3 → 'a'..'d'
    }

    // Fallbacks para datos legacy o tests con otros formatos
    return question.correct_option || question.correct_answer || question.answer || question.correct || null;
}

// Alias interno para uso dentro de este módulo
const _getCorrectOption = getCorrectOption;

export const ExamEngine = {

    /**
     * Evalúa si la opción elegida es correcta para una pregunta.
     *
     * Preguntas anuladas (ci=-1): isCorrect = true siempre.
     * RD 875/2014: «se adjudicará la puntuación a todos los aspirantes».
     */
    submitAnswer(question, selectedOption) {
        if (isOfficiallyAnnulled(question)) {
            return {
                selectedOption,
                correctOption: null,   // sin respuesta oficial
                isCorrect: true        // siempre acierto (norma: adjudicar a todos)
            };
        }
        const correctOption = _getCorrectOption(question);
        // Guard: selectedOption must be a string ('a','b','c','d').
        // Prevents null === null → true when correctOption is also null
        // (ci=null, VACÍO question) and the caller passes null explicitly.
        // The UI never passes null, but the guard makes the contract explicit.
        return {
            selectedOption,
            correctOption,
            isCorrect: typeof selectedOption === 'string' && (selectedOption === correctOption)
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

            // ── Tratamiento de preguntas anuladas ──────────────────────────────
            // RD 875/2014, Anexo II: «El tribunal adjudicará la puntuación de
            // las preguntas anuladas a todos los aspirantes.»
            // → isCorrect = true para todos, independientemente de la respuesta.
            // → Suma 1 al score Y 1 al topicStats.correct.
            // → El denominador (total) permanece igual: la pregunta sigue en el examen.
            // → El passMark no cambia (ej. 28/40 para PY/CY).
            // → Ningún alumno puede resultar perjudicado por una pregunta anulada.
            // ──────────────────────────────────────────────────────────────────
            const selected = userAnswers[idx];
            // Guard: selected must be a string ('a','b','c','d').
            // Prevents null === null → true when correct_index is null
            // (VACÍO question) and the caller stores null in userAnswers.
            // Mirrors the same guard applied in submitAnswer().
            const isCorrect = isOfficiallyAnnulled(q)
                ? true
                : (typeof selected === 'string' && selected === _getCorrectOption(q));

            if (isCorrect) score++;

            // Detectar tema según el índice usando config de licencia
            const topicRule = config.topics.find(t => questionNum >= t.start && questionNum <= t.end);
            if (topicRule && topicStats[topicRule.name]) {
                topicStats[topicRule.name].total++;
                if (isCorrect) topicStats[topicRule.name].correct++;
            }
        });

        // Un examen oficial tiene exactamente la longitud del título.
        const isFullLength = questions.length >= config.totalQuestions;
        const usageType = state.exam?.usageType;
        const isOfficialExam = isFullLength && (usageType === undefined || usageType === 'exam');

        // 3. Validar condiciones eliminatorias (temas críticos)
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

        // 4. Validar puntuación global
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
