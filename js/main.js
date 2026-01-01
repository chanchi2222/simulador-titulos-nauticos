import { loadHistory } from './history/history.service.js';
import { renderHistoryCharts } from './ui/charts.ui.js';
import {
    showPremiumModal, closePremiumModal, openSettings, closeSettings,
    openAuthModal, closeAuthModal, toggleAuthMode, openReportModal, closeReportModal,
    openHistory, closeHistory, openRanking, closeRanking, openGraduateModal, closeGraduateModal,
    openResultsModal, closeResults, openLegalModal, closeImageModal, showCheatsheet,
    openGooglePay, closeGooglePay, openWelcomeModal, closeWelcomeModal
} from './ui/modals.ui.js';
import { showToast } from './ui/toast.ui.js';
import { state } from './state.js';
import { getSupabase } from './services/supabaseClient.js';

const supabase = getSupabase();

import {
  initHomeScreen,
  renderExamGrid,
  loadMoreExams
} from './ui/home.ui.js';

window.initHomeScreen = initHomeScreen;
window.loadMoreExams = loadMoreExams;

// EXPOSICIÓN GLOBAL
window.state = state;
window.renderHistoryCharts = renderHistoryCharts;
window.openSettings = openSettings;
window.closeSettings = closeSettings;
window.showPremiumModal = showPremiumModal;
window.closePremiumModal = closePremiumModal;
window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.toggleAuthMode = toggleAuthMode;
window.openReportModal = openReportModal;
window.closeReportModal = closeReportModal;
window.openHistory = openHistory;
window.closeHistory = closeHistory;
window.openRanking = openRanking;
window.closeRanking = closeRanking;
window.openGraduateModal = openGraduateModal;
window.closeGraduateModal = closeGraduateModal;
window.openResultsModal = openResultsModal;
window.closeResults = closeResults;
window.openLegalModal = openLegalModal;
window.closeImageModal = closeImageModal;
window.showCheatsheet = showCheatsheet;
window.openGooglePay = openGooglePay;
window.closeGooglePay = closeGooglePay;
window.openWelcomeModal = openWelcomeModal;
window.closeWelcomeModal = closeWelcomeModal;

window.ALL_EXAMS = window.ALL_EXAMS || {};

// CONSTANTES
const PER_TOPICS = [
    "Nomenclatura náutica",
    "Elementos de amarre y fondeo",
    "Seguridad",
    "Legislación",
    "Balizamiento",
    "Reglamento (RIPA)",
    "Maniobra",
    "Emergencias en el mar",
    "Meteorología",
    "Teoría de la navegación",
    "Carta de navegación"
];

// Funciones Sociales
window.rateApp = () => { showToast("¡Gracias por valorar! ⭐", "success"); };
window.shareApp = () => {
    if (navigator.share) {
        navigator.share({ title: 'Simulador PER', text: 'Estudiando a tope ⚓', url: window.location.href }).catch(console.error);
    } else {
        navigator.clipboard.writeText(window.location.href);
        showToast("Enlace copiado", "info");
    }
};

/*************************************************
 * FUNCIONES DE CUENTA Y PAGOS
 *************************************************/

window.deleteAccount = async () => {
    if (!confirm("¿Seguro que quieres borrar tu cuenta? Esta acción no se puede deshacer.")) return;
    showToast("Solicitud enviada. Tu cuenta será borrada en 24h.", "info");
};

window.resetWelcomeModal = () => {
    localStorage.removeItem('welcome_seen_v1');
    openWelcomeModal();
    closeSettings();
};

