/**
 * app/js/services/access.service.js
 * Servicio encargado de gestionar permisos, límites diarios y bloqueos.
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from '../ui/toast.ui.js';
import { showPremiumModal } from '../ui/modals.ui.js';
import { ProModalUI } from '../ui/proModal.ui.js';
import { LIMITS } from '../config.js';

// Lista maestra de funcionalidades exclusivas PRO
const PRO_ONLY_FEATURES = [
    'diagnostic',
    'smart_repetition',   // 1. Repetición inteligente
    'weak_blocks',        // 2. Bloques débiles
    'time_trial',         // 3. Entrenamiento por tiempo
    'real_penalty',       // 4. Penalización real
    'quick_decision',     // 5. Decisión rápida
    'approval_prediction',// 6. Predicción de aprobado
    'pdf_report',         // 10. Informe PDF
    'historical_sim',     // 11. Simulacros históricos
    'last_week',          // 12. Modo Última Semana
    'error_analysis',     // 13. Análisis de errores
    'vip_review',         // Repaso de preguntas guardadas
    'national_mix'        // Simulacro con preguntas de toda España
];

export const AccessService = {

    // Carga los contadores desde LocalStorage
    loadDailyUsage() {
        const today = new Date().toDateString();
        const saved = JSON.parse(localStorage.getItem('per_daily_usage') || '{}');

        if (saved.lastDate !== today) {
            // Nuevo día: Reset
            const freshUsage = { examsCount: 0, topicsCount: 0, simulacrosCount: 0, survivalCount: 0, lastDate: today };
            mutations.setUsage(freshUsage);
            this.saveDailyUsage();
        } else {
            mutations.setUsage(saved);
        }
        this.updateDailyLimitUI();
    },

    // Guarda en LocalStorage
    saveDailyUsage() {
        localStorage.setItem('per_daily_usage', JSON.stringify(state.usage));
        this.updateDailyLimitUI();
    },

    // Actualiza la barrita naranja del header
    updateDailyLimitUI() {
        const container = document.getElementById('daily-limit-status');
        if (!container) return;

        if (state.user.isPremium || state.user.isTrialActive) {
            container.classList.add('hidden');
        } else {
            container.classList.remove('hidden');
            const examCount = document.getElementById('daily-count');
            const topicCount = document.getElementById('topic-count');
            const simCount = document.getElementById('sim-count');
            const survivalCount = document.getElementById('survival-count-display');
            
            if(examCount) examCount.textContent = state.usage.examsCount;
            if(topicCount) topicCount.textContent = state.usage.topicsCount;
            if(simCount) simCount.textContent = state.usage.simulacrosCount;
            if(survivalCount) survivalCount.textContent = state.usage.survivalCount || 0;
        }
    },

    /**
     * El Portero: Verifica si el usuario puede realizar una acción.
     * No muestra UI, solo devuelve true/false.
     * @param {string} type - 'exam', 'topic', 'simulacro', 'survival', etc.
     * @returns {boolean}
     */
    _canPerformAction(type) {
        if (state.user.isPremium || state.user.isTrialActive) return true;

        this.loadDailyUsage(); // Aseguramos datos frescos

        const limits = this._getLimits();

        if (limits[type]) {
            if (limits[type].count >= limits[type].limit) {
                // No muestra UI, solo devuelve el estado
                return false;
            }
        }

        if (PRO_ONLY_FEATURES.includes(type)) {
            return false;
        }

        return true;
    },

    /**
     * Incrementa el contador de uso para un tipo de acción.
     * @param {string} type - 'exam', 'topic', 'simulacro'
     */
    incrementActionUsage(type) {
        if (state.user.isPremium || state.user.isTrialActive) return;

        let newUsage = { ...state.usage };
        
        if (type === 'exam') newUsage.examsCount++;
        if (type === 'topic') newUsage.topicsCount++;
        if (type === 'simulacro') newUsage.simulacrosCount++;
        if (type === 'survival') newUsage.survivalCount = (newUsage.survivalCount || 0) + 1;
        
        mutations.setUsage(newUsage);
        this.saveDailyUsage();
    },

    /**
     * Método principal para ejecutar acciones.
     * Se encarga de verificar permisos y límites, y de mostrar el modal Pro si es necesario.
     * @param {string} type - La clave de la acción (ej: 'exam', 'survival').
     * @param {Function} actionCallback - La función a ejecutar si el usuario tiene permiso.
     */
    async executeProtectedAction(type, actionCallback) {
        if (this._canPerformAction(type)) {
            try {
                await actionCallback();
                // Cobramos la "vida" solo si la acción se completó con éxito
                this.incrementActionUsage(type);
            } catch (error) {
                console.error(`Error en acción protegida (${type}):`, error);
                showToast("Hubo un error al iniciar la actividad", "error");
            }
        } else {
            // Si no puede, mostramos el modal correspondiente
            const limits = this._getLimits();
            if (limits[type] && limits[type].count >= limits[type].limit) {
                ProModalUI.show(`${type}_limit`);
            } else if (PRO_ONLY_FEATURES.includes(type)) {
                ProModalUI.show(type);
            } else {
                // Fallback genérico
                showPremiumModal();
            }
        }
    },

    /**
     * Helper interno para obtener los límites actuales.
     * @returns {object}
     */
    _getLimits() {
        return {
            exam: { count: state.usage.examsCount, limit: LIMITS.FREE.EXAMS_DAILY, name: 'exámenes' },
            topic: { count: state.usage.topicsCount, limit: LIMITS.FREE.TOPICS_DAILY, name: 'temas' },
            simulacro: { count: state.usage.simulacrosCount, limit: LIMITS.FREE.SIMULACROS_DAILY, name: 'simulacros' },
            survival: { count: state.usage.survivalCount || 0, limit: LIMITS.FREE.SURVIVAL_DAILY, name: 'supervivencia' }
        };
    }
};