/**
 * js/exam.js
 * Motor lógico para la gestión de exámenes.
 * MODO LISTA: Todas las preguntas en una sola página.
 * ACTUALIZADO: Estrategia de búsqueda de temas segura (evita error 400).
 */
import { state } from './state.js';
import { showToast } from './ui/toast.ui.js';
import { openResultsModal, closeResults } from './ui/modals.ui.js';

/*************************************************
 * EXPOSICIÓN GLOBAL
 *************************************************/
window.startExam = startExam;
window.renderQuestion = renderAllQuestions; 
window.selectOption = selectOption;
window.nextQuestion = () => {}; 
window.prevQuestion = () => {};
window.correctExam = correctExam;
window.toggleStudyMode = toggleStudyMode;
window.toggleNav = toggleNav; 
window.jumpToQuestion = jumpToQuestion;
window.scrollToNextQuestion = () => {}; 
window.startRandomTest = startRandomTest;
window.startSurvivalMode = startSurvivalMode;

// --- NUEVAS FUNCIONES EXPUESTAS ---
window.startTopicPracticeExam = startTopicPracticeExam;
window.startSavedQuestionsExam = startSavedQuestionsExam;
window.startNationalMixExam = startNationalMixExam;
window.handleHomeDiagnosticClick = handleHomeDiagnosticClick;
window.loadMoreExams = loadMoreExams;
window.restoreExamSession = restoreExamSession;
window.discardExamSession = discardExamSession;
window.startFailurePracticeExam = startFailurePracticeExam;
window.filterModules = filterModules; 
window.checkSavedSession = checkSavedSession;

function getSupabase() {
    return window.supabaseClient || null;
}

/*************************************************
 * LÓGICA PRINCIPAL
 *************************************************/

export async function startExam(examKey) {
    const examData = window.ALL_EXAMS ? window.ALL_EXAMS[examKey] : null;
    if (!examData) {
        showToast("Error: Examen no encontrado.", 'error');
        return;
    }
    await launchExamEngine(examData);
}

async function launchExamEngine(examData) {
    const homeScreen = document.getElementById('exam-selection');
    const examScreen = document.getElementById('exam-container');

    if (!homeScreen || !examScreen) return;

    state.exam.data = examData;
    state.exam.answers = {};
    state.exam.isFinished = false;
    state.exam.isStudyMode = false;
    state.exam.timer.timeLeft = 5400; 
    state.exam.activeFilter = 'all'; 
    
    // Cargar Preguntas
    if (!examData.questions || examData.questions.length === 0) {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) overlay.classList.remove('hidden');
        
        // Si tiene db_id cargamos de BD. Si no (es custom), usamos lógica propia.
        if (examData.db_id) {
            const success = await fetchQuestionsFromDB(examData.db_id);
            if (!success) {
                if (overlay) overlay.classList.add('hidden');
                showToast("Error al cargar preguntas.", 'error');
                return;
            }
        }
        if (overlay) overlay.classList.add('hidden');
    }

    homeScreen.classList.add('hidden');
    examScreen.classList.remove('hidden');
    
    const titleEl = document.getElementById('main-exam-title');
    if (titleEl) titleEl.textContent = examData.title;
    const subTitleEl = document.getElementById('main-exam-subtitle');
    if (subTitleEl) subTitleEl.textContent = examData.region || 'Modo Práctica';

    const filterSelect = document.getElementById('topic-select');
    if (filterSelect) filterSelect.value = 'all';

    const studyBtn = document.getElementById('study-mode-button');
    if (studyBtn) {
        studyBtn.textContent = "Estudio: OFF";
        studyBtn.className = "top-btn bg-indigo-100 text-indigo-800 hover:bg-indigo-200 py-1.5 text-xs";
    }

    if (typeof window.startTimer === 'function') window.startTimer();
    renderAllQuestions();
    updateExamProgress();
    saveSessionLocal();
}

function filterModules(topic) {
    state.exam.activeFilter = topic;
    renderAllQuestions();
    showToast(topic === 'all' ? "Mostrando todo" : `Filtrado por: ${topic}`, "info");
}

