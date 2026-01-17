/**
 * js/config.js
 * Configuración global de la aplicación.
 * Centraliza reglas de negocio, límites y estructura del examen.
 */

export const APP_CONFIG = {
    NAME: "Simulador PER Nacional Pro",
    DESCRIPTION: "Plataforma de entrenamiento con preguntas reales de exámenes oficiales, con corrección y análisis real.",
    VERSION: "1.3.0"
};

export const LIMITS = {
    FREE: {
        EXAMS_DAILY: 2,
        TOPICS_DAILY: 5,
        SIMULACROS_DAILY: 5,
        SURVIVAL_DAILY: 2
    }
};

export const PER_STRUCTURE = [
    { name: "Nomenclatura náutica", start: 1, end: 4 },
    { name: "Elementos de amarre y fondeo", start: 5, end: 6 },
    { name: "Seguridad", start: 7, end: 10 },
    { name: "Legislación", start: 11, end: 12 },
    { name: "Balizamiento", start: 13, end: 17, min: 3, isKiller: true },
    { name: "Reglamento (RIPA)", start: 18, end: 27, min: 5, isKiller: true },
    { name: "Maniobra", start: 28, end: 29 },
    { name: "Emergencias en el mar", start: 30, end: 32 },
    { name: "Meteorología", start: 33, end: 36 },
    { name: "Teoría de la navegación", start: 37, end: 41 },
    { name: "Carta de navegación", start: 42, end: 45 }
];

export const PER_TOPICS = PER_STRUCTURE.map(t => t.name);

export const FEATURES = {
    SURVIVAL: true,
    DIAGNOSTIC: true,
    STUDY_MODE: true
};