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
        totalQuestions: 20,
        passingScore: 13,
        passingPercentage: 0.65,
        timeLimit: 40 * 60,
        color: '#10b981',
        icon: '⛵',
        topics: [
            { id: 1, name: 'Nomenclatura náutica', start: 1, end: 5 },
            { id: 2, name: 'Elementos de amarre', start: 6, end: 8 },
            { id: 3, name: 'Seguridad', start: 9, end: 12 },
            { id: 4, name: 'Legislación', start: 13, end: 14 },
            { id: 5, name: 'Balizamiento', start: 15, end: 17 },
            { id: 6, name: 'Reglamento básico', start: 18, end: 20 }
        ],
        criticalTopics: [],
        enabled: false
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
        totalQuestions: 48,
        passingScore: 33,
        passingPercentage: 0.6875,
        timeLimit: 120 * 60,
        color: '#8b5cf6',
        icon: '⛴️',
        topics: [
            { id: 1, name: 'Seguridad y Legislación', start: 1, end: 5 },
            { id: 2, name: 'Navegación', start: 6, end: 20 }
        ],
        criticalTopics: [
            {
                name: 'Navegación',
                topicId: 2,
                questionRange: [6, 20],
                minCorrect: 10,
                total: 15
            }
        ],
        enabled: false
    },

    CY: {
        id: 'CY',
        name: 'Capitán de Yate',
        shortName: 'CY',
        description: 'Navegación sin límite de distancia',
        totalQuestions: 48,
        passingScore: 33,
        passingPercentage: 0.6875,
        timeLimit: 120 * 60,
        color: '#ef4444',
        icon: '🛳️',
        topics: [
            { id: 1, name: 'Navegación avanzada', start: 1, end: 15 }
        ],
        criticalTopics: [],
        enabled: false
    }
};

export function getLicenseConfig(licenseType) {
    return LICENSE_CONFIGS[licenseType] || LICENSE_CONFIGS.PER;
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