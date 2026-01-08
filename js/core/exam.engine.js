/**
 * js/core/exam.engine.js
 * EL CEREBRO: Lógica pura para el examen PER.
 * Ahora incluye validación de temas eliminatorios (RIPA y Balizamiento).
 */

// Estructura oficial del PER y reglas de aprobado
export const PER_STRUCTURE = [
    { name: "Nomenclatura náutica", start: 1, end: 4 },
    { name: "Elementos de amarre y fondeo", start: 5, end: 6 },
    { name: "Seguridad", start: 7, end: 10 },
    { name: "Legislación", start: 11, end: 12 },
    { name: "Balizamiento", start: 13, end: 17, min: 3, isKiller: true }, // Eliminatorio
    { name: "Reglamento (RIPA)", start: 18, end: 27, min: 5, isKiller: true }, // Eliminatorio
    { name: "Maniobra", start: 28, end: 29 },
    { name: "Emergencias en el mar", start: 30, end: 32 },
    { name: "Meteorología", start: 33, end: 36 },
    { name: "Teoría de la navegación", start: 37, end: 41 },
    { name: "Carta de navegación", start: 42, end: 45 } // (Suele ser el final estándar)
];

export function extractFailures(questions = [], userAnswers = {}) {
    const failures = [];

    questions.forEach((q, index) => {
        // 1️⃣ Averiguamos la respuesta correcta
        let correct =
            q.correct_option ||
            q.correct_answer ||
            q.correct ||
            null;

        if (typeof q.correct_index === 'number') {
            correct = ['a', 'b', 'c', 'd'][q.correct_index];
        }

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


function _getCorrectOption(question) {
    if (!question) return null;
    let correctOpt = question.correct_option || question.correct_answer || question.answer || question.correct;
    if (typeof question.correct_index === 'number') {
        correctOpt = ['a', 'b', 'c', 'd'][question.correct_index];
    }
    return correctOpt;
}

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
        let reasons = []; // Para explicar por qué suspendió
        let isPass = true;
        
        // 1. Contadores por tema (para validar eliminatorios)
        const topicStats = {}; 
        PER_STRUCTURE.forEach(t => topicStats[t.name] = { correct: 0, total: 0, min: t.min, isKiller: t.isKiller });

        // 2. Recorremos todas las preguntas
        questions.forEach((q, idx) => {
            const questionNum = idx + 1;
            const correctOpt = _getCorrectOption(q);
            const isCorrect = userAnswers[idx] === correctOpt;

            if (isCorrect) score++;

            // Detectar tema según el índice (si es un examen oficial ordenado)
            const topicRule = PER_STRUCTURE.find(t => questionNum >= t.start && questionNum <= t.end);
            if (topicRule) {
                topicStats[topicRule.name].total++;
                if (isCorrect) topicStats[topicRule.name].correct++;
            }
        });

        // 3. Validar condiciones eliminatorias (Reglas de Oro del PER)
        Object.entries(topicStats).forEach(([name, stat]) => {
            if (stat.isKiller && stat.total > 0) { // Solo si el examen tenía esas preguntas
                if (stat.correct < stat.min) {
                    isPass = false;
                    reasons.push(`Has fallado en ${name} (${stat.correct}/${stat.total} aciertos. Mínimo necesario: ${stat.min}).`);
                }
            }
        });

        // 4. Validar puntuación global
        const passMark = questions.length === 45 ? 32 : Math.ceil(questions.length * 0.7);
        
        if (score < passMark) {
            isPass = false;
            reasons.push(`Nota insuficiente (${score}/${questions.length}). Necesitas ${passMark}.`);
        }

        return {
            score,
            total: questions.length,
            isPass,
            reasons,
            topicStats // <--- ¡AÑADIDO! Devolvemos las estadísticas detalladas
        };
    }
};