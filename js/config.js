/**
 * js/config.js
 * Configuración global de la aplicación.
 * Centraliza reglas de negocio, límites y estructura del examen.
 */

export const APP_CONFIG = {
    NAME: "Simulador PER Nacional Pro",
    DESCRIPTION: "Plataforma de entrenamiento con preguntas reales de exámenes oficiales, con corrección y análisis real.",
    VERSION: "2.0.0"
};

export const LIMITS = {
    FREE: {
        EXAMS_DAILY: 2,
        TOPICS_DAILY: 5,
        SIMULACROS_DAILY: 5,
        SURVIVAL_DAILY: 2
    }
};

export const LICENSE_TYPES = {
    PNB: 'PNB',
    PER: 'PER',
    PY: 'PY',
    CY: 'CY'
};

export const LICENSE_CONFIGS = {
    PNB: {
        id: 'PNB',
        name: 'PNB - Patrón de Navegación Básica',
        shortName: 'PNB',
        description: 'Navegación hasta 5 millas de la costa',
        totalQuestions: 27,
        passingScore: 17,
        passingPercentage: 0.6296,
        timeLimit: 45 * 60,
        color: '#10b981',
        icon: '⛵',
        topics: [
            { id: 1, name: 'Nomenclatura náutica', start: 1, end: 4 },
            { id: 2, name: 'Elementos de amarre y fondeo', start: 5, end: 6 },
            { id: 3, name: 'Seguridad', start: 7, end: 10 },
            { id: 4, name: 'Legislación', start: 11, end: 12 },
            { id: 5, name: 'Balizamiento', start: 13, end: 17 },
            { id: 6, name: 'Reglamento (RIPA)', start: 18, end: 27 }
        ],
        criticalTopics: [
            {
                name: 'Balizamiento',
                topicId: 5,
                questionRange: [13, 17],
                minCorrect: 3,
                total: 5
            },
            {
                name: 'Reglamento (RIPA)',
                topicId: 6,
                questionRange: [18, 27],
                minCorrect: 5,
                total: 10
            }
        ],
        enabled: true
    },

    PER: {
        id: 'PER',
        name: 'PER - Patrón de Embarcaciones de Recreo',
        shortName: 'PER',
        description: 'Navegación hasta 12 millas de la costa',
        totalQuestions: 45,
        passingScore: 32,
        passingPercentage: 0.711,
        timeLimit: 90 * 60,
        color: '#3b82f6',
        icon: '🚤',
        topics: [
            { id: 1, name: 'Nomenclatura náutica', start: 1, end: 4 },
            { id: 2, name: 'Elementos de amarre y fondeo', start: 5, end: 6 },
            { id: 3, name: 'Seguridad', start: 7, end: 10 },
            { id: 4, name: 'Legislación', start: 11, end: 12 },
            { id: 5, name: 'Balizamiento', start: 13, end: 17 },
            { id: 6, name: 'Reglamento (RIPA)', start: 18, end: 27 },
            { id: 7, name: 'Maniobra', start: 28, end: 29 },
            { id: 8, name: 'Emergencias en el mar', start: 30, end: 32 },
            { id: 9, name: 'Meteorología', start: 33, end: 36 },
            { id: 10, name: 'Teoría de la navegación', start: 37, end: 41 },
            { id: 11, name: 'Carta de navegación', start: 42, end: 45 }
        ],
        criticalTopics: [
            {
                name: 'Balizamiento',
                topicId: 5,
                questionRange: [13, 17],
                minCorrect: 3,
                total: 5
            },
            {
                name: 'Reglamento (RIPA)',
                topicId: 6,
                questionRange: [18, 27],
                minCorrect: 5,
                total: 10
            }
        ],
        enabled: true
    },

    PY: {
        id: 'PY',
        name: 'Patrón de Yate',
        shortName: 'PY',
        description: 'Navegación hasta 150 millas de la costa',
        totalQuestions: 40,
        passingScore: 28,
        passingPercentage: 0.70,
        timeLimit: 120 * 60,
        color: '#8b5cf6',
        icon: '⛴️',
        topics: [
            { id: 1, name: 'Seguridad en la mar', start: 1, end: 10 },
            { id: 2, name: 'Meteorología', start: 11, end: 20 },
            { id: 3, name: 'Teoría de navegación', start: 21, end: 30 },
            { id: 4, name: 'Navegación carta', start: 31, end: 40 }
        ],
        criticalTopics: [
            {
                name: 'Seguridad en la mar',
                topicId: 1,
                questionRange: [1, 10],
                minCorrect: 5,
                total: 10
            },
            {
                name: 'Meteorología',
                topicId: 2,
                questionRange: [11, 20],
                minCorrect: 5,
                total: 10
            },
            {
                name: 'Teoría de navegación',
                topicId: 3,
                questionRange: [21, 30],
                minCorrect: 5,
                total: 10
            },
            {
                name: 'Navegación carta',
                topicId: 4,
                questionRange: [31, 40],
                minCorrect: 7,
                total: 10
            }
        ],
        enabled: true
    },

    CY: {
        id: 'CY',
        name: 'Capitán de Yate',
        shortName: 'CY',
        description: 'Navegación sin límite de distancia',
        totalQuestions: 40,
        passingScore: 28,
        passingPercentage: 0.70,
        timeLimit: 150 * 60,
        color: '#ef4444',
        icon: '🛳️',
        topics: [
            { id: 1, name: 'Teoría de navegación', start: 1, end: 10 },
            { id: 2, name: 'Cálculo de navegación', start: 11, end: 20 },
            { id: 3, name: 'Meteorología', start: 21, end: 30 },
            { id: 4, name: 'Inglés', start: 31, end: 40 }
        ],
        criticalTopics: [
            {
                name: 'Teoría de navegación',
                topicId: 1,
                questionRange: [1, 10],
                minCorrect: 5,
                total: 10
            },
            {
                name: 'Cálculo de navegación',
                topicId: 2,
                questionRange: [11, 20],
                minCorrect: 6,
                total: 10
            },
            {
                name: 'Meteorología',
                topicId: 3,
                questionRange: [21, 30],
                minCorrect: 5,
                total: 10
            },
            {
                name: 'Inglés',
                topicId: 4,
                questionRange: [31, 40],
                minCorrect: 5,
                total: 10
            }
        ],
        enabled: true
    }
};