window.selectPlan = (plan) => {
    document.querySelectorAll('.plan-card').forEach(el => el.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50'));
    const selected = document.getElementById(`plan-${plan}`);
    if (selected) selected.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50');
    state.ui.selectedPlan = plan;
};

window.processPayment = () => {
    if (!state.ui.selectedPlan) return showToast("Selecciona un plan primero", "warning");
    closePremiumModal();
    openGooglePay();
    const priceEl = document.getElementById('gplay-price');
    const nameEl = document.getElementById('gplay-product-name');
    if (priceEl && nameEl) {
        const isLife = state.ui.selectedPlan === 'life';
        priceEl.textContent = isLife ? "15,00 €" : "7,99 €";
        nameEl.textContent = isLife ? "Suscripción Vitalicia" : "Suscripción 1 Año";
    }
};

window.confirmGooglePay = () => {
    showToast("¡Pago realizado con éxito! Eres PRO.", "success");
    closeGooglePay();
    state.user.isPremium = true;
    window.updateAuthUI();
};

window.sendReport = () => {
    const comment = document.getElementById('report-comment')?.value;
    if (!comment) return showToast("Escribe un comentario", "warning");
    showToast("Reporte enviado. ¡Gracias!", "success");
    closeReportModal();
};

/*************************************************
 * LÓGICA DE UI Y TIEMPO
 *************************************************/

window.updateSavedCount = () => { 
    const el = document.getElementById('saved-count-btn'); 
    const count = state.history?.savedQuestions?.length || 0;
    if(el) el.textContent = count; 
};

window.updateTimerDisplay = () => { 
    if (!state.exam?.timer) return;
    const timeLeft = state.exam.timer.timeLeft;
    const h = Math.floor(timeLeft / 3600).toString().padStart(2,'0'); 
    const m = Math.floor((timeLeft % 3600) / 60).toString().padStart(2,'0'); 
    const s = (timeLeft % 60).toString().padStart(2,'0'); 
    const el = document.getElementById('timer-display'); 
    if(el) el.textContent = `${h}:${m}:${s}`; 
};

window.startTimer = () => {
    if (!state.exam?.timer) return;
    if (state.exam.timer.interval) return; 
    
    const btn = document.getElementById('timer-button');
    if(btn) btn.innerHTML = "⏸️ Pausar";

    state.exam.timer.interval = setInterval(() => {
        if (state.exam.timer.timeLeft > 0) {
            state.exam.timer.timeLeft--;
            window.updateTimerDisplay();
        } else {
            window.stopTimer();
            showToast("¡Tiempo finalizado!", 'warning');
            if (window.correctExam) window.correctExam();
        }
    }, 1000);
};

window.stopTimer = () => {
    if (state.exam?.timer?.interval) {
        clearInterval(state.exam.timer.interval);
        state.exam.timer.interval = null;
        const btn = document.getElementById('timer-button');
        if(btn) btn.innerHTML = "▶️ Reanudar";
    }
};

window.toggleTimer = () => {
    if (state.exam?.timer?.interval) {
        window.stopTimer();
        showToast("Examen pausado", "info");
    } else {
        window.startTimer();
        showToast("Examen reanudado", "success");
    }
};

window.updateAuthUI = () => {
    const loggedUI = document.getElementById('logged-ui');
    const authBtn = document.getElementById('auth-modal-btn');

    if (state.user.data) {
        if (authBtn) authBtn.classList.add('hidden');
        if (loggedUI) {
            loggedUI.classList.remove('hidden');
            loggedUI.classList.add('flex');
        }
        const emailEl = document.getElementById('user-display-email');
        if (emailEl) emailEl.textContent = state.user.data.nick || state.user.data.email.split('@')[0];

        const streakStatus = document.getElementById('streak-status');
        if (streakStatus) {
            streakStatus.classList.remove('hidden');
            const streakCount = document.getElementById('streak-count-display');
            if(streakCount) streakCount.textContent = state.user.streak?.count || 0;
        }
    } else {
        if (loggedUI) loggedUI.classList.add('hidden');
        if (authBtn) authBtn.classList.remove('hidden');
        const streakStatus = document.getElementById('streak-status');
        if (streakStatus) streakStatus.classList.add('hidden');
    }
};

// Datos
async function syncUserWithState(sessionUser) {
    if (!state.user) state.user = {};
    if (!state.user.streak) state.user.streak = { count: 0 };

    if (!sessionUser) {
        state.user.data = null;
        state.user.isPremium = false;
        return;
    }

    try {
        const { data: profile, error } = await supabase
            .from('profiles')
            .select('nick, is_premium') 
            .eq('id', sessionUser.id)
            .single();

        if (error && error.code !== 'PGRST116') throw error;

        state.user.data = {
            id: sessionUser.id,
            email: sessionUser.email,
            nick: profile?.nick || sessionUser.email.split('@')[0]
        };
        state.user.isPremium = profile?.is_premium || false;
        state.user.streak.count = 0; 

    } catch (e) {
        state.user.data = { id: sessionUser.id, email: sessionUser.email };
    }
}

// Historial
window.fetchUserHistory = async function(userId) {
    if (!supabase || !userId) return;
    try {
        const { data, error } = await supabase
            .from('exam_results')
            .select('*')
            .eq('user_id', userId)
        
            .order('created_at', { ascending: false })
            .limit(20);

        if (error) return; 

        if (data) {
            state.history.examHistoryCache = data.map(result => ({
                title: 'Examen Completado',
                score: result.score || 0,
                date: result.created_at,
                total: result.total_questions || 0
            }));
        }
    } catch (e) { console.error(e); }
};

async function fetchExamsFromSupabase() {
    if (!supabase) return;
    try {
        const { data } = await supabase.from('exams').select(`id, title, region, year, month, pdf_url`).eq('is_active', true);
        if (data) {
            window.ALL_EXAMS = {};
            data.forEach(ex => {
                const key = `${ex.year}-${ex.region}-${ex.id}`;
                window.ALL_EXAMS[key] = { db_id: ex.id, title: ex.title, region: ex.region, year: ex.year, pdfUrl: ex.pdf_url, questions: [] };
            });
            state.ui.filteredKeys = Object.keys(window.ALL_EXAMS).sort().reverse();
        }
    } catch (e) {}
}

// --- POBLAR SELECTORES DE TEMAS (NUEVO) ---
function populateTopicSelects() {
    // 1. Select de Práctica en Home
    const practiceSelect = document.getElementById('topic-practice-select');
    // 2. Select de Filtro en Examen
    const filterSelect = document.getElementById('topic-select');
    
    const optionsHTML = '<option value="">Elige un tema...</option>' + 
        PER_TOPICS.map(topic => `<option value="${topic}">${topic}</option>`).join('');
    
    // Opción "Todos" para el filtro dentro del examen
    const filterOptionsHTML = '<option value="all">📚 Todos los Temas</option>' + 
        PER_TOPICS.map(topic => `<option value="${topic}">${topic}</option>`).join('');

    if (practiceSelect) practiceSelect.innerHTML = optionsHTML;
    if (filterSelect) filterSelect.innerHTML = filterOptionsHTML;
}

window.initHomeScreen = () => {
    const grid = document.getElementById('exam-selection-grid');
    if (!grid) return;
    grid.innerHTML = '';
    
    populateTopicSelects(); // LLAMADA PARA LLENAR LOS TEMAS

    const rFilter = document.getElementById('region-filter')?.value || 'all';
    const yFilter = document.getElementById('year-filter')?.value || 'all';

    const keysToShow = state.ui.filteredKeys.filter(key => {
        const ex = window.ALL_EXAMS[key];
        if (rFilter !== 'all' && ex.region !== rFilter) return false;
        if (yFilter !== 'all' && ex.year != yFilter) return false;
        return true;
    }).slice(0, state.ui.currentExamLimit);

    keysToShow.forEach(key => {
        const ex = window.ALL_EXAMS[key];
        const div = document.createElement('div');
        div.className = `exam-button region-border-default group cursor-pointer hover:shadow-md transition-all`;
        div.innerHTML = `
            <div class="flex flex-col h-full">
                <span class="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1">${ex.region}</span>
                <h3 class="font-bold text-slate-800 flex-1">${ex.title}</h3>
                <div class="mt-3 text-right">
                    <span class="text-blue-500 text-xs font-bold group-hover:translate-x-1 transition-transform inline-block">Comenzar →</span>
                </div>
            </div>
        `;
        div.onclick = () => window.startExam && window.startExam(key);
        grid.appendChild(div);
    });
};

async function initApp() {
    const overlay = document.getElementById('loading-overlay');
    
    const welcomeSeen = localStorage.getItem('welcome_seen_v1');
    if (!welcomeSeen) openWelcomeModal();

    if (typeof checkSavedSession === 'function') checkSavedSession();

    if (supabase) {
        supabase.auth.onAuthStateChange(async (event, session) => {
            await syncUserWithState(session?.user);
            if (session?.user) await window.fetchUserHistory(session.user.id);
            window.updateAuthUI(); 
            if (state.ui.filteredKeys.length > 0) window.initHomeScreen();
            if (!session && event === 'SIGNED_OUT') openAuthModal('login');
        });
    }
    await fetchExamsFromSupabase();
    window.initHomeScreen();
    if (typeof window.updateSavedCount === 'function') window.updateSavedCount();
    if (overlay) overlay.classList.add('hidden');
}

document.addEventListener('DOMContentLoaded', initApp);