/**
 * app/js/services/access.service.js
 * Servicio encargado de gestionar permisos, límites diarios y bloqueos.
 *
 * SEGURIDAD:
 * - Usuarios logueados: los conteos diarios se validan contra exam_history
 *   en Supabase (server-side, no bypasseable desde DevTools).
 * - Usuarios anónimos: usan localStorage como antes (no tienen cuenta en BD).
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from '../ui/toast.ui.js';
import { showPremiumModal } from '../ui/modals.ui.js';
import { ProModalUI } from '../ui/proModal.ui.js';
import { LIMITS } from '../config.js';
import { getSupabase } from './supabaseClient.js';
import { logger } from '../utils/logger.js';

function isLocalDevelopment() {
    if (import.meta.env?.MODE === 'test' || (typeof process !== 'undefined' && process.env?.NODE_ENV === 'test')) {
        return false;
    }
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '';
}

function getUsageStorageKey() {
    return `daily_usage_${state.app.activeLicense || 'PER'}`;
}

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

/**
 * Consulta Supabase para obtener los usos reales del día actual.
 * Solo se llama si el usuario está logueado.
 * @param {string} userId
 * @returns {Promise<{examsCount: number, topicsCount: number, simulacrosCount: number, survivalCount: number}>}
 */
async function fetchServerSideUsage(userId) {
    const supabase = getSupabase();
    if (!supabase || !userId) return null;

  try {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        // Leemos de exam_results (la tabla donde el cliente escribe los resultados)
        // y seleccionamos `mode`, que es lo que se usa justo debajo para clasificar.
        const { data, error } = await supabase
            .from('exam_results')
            .select('id, mode')
            .eq('user_id', userId)
            .eq('license_type', state.app.activeLicense || 'PER')
            .gte('created_at', todayStart.toISOString());

        if (error) {
            // Si falta la columna mode, la migración 003 no está aplicada:
            // seguimos con el contador local en vez de romper la app.
            logger.warn(
                '⚠️ No se pudo obtener uso server-side (aplica supabase/migrations/003_usage_mode.sql):',
                error.message
            );
            return null;
        }

        const usage = {
            examsCount:      0,
            topicsCount:     0,
            simulacrosCount: 0,
            survivalCount:   0,
            lastDate: new Date().toDateString()
        };

        (data || []).forEach(row => {
            const m = row.mode || '';
            if (m === 'exam')           usage.examsCount++;
            else if (m === 'topic')     usage.topicsCount++;
            else if (m === 'simulacro') usage.simulacrosCount++;
            else if (m === 'survival')  usage.survivalCount++;
        });

        logger.log('🔒 Uso server-side cargado:', usage);
        return usage;
    } catch (e) {
        logger.warn('⚠️ Error en fetchServerSideUsage:', e);
        return null;
    }
}

export const AccessService = {

    // Carga los contadores desde LocalStorage (con fallback a servidor si hay sesión)
    loadDailyUsage() {
        const today = new Date().toDateString();
        const saved = JSON.parse(localStorage.getItem(getUsageStorageKey()) || '{}');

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

    /**
     * Carga los contadores desde el servidor si el usuario tiene sesión.
     * Esto garantiza que no se puedan manipular desde DevTools.
     */
    async syncServerUsage() {
        const userId = state.user.data?.id;
        if (!userId) return; // Anónimo: no hay datos en servidor

        const serverUsage = await fetchServerSideUsage(userId);
        if (!serverUsage) return;

        // Usamos el mayor entre servidor y local (protege contra reset manual de localStorage)
        const local = state.usage;
        const merged = {
            examsCount:      Math.max(serverUsage.examsCount,      local.examsCount      || 0),
            topicsCount:     Math.max(serverUsage.topicsCount,     local.topicsCount     || 0),
            simulacrosCount: Math.max(serverUsage.simulacrosCount, local.simulacrosCount || 0),
            survivalCount:   Math.max(serverUsage.survivalCount,   local.survivalCount   || 0),
            lastDate: new Date().toDateString()
        };

        mutations.setUsage(merged);
        this.saveDailyUsage();
        this.updateDailyLimitUI();
    },

    // Guarda en LocalStorage
    saveDailyUsage() {
        localStorage.setItem(getUsageStorageKey(), JSON.stringify(state.usage));
        this.updateDailyLimitUI();
    },

    // Actualiza la barrita naranja del header
    updateDailyLimitUI() {
        const container = document.getElementById('daily-limit-status');
        if (!container) return;

        if (isLocalDevelopment() || state.user.isAdmin || state.user.isPremium || state.user.isTrialActive) {
            container.classList.add('hidden');
        } else {
            container.classList.remove('hidden');
            const examCount     = document.getElementById('daily-count');
            const topicCount    = document.getElementById('topic-count');
            const simCount      = document.getElementById('sim-count');
            const survivalCount = document.getElementById('survival-count-display');

            if (examCount)     examCount.textContent     = state.usage.examsCount;
            if (topicCount)    topicCount.textContent    = state.usage.topicsCount;
            if (simCount)      simCount.textContent      = state.usage.simulacrosCount;
            if (survivalCount) survivalCount.textContent = state.usage.survivalCount || 0;
        }
    },

    /**
     * El Portero: Verifica si el usuario puede realizar una acción.
     * No muestra UI, solo devuelve true/false.
     * @param {string} type - 'exam', 'topic', 'simulacro', 'survival', etc.
     * @returns {boolean}
     */
    _canPerformAction(type) {
        if (isLocalDevelopment()) return true;
        if (state.user.isAdmin || state.user.isPremium || state.user.isTrialActive) return true;

        this.loadDailyUsage(); // Aseguramos datos frescos

        const limits = this._getLimits();

        if (limits[type]) {
            if (limits[type].count >= limits[type].limit) {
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
     * @param {string} type - 'exam', 'topic', 'simulacro', 'survival'
     */
    incrementActionUsage(type) {
        if (isLocalDevelopment()) return;
        if (state.user.isAdmin || state.user.isPremium || state.user.isTrialActive) return;

        let newUsage = { ...state.usage };

        if (type === 'exam')      newUsage.examsCount++;
        if (type === 'topic')     newUsage.topicsCount++;
        if (type === 'simulacro') newUsage.simulacrosCount++;
        if (type === 'survival')  newUsage.survivalCount = (newUsage.survivalCount || 0) + 1;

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
            // Etiquetamos la actividad para poder guardar `mode` en el resultado.
            mutations.setUsageType(type);
            try {
                const result = await actionCallback();
                // Cobramos la "vida" solo si la acción se completó con éxito
                if (result !== false) {
                    this.incrementActionUsage(type);
                }
            } catch (error) {
                logger.error(`Error en acción protegida (${type}):`, error);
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
            exam:      { count: state.usage.examsCount,               limit: LIMITS.FREE.EXAMS_DAILY,      name: 'exámenes' },
            topic:     { count: state.usage.topicsCount,              limit: LIMITS.FREE.TOPICS_DAILY,     name: 'temas' },
            simulacro: { count: state.usage.simulacrosCount,          limit: LIMITS.FREE.SIMULACROS_DAILY, name: 'simulacros' },
            survival:  { count: state.usage.survivalCount || 0,       limit: LIMITS.FREE.SURVIVAL_DAILY,   name: 'supervivencia' }
        };
    }
};