function renderAllQuestions() {
    const container = document.getElementById('options-container'); 
    if (!container) return;
    
    container.innerHTML = ''; 
    const questions = state.exam.data?.questions || [];
    const filter = state.exam.activeFilter || 'all';

    questions.forEach((q, index) => {
        // LÓGICA DE FILTRADO (Case insensitive y búsqueda parcial)
        // Probamos varias propiedades comunes donde puede estar el tema
        const qTopic = q.module_name || q.topic || q.modulo || q.category || "";
        
        if (filter !== 'all' && !qTopic.toLowerCase().includes(filter.toLowerCase())) {
            return; // No pintar esta pregunta
        }

        const card = document.createElement('div');
        card.id = `question-card-${index}`;
        card.className = "mb-8 p-4 bg-slate-50 rounded-xl border border-slate-200 shadow-sm animate-fade-in";
        
        const header = document.createElement('div');
        header.className = "flex justify-between items-start mb-3";
        header.innerHTML = `
            <span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">${qTopic || 'General'}</span>
            <span class="text-slate-400 text-xs">#${index + 1}</span>
        `;
        card.appendChild(header);

        const title = document.createElement('h3');
        title.className = "text-lg font-bold text-slate-800 mb-4";
        title.textContent = `${index + 1}. ${q.question_text || q.question || "Pregunta sin texto"}`;
        card.appendChild(title);

        const optionsGrid = document.createElement('div');
        optionsGrid.className = "space-y-2";

        const showFeedback = state.exam.isFinished || (state.exam.isStudyMode && state.exam.answers[index]);
        let correctOpt = q.correct_option || q.correct_answer || q.answer || q.correct;
        if (typeof q.correct_index === 'number') correctOpt = ['a', 'b', 'c', 'd'][q.correct_index];

        const renderBtn = (letter, text) => {
            const btn = document.createElement('button');
            const isSelected = state.exam.answers[index] === letter;
            const isCorrect = letter === correctOpt;
            
            let styles = `w-full text-left p-3 rounded-lg border transition-all flex items-center gap-3 `;
            
            if (showFeedback) {
                if (isCorrect) styles += 'border-emerald-500 bg-emerald-100 text-emerald-900 font-medium';
                else if (isSelected && !isCorrect) styles += 'border-red-500 bg-red-100 text-red-900';
                else styles += 'border-gray-200 bg-white opacity-50';
            } else {
                if (isSelected) styles += 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 font-medium';
                else styles += 'border-gray-200 bg-white hover:bg-slate-100';
            }

            btn.className = styles;
            btn.innerHTML = `<span class="font-bold uppercase">${letter})</span> <span>${text}</span>`;
            
            btn.onclick = () => {
                if (!state.exam.isFinished) {
                    selectOption(index, letter);
                }
            };
            optionsGrid.appendChild(btn);
        };

        if (Array.isArray(q.options) && q.options.length > 0) {
            const letters = ['a', 'b', 'c', 'd'];
            q.options.forEach((optText, i) => { if (optText) renderBtn(letters[i], optText); });
        } else {
            ['a', 'b', 'c', 'd'].forEach(opt => {
                const val = q[`option_${opt}`] || q[`answer_${opt}`] || q[opt];
                if (val) renderBtn(opt, val);
            });
        }

        card.appendChild(optionsGrid);

        if (showFeedback) {
            const explanationText = q.explanation || q.rationale || q.description || q.feedback;
            if (explanationText) {
                const feedbackDiv = document.createElement('div');
                feedbackDiv.className = "mt-4 p-4 bg-blue-50 border-l-4 border-blue-500 text-slate-700 text-sm rounded-r-lg shadow-sm";
                feedbackDiv.innerHTML = `<div class="flex items-start gap-3"><span class="text-xl">💡</span><div><span class="font-bold text-blue-900 block mb-1">Explicación:</span><div class="leading-relaxed">${explanationText}</div></div></div>`;
                card.appendChild(feedbackDiv);
            }
        }

        container.appendChild(card);
    });
}

// --- LOGICA PARA INICIAR EXAMEN POR TEMA ---

async function startTopicPracticeExam() {
    const topicSelect = document.getElementById('topic-practice-select');
    const topic = topicSelect ? topicSelect.value : '';
    if (!topic) return showToast("Selecciona un tema primero", "warning");
    
    showToast(`Buscando preguntas de: ${topic}...`, "info");
    
    // CORRECCIÓN: Usamos la función segura que prueba columnas de una en una
    const questions = await fetchQuestionsByTopicSafely(topic, 20); 
    
    if (!questions || questions.length === 0) {
        return showToast("No se encontraron preguntas de este tema.", "error");
    }

    const topicExam = {
        title: `Práctica: ${topic}`,
        region: "Por Temas",
        year: new Date().getFullYear(),
        questions: questions 
    };

    await launchExamEngine(topicExam);
}

/**
 * Obtiene preguntas por tema usando la columna real `module`.
 */
async function fetchQuestionsByTopicSafely(topic, limit = 20) {

  // ✅ Validación obligatoria
  if (!topic || typeof topic !== 'string') {
    console.warn('Tema inválido:', topic);
    return [];
  }

  const supabase = getSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .ilike('module', `%${topic}%`)
    .limit(limit);

  if (error) {
    console.error('Error cargando preguntas por tema:', error);
    return [];
  }

  if (!data || data.length === 0) {
    console.warn('No hay preguntas para el tema:', topic);
    return [];
  }

  return data;
}