export function getLicenseConfig(licenseType) {
    return LICENSE_CONFIGS[licenseType] || LICENSE_CONFIGS.PER;
}

export function inferLicenseType(value, fallback = 'PER') {
    const text = String(value || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    if (/\bcapitan(?:\s+de)?\s+yate\b|\bcy\b/.test(text)) return LICENSE_TYPES.CY;
    if (/\bpatron(?:\s+de)?\s+yate\b|\bpy\b/.test(text)) return LICENSE_TYPES.PY;
    if (/\bpatron(?:\s+de)?\s+navegacion\s+basica\b|\bpnb\b/.test(text)) return LICENSE_TYPES.PNB;
    if (/\bper\b|embarcaciones?\s+de\s+recreo/.test(text)) return LICENSE_TYPES.PER;

    return LICENSE_CONFIGS[fallback] ? fallback : LICENSE_TYPES.PER;
}

export function resolveExamLicenseType(exam = {}) {
    // Leer license_type (enum) primero, luego license (texto libre legacy)
    const explicit = exam.license_type || exam.licenseType || exam.license;
    const inferred = inferLicenseType(`${exam.title || ''} ${exam.shortName || ''} ${exam.license || ''}`, explicit || 'PER');

    if (!explicit || explicit === 'PER') {
        return inferred;
    }

    return LICENSE_CONFIGS[explicit] ? explicit : inferred;
}

export function getTopics(licenseType) {
    const config = getLicenseConfig(licenseType);
    return config.topics.map(t => t.name);
}

export const PER_STRUCTURE = LICENSE_CONFIGS.PER.topics;
export const PER_TOPICS = getTopics('PER');

export const FEATURES = {
    SURVIVAL: true,
    DIAGNOSTIC: true,
    STUDY_MODE: true
};
