/**
 * app/js/services/access.service.js
 * Servicio encargado de gestionar permisos, límites diarios y bloqueos.
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from '../ui/toast.ui.js';
import { showPremiumModal } from '../ui/modals.ui.js';
import { LIMITS } from '../config.js';


export const AccessService = {

    // Carga los contadores desde LocalStorage
    loadDailyUsage() {
        const today = new Date().toDateString();
        const saved = JSON.parse(localStorage.getItem('per_daily_usage') || '{}');

        if (saved.lastDate !== today) {
            // Nuevo día: Reset
            const freshUsage = { examsCount: 0, topicsCount: 0, simulacrosCount: 0, lastDate: today };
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

        if (state.user.isPremium) {
            container.classList.add('hidden');
        } else {
            container.classList.remove('hidden');
            const examCount = document.getElementById('daily-count');
            const topicCount = document.getElementById('topic-count');
            const simCount = document.getElementById('sim-count');
            
            if(examCount) examCount.textContent = state.usage.examsCount;
            if(topicCount) topicCount.textContent = state.usage.topicsCount;
            if(simCount) simCount.textContent = state.usage.simulacrosCount;
        }
    },

    // El Portero: Verifica si puede pasar
    canPerformAction(type) {
        if (state.user.isPremium) return true;

        this.loadDailyUsage(); // Aseguramos datos frescos

        const limits = {
            exam: { count: state.usage.examsCount, limit: LIMITS.FREE.EXAMS_DAILY, name: 'exámenes' },
            topic: { count: state.usage.topicsCount, limit: LIMITS.FREE.TOPICS_DAILY, name: 'temas' },
            simulacro: { count: state.usage.simulacrosCount, limit: LIMITS.FREE.SIMULACROS_DAILY, name: 'simulacros' }
        };

        if (limits[type]) {
            if (limits[type].count >= limits[type].limit) {
                showToast(`Límite diario alcanzado (${limits[type].limit} ${limits[type].name}). Hazte PRO.`, 'warning');
                showPremiumModal();
                return false;
            }
        }

        if (type === 'survival' || type === 'diagnostic') {
            showToast("Función exclusiva para usuarios PRO", 'info');
            showPremiumModal();
            return false;
        }

        return true;
    },

    // Cobra una vida
    incrementActionUsage(type) {
        if (state.user.isPremium) return;

        let newUsage = { ...state.usage };
        
        if (type === 'exam') newUsage.examsCount++;
        if (type === 'topic') newUsage.topicsCount++;
        if (type === 'simulacro') newUsage.simulacrosCount++;
        
        mutations.setUsage(newUsage);
        this.saveDailyUsage();
    },

    // Ejecuta una acción protegida (Wrapper)
    async executeProtectedAction(type, actionCallback) {
        if (!this.canPerformAction(type)) return;

        try {
            await actionCallback();
            // Cobramos la vida AL FINAL, solo si no hubo error
            this.incrementActionUsage(type);
        } catch (error) {
            console.error(`Error en acción protegida (${type}):`, error);
            showToast("Hubo un error al iniciar la actividad", "error");
        }
    }
};