// ... (Resto de funciones auxiliares iguales)

export function selectOption(qIdx, option) {
    state.exam.answers[qIdx] = option;
    const card = document.getElementById(`question-card-${qIdx}`);
    if (card) renderAllQuestions(); 
    updateExamProgress();
    saveSessionLocal();
}

async function startRandomTest() {
    showToast("Generando test aleatorio...", "info");
    const supabase = getSupabase();
    if (supabase) {
        try {
            const { data } = await supabase.from('questions').select('*').limit(30); 
            if (data && data.length > 0) {
                const shuffled = data.sort(() => 0.5 - Math.random());
                const randomExam = { title: "Test Aleatorio", region: "Mix", year: 2024, questions: shuffled };
                await launchExamEngine(randomExam);
                return;
            }
        } catch(e) {}
    }

    const allKeys = Object.keys(window.ALL_EXAMS || {});
    if (allKeys.length === 0) return showToast("No hay datos cargados", "error");
    const randomKey = allKeys[Math.floor(Math.random() * allKeys.length)];
    const baseExam = window.ALL_EXAMS[randomKey];
    const randomExam = { ...baseExam, title: "Test Aleatorio (Copia)", region: "Práctica", db_id: baseExam.db_id };
    await launchExamEngine(randomExam);
}

async function startSavedQuestionsExam() {
    const saved = state.history.savedQuestions || [];
    if (saved.length === 0) return showToast("No tienes preguntas guardadas.", "info");
    const examData = { title: "Repaso VIP", region: "Preguntas Guardadas", year: 2024, questions: saved };
    await launchExamEngine(examData);
}

async function startNationalMixExam() {
    showToast("Generando Mix Nacional...", "info");
    startRandomTest();
}

async function handleHomeDiagnosticClick() {
    showToast("Iniciando diagnóstico...", "info");
    startRandomTest();
}

async function startFailurePracticeExam() {
    showToast("Cargando tus fallos...", "info");
    startRandomTest(); 
}

function loadMoreExams() {
    state.ui.currentExamLimit += 6;
    if (window.initHomeScreen) window.initHomeScreen();
}

function saveSessionLocal() {
    if (!state.exam.data) return;
    const session = {
        examData: state.exam.data,
        answers: state.exam.answers,
        timeLeft: state.exam.timer.timeLeft,
        currentIdx: state.exam.currentQuestionIdx,
        timestamp: Date.now()
    };
    localStorage.setItem('per_exam_session', JSON.stringify(session));
}

function restoreExamSession() {
    const saved = localStorage.getItem('per_exam_session');
    if (!saved) return;
    try {
        const session = JSON.parse(saved);
        if (Date.now() - session.timestamp > 86400000) { discardExamSession(); return; }
        state.exam.data = session.examData;
        state.exam.answers = session.answers || {};
        state.exam.timer.timeLeft = session.timeLeft || 5400;
        
        const homeScreen = document.getElementById('exam-selection');
        const examScreen = document.getElementById('exam-container');
        const restoreBanner = document.getElementById('restore-banner');
        if (homeScreen) homeScreen.classList.add('hidden');
        if (examScreen) examScreen.classList.remove('hidden');
        if (restoreBanner) restoreBanner.classList.add('hidden');
        
        const titleEl = document.getElementById('main-exam-title');
        if (titleEl) titleEl.textContent = session.examData.title;
        
        if (typeof window.startTimer === 'function') window.startTimer();
        renderAllQuestions(); 
        updateExamProgress();
        showToast("Sesión restaurada", "success");
    } catch (e) { discardExamSession(); }
}

function discardExamSession() {
    localStorage.removeItem('per_exam_session');
    const restoreBanner = document.getElementById('restore-banner');
    if (restoreBanner) restoreBanner.classList.add('hidden');
}

export function checkSavedSession() {
    const saved = localStorage.getItem('per_exam_session');
    const banner = document.getElementById('restore-banner');
    if (saved && banner) banner.classList.remove('hidden');
    // Asegurar que se vea (flex)
    if(banner) banner.style.display = 'flex';
}

async function startSurvivalMode() {
    if (!state.exam.survival) {
  state.exam.survival = { lives: 3, score: 0 };
}

   state.exam.survival.lives = 3;
state.exam.survival.score = 0;
state.exam.isSurvivalMode = true;
    const survivalExam = { title: "Modo Supervivencia", region: "Desafío", year: 2024, questions: [] };
    await launchExamEngine(survivalExam);
    showToast("¡Sobrevive! Tienes 3 vidas.", "warning");
}

