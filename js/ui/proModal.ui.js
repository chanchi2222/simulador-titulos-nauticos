/**
 * js/ui/proModal.ui.js
 * Gestiona el modal de "Función Bloqueada" (Upselling contextual).
 */
import { showPremiumModal } from './modals.ui.js';
import { track } from '../utils/analytics.js';

export const ProModalUI = {
    /**
     * Muestra el modal configurado para una feature específica
     * @param {string} featureKey - Clave de la funcionalidad (ej: "simulacro", "limit_reached")
     */
    show(featureKey) {
        const modal = document.getElementById('feature-locked-modal');
        if (!modal) return;

        // 📈 Cada vez que se topa con el muro PRO
        track('pro_wall_shown', { feature: featureKey || 'unknown' });

        const content = this.getContent(featureKey);
        
        const titleEl = document.getElementById('locked-feature-title');
        const contextEl = document.getElementById('locked-feature-context');
        const benefitsEl = document.getElementById('locked-feature-benefits');

        if (titleEl) titleEl.textContent = content.title;
        if (contextEl) contextEl.innerHTML = content.context;
        
        if (benefitsEl) {
            benefitsEl.innerHTML = content.benefits.map(b => 
                `<li class="flex items-start gap-3 text-sm text-slate-700 font-medium"><span class="text-green-500 font-bold">✔</span> ${b}</li>`
            ).join('');
        }

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    },

    hide() {
        const modal = document.getElementById('feature-locked-modal');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    },

    getContent(key) {
        const variants = {
            'simulacro': {
                title: "Simula el examen real",
                context: "Este simulacro reproduce exactamente las condiciones del examen oficial.",
                benefits: ["Tiempo real", "Sin interrupciones", "Resultado completo"]
            },
            'diagnostic': {
                title: "Conoce tus puntos débiles",
                context: "Con Pro verás en qué temas fallas y cómo mejorar antes del examen.",
                benefits: ["% por tema", "Evolución real", "Repetición de fallos"]
            },
            'limit_reached': {
                title: "Entrena sin límites",
                context: "Has alcanzado el límite diario del modo Free.",
                benefits: ["Sesiones ilimitadas", "Ritmo real de examen", "Mejor progresión"]
            },
            'survival': {
                title: "Modo Supervivencia",
                context: "Pon a prueba tu resistencia con preguntas infinitas.",
                benefits: ["Sin límite de preguntas", "Ranking global", "Entrenamiento intensivo"]
            },
            'smart_repetition': {
                title: "No estudies más, estudia mejor",
                context: "Has intentado acceder a la <strong>Repetición Inteligente</strong>.",
                benefits: ["Algoritmo de memoria espaciada", "Prioriza lo que vas a olvidar", "Optimiza tu tiempo de estudio"]
            },
            'weak_blocks': {
                title: "Convierte fallos en aciertos",
                context: "Has intentado entrenar tus <strong>Bloques Débiles</strong>.",
                benefits: ["Foco exclusivo en tus fallos", "Preguntas de alta dificultad", "Refuerzo de temas críticos"]
            },
            'time_trial': {
                title: "Entrena bajo presión real",
                context: "Has intentado activar el <strong>Modo Contrarreloj</strong>.",
                benefits: ["Simulación de estrés de examen", "Control de tiempo por pregunta", "Mejora tu velocidad de decisión"]
            },
            'real_penalty': {
                title: "Juega con las reglas reales",
                context: "Has intentado activar la <strong>Penalización Real</strong>.",
                benefits: ["Simula la resta de puntos oficial", "Aprende cuándo arriesgar", "Cálculo exacto de nota"]
            },
            'quick_decision': {
                title: "Agilidad mental para el examen",
                context: "Has intentado acceder al modo <strong>Decisión Rápida</strong>.",
                benefits: ["Entrena preguntas trampa", "Mejora tu lectura rápida", "Ideal para la última semana"]
            },
            'approval_prediction': {
                title: "Conoce tus probabilidades",
                context: "Has intentado ver tu <strong>Predicción de Aprobado</strong>.",
                benefits: ["Análisis de estabilidad", "Proyección basada en datos", "Confianza para el día D"]
            },
            'pdf_report': {
                title: "Tu progreso en papel",
                context: "Has intentado descargar el <strong>Informe Pro</strong>.",
                benefits: ["Desglose detallado por temas", "Gráficas de evolución", "Ideal para academias o repaso"]
            },
            'error_analysis': {
                title: "Entiende por qué fallas",
                context: "Has intentado ver el <strong>Análisis de Errores</strong>.",
                benefits: ["Explicación detallada del fallo", "Detección de trampas", "Patrones de error recurrentes"]
            },
            'last_week': {
                title: "Estás en la recta final",
                context: "Has intentado activar el <strong>Modo Última Semana</strong>.",
                benefits: ["Alta concentración de preguntas trampa", "Foco en temas eliminatorios", "Mayor presión de tiempo"]
            },
            'vip_review': {
                title: "⭐ Repaso VIP",
                context: "Has intentado acceder a tu lista de <strong>preguntas favoritas</strong>.",
                benefits: [
                    "Concentra tu estudio en lo que más te cuesta", 
                    "Crea repasos personalizados", 
                    "Asegura conceptos clave"
                ]
            },
            'national_mix': {
                title: "🇪🇸 Mix Nacional",
                context: "Has intentado acceder al <strong>Mix Nacional</strong>, un examen con preguntas de todas las comunidades.",
                benefits: ["Visión global del examen", "Detecta patrones entre regiones", "Ideal para preparación final"]
            }
            ,
            'topic_extended': {
                title: "Entrenamiento a fondo",
                context: "Has intentado iniciar una práctica con <strong>más de 15 preguntas</strong>.",
                benefits: [
                    "Sesiones más largas para un estudio profundo", "Simula bloques de examen más realistas", "Sin límites en la cantidad de preguntas"
                ]
            },
            'simulacro_extended': {
                title: "Simulacros de Examen Reales",
                context: "Has intentado iniciar un simulacro con <strong>más de 15 preguntas</strong>.",
                benefits: [
                    "Practica con la duración y formato del examen oficial",
                    "Mide tu resistencia y gestión del tiempo",
                    "Obtén una evaluación más precisa de tu nivel"
                ]
            }
        };

        // Mapeo de límites específicos a la variante genérica de límite
        if (key === 'exam_limit' || key === 'topic_limit' || key === 'simulacro_limit') {
            return variants['limit_reached'];
        }
        
        // Fallback por defecto
        return variants[key] || {
            title: "Prepárate como en el examen real",
            context: `Has intentado acceder a <strong>Función Pro</strong>.`,
            benefits: [
                "Entrenamiento sin límites",
                "Simulacros reales cronometrados",
                "Revisión de fallos y estadísticas",
                "Evolución real por temas"
            ]
        };
    }
};

export function goProFromLock() {
    ProModalUI.hide();
    showPremiumModal();
}

export function closeLockedModal() {
    ProModalUI.hide();
}