async function fetchQuestionsFromDB(examId) {
    const supabase = getSupabase();
    if (!supabase) return false;
    try {
        const { data, error } = await supabase.from('questions').select('*').eq('exam_id', examId);
        if (error || !data || data.length === 0) return false;
        state.exam.data.questions = data;
        const key = `${state.exam.data.year}-${state.exam.data.region}-${state.exam.data.db_id}`;
        if (window.ALL_EXAMS && window.ALL_EXAMS[key]) {
            window.ALL_EXAMS[key].questions = data;
        }
        return true;
    } catch (err) { return false; }
}

export function jumpToQuestion(idx) {
    const card = document.getElementById(`question-card-${idx}`);
    if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('ring-2', 'ring-blue-500');
        setTimeout(() => card.classList.remove('ring-2', 'ring-blue-500'), 2000);
    }
    const drawer = document.getElementById('nav-drawer');
    const backdrop = document.getElementById('nav-backdrop');
    if (drawer) drawer.classList.add('translate-x-full');
    if (backdrop) backdrop.classList.add('hidden');
}

export function toggleStudyMode() {
    state.exam.isStudyMode = !state.exam.isStudyMode;
    const btn = document.getElementById('study-mode-button');
    if (btn) {
        btn.textContent = state.exam.isStudyMode ? "Estudio: ON" : "Estudio: OFF";
        btn.className = state.exam.isStudyMode 
            ? "top-btn bg-indigo-600 text-white hover:bg-indigo-700 py-1.5 text-xs shadow-md" 
            : "top-btn bg-indigo-100 text-indigo-800 hover:bg-indigo-200 py-1.5 text-xs";
    }
    renderAllQuestions(); 
}

export function toggleNav() {
    const drawer = document.getElementById('nav-drawer');
    const backdrop = document.getElementById('nav-backdrop');
    if (drawer) {
        drawer.classList.toggle('translate-x-full');
        drawer.classList.add('fixed', 'right-0', 'top-0', 'h-full', 'bg-white', 'shadow-2xl', 'z-50', 'w-64', 'p-4', 'transition-transform', 'duration-300');
        if(backdrop) backdrop.classList.toggle('hidden');
        renderNavigationGrid();
    }
}

function renderNavigationGrid() {
    const grid = document.getElementById('question-navigator');
    if (!grid) return;
    const questions = state.exam.data?.questions || [];
    grid.innerHTML = questions.map((q, idx) => {
        let statusClass = 'bg-white border-slate-200 text-slate-600'; 
        const answer = state.exam.answers[idx];
        if (answer) statusClass = 'bg-blue-50 border-blue-200 text-blue-600 font-bold';
        return `<button onclick="jumpToQuestion(${idx})" class="w-8 h-8 rounded border flex items-center justify-center text-xs transition-all ${statusClass}">${idx + 1}</button>`;
    }).join('');
    grid.classList.add('grid', 'grid-cols-5', 'gap-2');
}

function updateExamProgress() {
    const total = state.exam.data?.questions.length || 0;
    if (total === 0) return;
    const answered = Object.keys(state.exam.answers).length;
    const progress = (answered / total) * 100;
    const bar = document.getElementById('exam-progress-bar');
    if (bar) bar.style.width = `${progress}%`;
    const count = document.getElementById('answered-count');
    if (count) count.textContent = `${answered} / ${total}`;
}

async function saveResultToDB(score, total, examId) {
    const supabase = getSupabase();
    if (!supabase || !state.user.data) return;
    try {
        await supabase.from('exam_results').insert({
            user_id: state.user.data.id,
            exam_id: examId,
            score: score,
            total_questions: total,
            created_at: new Date().toISOString()
        });
        if (window.fetchUserHistory) window.fetchUserHistory(state.user.data.id);
    } catch (e) { console.error(e); }
}

export async function correctExam() {
    if (typeof window.stopTimer === 'function') window.stopTimer();
    state.exam.isFinished = true; 
    const questions = state.exam.data?.questions || [];
    let score = 0;
    questions.forEach((q, idx) => {
        let correctOpt = q.correct_option || q.correct_answer || q.answer || q.correct;
        if (typeof q.correct_index === 'number') correctOpt = ['a', 'b', 'c', 'd'][q.correct_index];
        if (state.exam.answers[idx] === correctOpt) score++;
    });
    showToast(`Nota: ${score} / ${questions.length}`, score >= 32 ? 'success' : 'info');
    await saveResultToDB(score, questions.length, state.exam.data.db_id);
    
    renderAllQuestions(); 
    localStorage.removeItem('per_exam_session'); 
    if (document.getElementById('restore-banner')) document.getElementById('restore-banner').classList.add('hidden');
    if (window.openResultsModal) window.openResultsModal();
}

window.showHomeScreen = () => {
    if (typeof window.stopTimer === 'function') window.stopTimer();
    document.getElementById('exam-container').classList.add('hidden');
    document.getElementById('exam-selection').classList.remove('hidden');
    if (state.user.data && window.fetchUserHistory) window.fetchUserHistory(state.user.data.id);
};