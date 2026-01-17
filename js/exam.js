/**
 * js/exam.js
 * Motor lógico para la gestión de exámenes.
 */
import { state } from './state.js';
import { mutations } from './state/mutations.js';
import { showToast } from './ui/toast.ui.js';
import { openResultsModal } from './ui/modals.ui.js';
import { QuestionService } from './services/questions.service.js';
import { AudioService } from './services/audio.service.js';
import { ExamEngine, extractFailures, PER_STRUCTURE } from './core/exam.engine.js';
import { SurvivalEngine } from './core/survival.engine.js';
import { renderSurvivalQuestion } from './ui/survival.ui.js';
import { updateRestoreBanner } from './ui/home.ui.js';
import { getSupabase } from './services/supabaseClient.js';
import { saveUserState, clearUserState } from './services/userState.service.js';
import { AccessService } from './services/access.service.js';
import { renderSurvivalSummary } from './ui/survival.ui.js';
import { updateVipCounter } from './ui/home.ui.js';
import { DiagnosticService } from './services/diagnostic.service.js';
import { loadUserHistorySafe } from './services/userHistory.service.js';

// --- LÓGICA PRINCIPAL ---

export async function startExam(examKey) {
  // 🔒 VERIFICAR LÍMITE DIARIO
  if (!AccessService.canPerformAction('exam')) return;

  const examData = state.exams.allExams?.[examKey];
  if (!examData) {
    showToast("Examen no encontrado", "error");
    return;
  }

  try {
    // 1️⃣ Modo examen
    mutations.setExamMode('exam');

    // 2️⃣ Reset limpio
    mutations.resetSurvival();
    mutations.resetExamState();

    // 3️⃣ Cargar preguntas si hace falta
    let questions = examData.questions;
    if (!questions || questions.length === 0) {
      questions = await QuestionService.getByExamId(examData.db_id);
      if (!questions?.length) {
        showToast("No se pudieron cargar preguntas", "error");
        return;
      }
    }

    // 4️⃣ Guardar examen completo
    mutations.setExamData({ ...examData, questions });

    // 5️⃣ Render
    renderExam();

    // 📊 INCREMENTAR USO (Solo si carga con éxito)
    AccessService.incrementActionUsage('exam');

  } catch (e) {
    console.error("Error iniciando examen:", e);
    showToast("Error al cargar el examen", "error");
  }
}

function renderExam() {
  document.getElementById('exam-selection')?.classList.add('hidden');
  document.getElementById('exam-container')?.classList.remove('hidden');

  // 🛠️ FIX: Actualizar título del examen oficial (evita que se quede el anterior)
  if (state.exam.data) {
      const titleEl = document.getElementById('main-exam-title');
      const subtitleEl = document.getElementById('main-exam-subtitle');
      if (titleEl) titleEl.textContent = state.exam.data.title;
      if (subtitleEl) subtitleEl.textContent = `${state.exam.data.region} · ${state.exam.data.year}`;
  }

  // 📄 GESTIÓN PDF OFICIAL
  const pdfContainer = document.getElementById('official-source-container');
  if (pdfContainer && state.exam.data) {
      if (state.exam.data.pdfUrl) {
          pdfContainer.classList.remove('hidden');
      } else {
          pdfContainer.classList.add('hidden');
      }
  }

  // 🛠️ FIX: Selector de temas
  const topicSelect = document.getElementById('topic-select');
  if (topicSelect) {
      topicSelect.value = 'all';
      topicSelect.onchange = (e) => filterModules(e.target.value);
  }

  renderAllQuestions();
}


async function launchExamEngine(examData) {

  mutations.setExamMode('exam');
    const homeScreen = document.getElementById('exam-selection');
    const examScreen = document.getElementById('exam-container');
    if (!homeScreen || !examScreen) return;
    
    mutations.setExamData(examData);
    mutations.setAnswers({});
    mutations.setExamFinished(false);
    mutations.setStudyMode(false);    
    stopTimer(); 
    mutations.setTimer({ interval: null, timeLeft: 5400 });

    state.exam.activeFilter = 'all'; 

    if (!examData.questions || examData.questions.length === 0) {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) overlay.classList.remove('hidden');
        
        if (examData.db_id) {
            const questions = await QuestionService.getByExamId(examData.db_id);
            if (questions && questions.length > 0) {
                const examDataWithQuestions = { ...examData, questions: questions };
                mutations.setExamData(examDataWithQuestions);
            } else {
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
    const subtitleEl = document.getElementById('main-exam-subtitle');
    if (titleEl) titleEl.textContent = examData.title;
    if (subtitleEl) subtitleEl.textContent = examData.region || 'Modo Práctica';

    // 📄 GESTIÓN PDF OFICIAL
    const pdfContainer = document.getElementById('official-source-container');
    if (pdfContainer) {
        if (examData.pdfUrl) {
            pdfContainer.classList.remove('hidden');
        } else {
            pdfContainer.classList.add('hidden');
        }
    }
    
    const topicSelect = document.getElementById('topic-select');
    if (topicSelect) {
        topicSelect.value = 'all';
        topicSelect.onchange = (e) => filterModules(e.target.value);
    }
    
    const studyBtn = document.getElementById('study-mode-button');
    if (studyBtn) {
        studyBtn.textContent = "Estudio: OFF";
        studyBtn.className = "px-3 py-1.5 text-xs font-bold text-slate-600 border border-slate-200 rounded hover:bg-slate-50 transition";
    }

    updateTimerDisplay(); 
    startTimer();
    renderAllQuestions();
    saveSessionLocal();
}

export function filterModules(topic) {
    state.exam.activeFilter = topic; 
    renderAllQuestions();
    showToast(topic === 'all' ? "Mostrando todo" : `Filtrado por: ${topic}`, "info");
}

export function renderAllQuestions() {

  if (
    state.exam.mode !== 'exam' ||
    !state.exam.data ||
    !Array.isArray(state.exam.data.questions)
  ) {
    return;
  }

  const container = document.getElementById('options-container');
  if (!container) return;

  container.innerHTML = '';

  state.exam.data.questions.forEach((q, idx) => {
    // 🔍 FILTRADO POR TEMA
    if (state.exam.activeFilter && state.exam.activeFilter !== 'all') {
        let topic = q.module || q.module_name || q.topic || q.modulo;

        if (!topic || topic === 'General' || topic === 'Examen Oficial') {
            if (state.exam.data?.questions?.length === 45) {
                const questionNum = idx + 1;
                const foundTopic = PER_STRUCTURE.find(t => questionNum >= t.start && questionNum <= t.end);
                if (foundTopic) topic = foundTopic.name;
            } else if (state.exam.data?.title) {
                topic = state.exam.data.title.replace(/^(Práctica|Repaso|Test):\s*/i, '');
            }
        }
        if (topic !== state.exam.activeFilter) return;
    }

    container.appendChild(createQuestionCard(q, idx));
  });

  // 🔄 ACTUALIZAR CONTADOR DE PROGRESO
  updateProgress();
}

export function selectOption(index, option) {

  if (state.exam.mode === 'survival') {
    handleSurvivalAnswer(option);
    return;
  }

  if (state.exam.mode !== 'exam') return;

  handleExamAnswer(index, option);
}

function handleExamAnswer(index, option) {

  // Seguridad básica
  if (
    !state.exam.data ||
    !Array.isArray(state.exam.data.questions)
  ) {
    return;
  }

  const question = state.exam.data.questions[index];
  if (!question) return;

  // Guardar respuesta
  mutations.setAnswer(index, option);

  // Sonido solo en modo estudio
  if (state.exam.isStudyMode) {
    const result = ExamEngine.submitAnswer(question, option);
    AudioService.play(result.isCorrect ? 'correct' : 'incorrect');
  }

  // Repintar
  renderAllQuestions();
}

async function handleSurvivalAnswer(option) {

  if (state.survival.isResolving) return;
  state.survival.isResolving = true;

  if (!state.survival.isActive) return;

  const question = state.survival.currentQuestion;
  if (!question) return;

  const correct =
    question.correct_option ||
    question.correct_answer ||
    question.correct ||
    (typeof question.correct_index === 'number'
      ? ['a','b','c','d'][question.correct_index]
      : null);

  const isCorrect = option === correct;

  // 👉 FEEDBACK VISUAL
  state.exam.answers = { 0: option };
  renderSurvivalQuestion();

  // 👉 APLICAMOS RESULTADO UNA SOLA VEZ
  if (isCorrect) {
    mutations.incrementSurvivalScore();
    AudioService.play('correct');
  } else {
    mutations.decrementSurvivalLives();
    AudioService.play('incorrect');
  }

  // ⏱️ Pausa para feedback
  await new Promise(r => setTimeout(r, 500));

  // 👉 LIMPIAMOS FEEDBACK VISUAL
  state.exam.answers = {};

  // 👉 SI SE QUEDÓ SIN VIDAS, TERMINAMOS AQUÍ
  if (state.survival.lives <= 0) {
    state.survival.isResolving = false;
    endSurvival();
    return;
  }

  // 👉 NUEVA PREGUNTA
  const next = await SurvivalEngine.nextQuestion();
  if (!next) {
    state.survival.isResolving = false;
    endSurvival();
    return;
  }

  mutations.setSurvivalQuestion(next);
  state.survival.isResolving = false;
  renderSurvivalQuestion();
}


async function saveSurvivalScore(score) {
    console.log('🏆 Intentando guardar score:', score, state.user?.data);
  const supabase = getSupabase();

  // Seguridad básica
  if (!supabase || !state.user?.data || score <= 0) return;

  try {
    // Obtenemos el mejor score previo del usuario
    const { data: best, error } = await supabase
      .from('survival_scores')
      .select('score')
      .eq('user_id', state.user.data.id)
      .order('score', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Error leyendo récord previo', error);
      return;
    }

    // Si no mejora el récord, no guardamos
    if (best && best.score >= score) return;

    // Guardamos nuevo récord
    await supabase.from('survival_scores').insert({
      user_id: state.user.data.id,
      score: score
    });

  } catch (e) {
    console.error('Error guardando score de supervivencia', e);
  }
}

function endSurvival() {

  if (!state.survival.isActive) return;

  mutations.setSurvivalActive(false);
  mutations.setExamMode(null);

  AudioService.play('fail');

  // 🏆 Guardar score
  saveSurvivalScore(state.survival.score);

  // ✅ MOSTRAR RESUMEN FINAL (AQUÍ ES DONDE TOCA)
  renderSurvivalSummary({
    score: state.survival.score,
    lives: state.survival.lives
  });

  // ❌ NO resetear aquí
  // mutations.resetSurvival();


document.querySelectorAll('[data-action="startExam"], [data-action="startTopicPracticeExam"], [data-action="startRandomTest"]')
  .forEach(el => el.classList.remove('hidden'));

document.body.classList.remove('mode-survival');
}




function createQuestionCard(q, index) {
    const card = document.createElement('div');
    card.id = `question-card-${index}`;
    card.className = "mb-8 p-4 bg-slate-50 rounded-xl border border-slate-200 shadow-sm animate-fade-in";

    let topic = q.module || q.module_name || q.topic || q.modulo;

    if (!topic || topic === 'General' || topic === 'Examen Oficial') {
        if (state.exam.data?.questions?.length === 45) {
            const questionNum = index + 1;
            const foundTopic = PER_STRUCTURE.find(t => questionNum >= t.start && questionNum <= t.end);
            if (foundTopic) topic = foundTopic.name;
        } else if (state.exam.data?.title) {
            topic = state.exam.data.title.replace(/^(Práctica|Repaso|Test):\s*/i, '');
        } else {
            topic = 'General';
        }
    }

    let region = q.region || (q.exams && q.exams.region) || '';
    let labelText = topic;
    if (region && region !== 'Nacional') {
        labelText += ` (${region})`;
    }

    // ⭐ LÓGICA VIP STAR
    const isStarred = state.history.vipReview?.starredIds.includes(q.id);
    const starIcon = isStarred ? '⭐' : '☆';

    card.innerHTML = `
        <div class="flex justify-between items-start mb-3">
            <span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">${labelText}</span>
            <div class="flex items-center gap-3">
                <button type="button" class="text-slate-300 hover:text-red-500 transition-colors" data-action="openReportModal" data-index="${index}" title="Reportar error">
                    🚩
                </button>
                <button type="button" class="vip-star-btn text-2xl leading-none focus:outline-none transition-transform active:scale-125 hover:scale-110 text-yellow-500" data-qid="${q.id}">
                    ${starIcon}
                </button>
                <span class="text-slate-400 text-xs">#${index + 1}</span>
            </div>
        </div>
        <h3 class="text-lg font-bold text-slate-800 mb-4">${index + 1}. ${q.question_text || q.question}</h3>
    `;

    // ⭐ EVENTO CLICK ESTRELLA
    const starBtn = card.querySelector('.vip-star-btn');
    if (starBtn) {
        starBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            mutations.toggleVipQuestion(q.id);
            const newStatus = state.history.vipReview?.starredIds.includes(q.id);
            starBtn.textContent = newStatus ? '⭐' : '☆';
        });
    }

    card.appendChild(createOptionsGrid(q, index));

    const isAnswered = !!state.exam.answers[index];
    // Feedback activo si: Examen acabado O (Modo Estudio/Supervivencia Y Respondida)
    const showFeedback = state.exam.isFinished || 
  ((state.exam.isStudyMode || state.exam.mode === 'survival') && isAnswered);

    if (showFeedback && (q.explanation || q.rationale)) {
        const feedbackDiv = document.createElement('div');
        feedbackDiv.className = "mt-4 p-4 bg-blue-50 border-l-4 border-blue-500 text-slate-700 text-sm rounded-r-lg shadow-sm";
        feedbackDiv.innerHTML = `<div class="flex items-start gap-3"><span class="text-xl">💡</span><div><span class="font-bold text-blue-900 block mb-1">Explicación:</span><div class="leading-relaxed">${q.explanation || q.rationale}</div></div></div>`;
        card.appendChild(feedbackDiv);
    }

    return card;
}

export function createOptionsGrid(q, index) {
    const grid = document.createElement('div');
    grid.className = "space-y-2";

    grid.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-opt]');
        // En supervivencia, una vez respondido, bloqueamos clicks extra
        if (
  !btn ||
  state.exam.isFinished ||
  (state.exam.mode === 'survival' && state.exam.answers[index])
) return;

        // Animación inmediata al pulsar
btn.classList.add('scale-105');
setTimeout(() => btn.classList.remove('scale-105'), 250);

selectOption(index, btn.dataset.opt);
    });

    const isAnswered = !!state.exam.answers[index];
    const showFeedback = state.exam.isFinished || 
  ((state.exam.isStudyMode || state.exam.mode === 'survival') && isAnswered);
    
    let correctOpt = q.correct_option || q.correct_answer || q.correct;
    if (typeof q.correct_index === 'number') correctOpt = ['a', 'b', 'c', 'd'][q.correct_index];

    const letters = ['a', 'b', 'c', 'd'];
    const options = Array.isArray(q.options) && q.options.length > 0 ? q.options : letters.map(l => q[`option_${l}`] || q[l]);

    options.forEach((optText, i) => {
        if (!optText) return;
        const letter = letters[i];
        const btn = document.createElement('button');
        btn.dataset.opt = letter;

        const isSelected = state.exam.answers[index] === letter;
        const isCorrect = letter === correctOpt;
        
        let styles = `w-full text-left p-3 rounded-lg border transition-all flex items-center gap-3 `;
        if (showFeedback) {
            if (isCorrect) styles += 'border-emerald-500 bg-emerald-100 text-emerald-900 font-medium animate-pop';
            else if (isSelected) styles += 'border-red-500 bg-red-100 text-red-900 animate-pop';
            else styles += 'border-gray-200 bg-white opacity-50';
        } else {
            if (isSelected) styles += 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 font-medium';
            else styles += 'border-gray-200 bg-white hover:bg-slate-100';
        }
        btn.className = styles;
        btn.innerHTML = `<span class="font-bold uppercase">${letter})</span> <span>${optText}</span>`;
        grid.appendChild(btn);
    });
    return grid;
}

// --- MODOS ---

export async function startRandomTest() {
    AccessService.executeProtectedAction('simulacro', async () => {
        const countSelect = document.getElementById('random-test-select');
        const regionSelect = document.getElementById('random-region-select');
        
        const count = countSelect ? parseInt(countSelect.value) : 20;
        const region = regionSelect ? regionSelect.value : 'all';
        const regionName = region === 'all' ? 'Toda España' : region;
        
        showToast(`Generando test: ${count} pregs. (${regionName})...`, "info");
        const questions = await QuestionService.getRandom(count, region);
        
        if (questions && questions.length > 0) {
            const randomExam = { 
                title: `Aleatorio: ${regionName}`, 
                region: regionName, 
                year: new Date().getFullYear(), 
                questions: questions, 
                db_id: 'random-custom' 
            };
            await launchExamEngine(randomExam);
        } else {
            showToast("No se encontraron preguntas con esos criterios.", "warning");
        }
    });
}

export async function startTopicPracticeExam() {
  try {
    // 🔐 Límite / permisos
    if (!AccessService.canPerformAction('topic')) return;

    // 🎛️ Selectores
    const topicSelect = document.getElementById('topic-practice-select');
    const regionSelect = document.getElementById('topic-region-select');
    const countSelect = document.getElementById('topic-count-select');
    const modeSelect = document.getElementById('topic-mode-select');

    const topic = topicSelect?.value;
    const region = regionSelect?.value || 'all';
    const limit = parseInt(countSelect?.value || '20', 10);
    const mode = modeSelect?.value || 'all';

    console.log('📚 Práctica por tema:', { topic, region, limit, mode });

    // 🛑 Validación básica
    if (!topic) {
      showToast('Selecciona un tema para empezar', 'warning');
      return;
    }

    let questions = [];

    // ============================
    // 🧠 MODO FALLOS / MIX
    // ============================
    if (mode === 'failures' || mode === 'mix') {
      const allFailures = state.history?.allHistoricalFailures || [];

      const topicFailures = allFailures.filter(f =>
        f.topic?.toLowerCase().includes(topic.toLowerCase())
      );

      const failureIds = [...new Set(topicFailures.map(f => f.question_id))];

      console.log('🧩 Fallos detectados:', failureIds);

      // 🛑 SOLO FALLOS
      if (mode === 'failures') {
        if (failureIds.length === 0) {
          showToast(`No tienes fallos en ${topic}. ¡Perfecto!`, 'success');
          questions = await QuestionService.getByTopic(topic, limit, region);
        } else {
          const ids = failureIds.slice(0, limit);
          questions = await QuestionService.getByIds(ids);
        }
      }

      // ⚖️ MIX
      if (mode === 'mix') {
        const failLimit = Math.floor(limit / 2);
        const dbLimit = limit - failLimit;

        let failuresList = [];
        if (failureIds.length > 0) {
          failuresList = await QuestionService.getByIds(
            failureIds.slice(0, failLimit)
          );
        }

        const dbQuestions = await QuestionService.getByTopic(
          topic,
          dbLimit,
          region
        );

        questions = [...failuresList, ...dbQuestions]
          .sort(() => Math.random() - 0.5);
      }
    }

    // ============================
    // 📚 MODO NORMAL
    // ============================
    if (mode === 'all') {
      questions = await QuestionService.getByTopic(topic, limit, region);
    }

    // 🔍 DEBUG CLAVE
    console.log('🧠 Preguntas finales:', questions);

    // 🚨 SIN PREGUNTAS = NO ARRANCA
    if (!questions || questions.length === 0) {
      showToast(
        'No se encontraron preguntas para este tema',
        'warning'
      );
      return;
    }

    // 🚀 LANZAR EXAMEN
    const modeTitle =
      mode === 'failures'
        ? 'Repaso de Fallos'
        : mode === 'mix'
        ? 'Entrenamiento Híbrido'
        : 'Práctica';

    const examData = {
      title: `${modeTitle}: ${topic}`,
      region: region === 'all' ? 'Nacional' : region,
      year: new Date().getFullYear(),
      questions,
    };
    console.log('🚀 Lanzando examen con:', examData);
    await launchExamEngine(examData);

    // 📊 Incrementar uso SOLO si arranca bien
    AccessService.incrementActionUsage('topic');

  } catch (err) {
    console.error('❌ Error en práctica por temas:', err);
    showToast('Error al iniciar la práctica', 'error');
  }
}

export async function startSavedQuestionsExam() {
    const ids = state.history.vipReview?.starredIds || [];
    if (ids.length === 0) return showToast("No tienes preguntas marcadas ⭐", "info");
    
    const questions = await QuestionService.getByIds(ids);
    if (!questions || questions.length === 0) return showToast("Error cargando preguntas VIP", "error");

    const examData = { title: "Repaso VIP ⭐", region: "Tus Favoritas", year: new Date().getFullYear(), questions: questions };
    console.log('🚀 Lanzando examen con:', examData);
    await launchExamEngine(examData);
}

export function clearVipReview() {
    const count = state.history.vipReview?.starredIds?.length || 0;
    if (count === 0) return showToast("La lista ya está vacía", "info");

    if (confirm(`¿Borrar las ${count} preguntas favoritas?`)) {
        mutations.clearVipQuestions();
        updateVipCounter();
        showToast("Lista VIP vaciada", "success");
    }
}

export async function startNationalMixExam() {
    AccessService.executeProtectedAction('simulacro', async () => {
        const countSelect = document.getElementById('random-test-select');
        const count = countSelect ? parseInt(countSelect.value) : 45;
        showToast(`Generando Mix Nacional (${count} pregs.)...`, "info");
        const questions = await QuestionService.getRandom(count, 'all');

        if (questions && questions.length > 0) {
            const randomExam = { title: "Mix Nacional", region: "Todas las CC.AA.", year: new Date().getFullYear(), questions: questions, db_id: 'mix-national' };
            await launchExamEngine(randomExam);
        } else {
            showToast("Error conectando con la base de datos", "error");
        }
    });
}

export async function handleHomeDiagnosticClick() {
     if (!AccessService.canPerformAction('diagnostic')) return;
    showToast("Iniciando diagnóstico...", "info");
    startRandomTest();
}

export async function startFailurePracticeExam() {
    const failures = state.history.allHistoricalFailures;
    if (!failures || failures.length === 0) { showToast("Aún no tienes fallos registrados 👍", "info"); return; }
    showToast("Analizando tus puntos débiles...", "info");
    const ids = DiagnosticService.getSmartFailureMix(failures);
    if (ids.length === 0) { showToast("No hay preguntas válidas para practicar", "warning"); return; }
    const questions = await QuestionService.getByIds(ids);
    if (!questions || questions.length === 0) { showToast("No se pudieron cargar las preguntas", "error"); return; }
    const examData = { title: "Repaso Inteligente", region: "Tus Puntos Débiles", year: new Date().getFullYear(), questions };
    await launchExamEngine(examData);
}

export function loadMoreExams() {
    mutations.setCurrentExamLimit(state.ui.currentExamLimit + 6);
    document.dispatchEvent(new CustomEvent('render-exam-grid'));
}

function saveSessionLocal() {
  if (state.exam.mode !== 'exam' || !state.exam.data) return;

  const session = {
    examData: state.exam.data,
    answers: state.exam.answers,
    timeLeft: state.exam.timer.timeLeft,
    timestamp: Date.now()
  };

  localStorage.setItem('per_exam_session', JSON.stringify(session));
}

function persistExamState() {
  if (
    state.exam.mode !== 'exam' ||
    !state.user?.data ||
    !state.exam.data
  ) return;

  saveUserState(state.user.data.id, {
    mode: 'exam',
    examData: state.exam.data,
    answers: state.exam.answers,
    timeLeft: state.exam.timer.timeLeft
  });
}



export function restoreExamSession() {
  const saved = localStorage.getItem('per_exam_session');
  if (!saved) return;

  try {
    const session = JSON.parse(saved);

    // 🔒 VALIDACIONES CRÍTICAS (EVITAN BLOQUEO TRAS F5)
    if (
      !session.examData ||
      !Array.isArray(session.examData.questions) ||
      session.examData.questions.length === 0 ||
      session.mode === 'survival'
    ) {
      discardExamSession();
      return;
    }

    // ⏱️ Sesión expirada (24h)
    if (Date.now() - session.timestamp > 86400000) {
      discardExamSession();
      return;
    }

    // ✅ RESTAURACIÓN SEGURA
    mutations.setExamMode('exam');
    mutations.setExamData(session.examData);
    mutations.setAnswers(session.answers || {});

    stopTimer();
    mutations.setTimer({
      interval: null,
      timeLeft: session.timeLeft || 5400
    });

    const home = document.getElementById('exam-selection');
    const exam = document.getElementById('exam-container');
    const banner = document.getElementById('restore-banner');

    if (home) home.classList.add('hidden');
    if (exam) exam.classList.remove('hidden');
    if (banner) banner.classList.add('hidden');

    const titleEl = document.getElementById('main-exam-title');
    if (titleEl) titleEl.textContent = session.examData.title;

    updateTimerDisplay();
    startTimer();
    renderAllQuestions();

    showToast("Sesión restaurada", "success");

  } catch (e) {
    discardExamSession();
  }
}


export function checkSavedSession() {
    updateRestoreBanner();
}

// --- MODO SUPERVIVENCIA ---

export async function startSurvivalMode() {
  document.body.classList.add('mode-survival');

  // NO comprobamos permisos aquí

  mutations.setExamMode('survival');
  mutations.resetExamState();
  mutations.resetSurvival();
  SurvivalEngine.reset(); // 🧹 Limpiamos la cola anterior
  mutations.setSurvivalActive(true);

  // 🧼 LIMPIEZA VISUAL ENTRE PARTIDAS
state.exam.answers = {};
state.survival.isResolving = false;

  // ⏳ Feedback visual de carga
  const overlay = document.getElementById('loading-overlay');
  if(overlay) overlay.classList.remove('hidden');
  
  const question = await SurvivalEngine.nextQuestion();
  
  if(overlay) overlay.classList.add('hidden');

  if (!question) {
    showToast("Error de conexión: No se pudieron cargar preguntas.", "error");
    mutations.resetSurvival();
    document.body.classList.remove('mode-survival');
    return;
  }

  mutations.setSurvivalQuestion(question);

  document.getElementById('exam-selection')?.classList.add('hidden');
  document.getElementById('exam-container')?.classList.remove('hidden');

  // 🛠️ FIX: Actualizar título para Supervivencia
  const titleEl = document.getElementById('main-exam-title');
  const subtitleEl = document.getElementById('main-exam-subtitle');
  if (titleEl) titleEl.textContent = "Modo Supervivencia 💀";
  if (subtitleEl) subtitleEl.textContent = "Resiste todo lo que puedas";

 
  renderSurvivalQuestion();
  showToast("💀 Modo Supervivencia iniciado", "warning");
}



async function fetchRandomQuestionsPool(limit = 50) {
    const supabase = getSupabase();
    if (!supabase) {
        console.warn("Supabase no disponible. Usando preguntas mock.");
        return generateMockQuestions(limit); 
    }

    const { data, error } = await supabase
        .from('questions')
        .select('module, question_text, options, correct_index, explanation, image_url')
        .limit(limit * 2);

    if (error) { console.error("Error Supabase:", error); return []; }
    if (!data || data.length === 0) return [];

    const questions = data.map(q => ({
        question_text: q.question_text,
        options: q.options,
        correct_index: q.correct_index,
        module: q.module,
        explanation: q.explanation,
        image_url: q.image_url
    }));

    questions.sort(() => Math.random() - 0.5);
    return questions.slice(0, limit);
}

function generateMockQuestions(count) {
    const mocks = [];
    for(let i=0; i<count; i++) {
        mocks.push({
            question_text: `Pregunta de Supervivencia #${i+1}. ¿Luz roja sobre verde?`,
            options: ["Pesca", "Práctico", "Vela", "Sin Gobierno"],
            correct_index: 2,
            module: "Reglamento (RIPA)",
            explanation: "Velero: Roja sobre Verde."
        });
    }
    return mocks;
}

// --- RESULTADOS Y FINALIZACIÓN ---

async function saveResultToDB(score, total, examId, examTitle) {
  const supabase = getSupabase();
  if (!supabase || !state.user.data) return;

  // 🛡️ PROTECCIÓN CONTRA ERROR 400
  // Convertimos a número si es posible. Si es texto (ej: 'random-custom'), enviamos null.
  const safeExamId = (examId && !isNaN(examId)) 
    ? parseInt(examId) 
    : null;

  try {
    const payload = {
      user_id: state.user.data.id,
      // exam_title: examTitle || 'Examen', // ⚠️ COMENTADO: Error PGRST204 (Columna no existe en DB)
      score,
      total_questions: total,
      created_at: new Date().toISOString()
    };

    // Solo enviamos exam_id si es un número válido (evita enviar null si la BD no lo permite o strings)
    if (safeExamId !== null) {
        payload.exam_id = safeExamId;
    }

    const { error } = await supabase.from('exam_results').insert(payload);
    if (error) console.error('Error saving result:', error);
  } catch (e) {
    console.error(e);
  }
}

async function saveFailuresToDB(questions, answers, examId) {
    const supabase = getSupabase();
    if (!supabase || !state.user.data) return;

    const failures = extractFailures(questions, answers);
    if (failures.length === 0) return;

    // 🛡️ PROTECCIÓN: Igual que arriba, exam_id debe ser int o null
    const safeExamId = (examId && !isNaN(examId)) 
        ? parseInt(examId) 
        : null;

    const records = failures.map(f => {
        const rec = {
            user_id: state.user.data.id,
            question_id: f.question_id, // Ahora sí tenemos el ID real
            topic: f.topic
        };
        if (safeExamId !== null) rec.exam_id = safeExamId;
        return rec;
    }).filter(r => r.question_id && !isNaN(r.question_id)); // Doble check de seguridad

    if (records.length > 0) {
        await supabase.from('user_failures').insert(records);
    }
}

export async function correctExam() {
    console.log('🧹 clearUserState llamado');

    // 1️⃣ Solo exámenes normales
    if (state.exam.mode !== 'exam' || !state.exam.data?.questions) {
        showToast("No hay ningún examen activo", "warning");
        return;
    }

    // 2️⃣ Detener tiempo y marcar finalizado
    stopTimer();
    mutations.setExamFinished(true);

    // 3️⃣ Calcular resultado
    const { score, total, isPass, reasons } = ExamEngine.calculateResults(
        state.exam.data.questions,
        state.exam.answers
    );

    // 4️⃣ Guardar resultado en BD (si aplica)
    if (state.exam.data.db_id) {
        await saveResultToDB(score, total, state.exam.data.db_id, state.exam.data.title);
        // 🔄 Actualizar racha en segundo plano
        if (state.user.data) loadUserHistorySafe(state.user.data.id);
    }
    
    // 💾 GUARDAR FALLOS (Para el diagnóstico inteligente)
    if (state.user.data) {
        await saveFailuresToDB(state.exam.data.questions, state.exam.answers, state.exam.data.db_id);
    }

    // 5️⃣ UI de resultados (tu modal)
    const titleEl = document.getElementById('result-title');
    const subEl = document.getElementById('result-subtitle');
    const scoreEl = document.getElementById('result-score-val');
    const totalEl = document.getElementById('result-total-val');
    const iconEl = document.getElementById('result-icon-container');
    const feedbackBox = document.getElementById('result-feedback-box');
    const reasonsList = document.getElementById('result-reasons-list');

    if (scoreEl) scoreEl.textContent = score;
    if (totalEl) totalEl.textContent = total;

    if (isPass) {
        if (titleEl) titleEl.textContent = "¡ENHORABUENA!";
        if (subEl) subEl.textContent = "Has superado la prueba.";
        if (iconEl) iconEl.textContent = "🏆";
        if (feedbackBox) feedbackBox.classList.add('hidden');
        AudioService.play('pass');
    } else {
        if (titleEl) titleEl.textContent = "NO APTO";
        if (subEl) subEl.textContent = "Revisa los fallos y sigue practicando.";
        if (iconEl) iconEl.textContent = "⚓";
        AudioService.play('fail');

        if (reasons?.length && reasonsList) {
            feedbackBox?.classList.remove('hidden');
            reasonsList.innerHTML = reasons.map(r => `<li>${r}</li>`).join('');
        } else {
            feedbackBox?.classList.add('hidden');
        }
    }

    // 🧹 LIMPIAR ESTADO PERSISTIDO
if (state.user?.data) {
  clearUserState(state.user.data.id);
}

    renderAllQuestions();
    openResultsModal();
}


function closeResultsModal() {
    const modal = document.getElementById('results-modal');
    if (modal) modal.classList.add('hidden');
}

export function clearCurrentExamSession() {
    mutations.setExamData(null);
    mutations.setAnswers({});
    mutations.setExamFinished(false);
    mutations.setStudyMode(false);
    localStorage.removeItem('per_exam_session');
}

export function discardExamSession() {

     // 🧹 LIMPIAR ESTADO PERSISTIDO EN SUPABASE
if (state.user?.data) {
  clearUserState(state.user.data.id);
}

    clearCurrentExamSession();
    updateRestoreBanner();
    showToast("Sesión anterior descartada.", "info");
}

export function openOfficialPdf() {
    const url = state.exam.data?.pdfUrl;
    if (url) {
        window.open(url, '_blank', 'noopener');
    } else {
        showToast("Este examen no tiene PDF oficial asociado", "info");
    }
}

export function toggleStudyMode() {
    mutations.setStudyMode(!state.exam.isStudyMode);
    const btn = document.getElementById('study-mode-button');
    if (btn) {
        btn.textContent = state.exam.isStudyMode ? "Estudio: ON" : "Estudio: OFF";
        btn.className = state.exam.isStudyMode 
            ? "px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 border border-indigo-600 rounded shadow-sm" 
            : "px-3 py-1.5 text-xs font-bold text-slate-600 border border-slate-200 rounded hover:bg-slate-50 transition";
    }
    renderAllQuestions(); 
}

export function toggleNav() {
    document.getElementById('nav-drawer')?.classList.toggle('open');
    document.getElementById('nav-backdrop')?.classList.toggle('open');
    renderNavigationGrid();
}

export function scrollToNextQuestion() {
    const nextBtn = document.getElementById('next-question-btn');
    if (nextBtn) nextBtn.style.display = 'none';

    const cards = document.querySelectorAll('[id^="question-card-"]');
    if (cards.length === 0) return;

    let currentIndex = 0;
    const center = window.innerHeight / 2;
    let minDiff = Infinity;

    cards.forEach((card, idx) => {
        const rect = card.getBoundingClientRect();
        const cardCenter = rect.top + rect.height / 2;
        const diff = Math.abs(cardCenter - center);
        if (diff < minDiff) {
            minDiff = diff;
            currentIndex = idx;
        }
    });

    const nextIndex = currentIndex + 1;
    if (nextIndex < cards.length) {
        cards[nextIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
        document.getElementById('correct-button-bottom')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

export function jumpToQuestion(idx) {
    const card = document.getElementById(`question-card-${idx}`);
    if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('ring-2', 'ring-blue-500');
        setTimeout(() => card.classList.remove('ring-2', 'ring-blue-500'), 2000);
    }
    toggleNav(); 
}

function renderNavigationGrid() {
    const grid = document.getElementById('question-navigator');
    if (!grid) return;
    grid.innerHTML = '';
    const questions = state.exam.data?.questions || [];
    questions.forEach((q, idx) => {
        const button = document.createElement('button');
        button.textContent = idx + 1;
        button.dataset.action = 'jumpToQuestion';
        button.dataset.index = idx;
        let statusClass = 'w-8 h-8 rounded border flex items-center justify-center text-xs transition-all nav-bubble '; 
        if (state.exam.answers[idx]) statusClass += 'bg-blue-50 border-blue-200 text-blue-600 font-bold';
        else statusClass += 'bg-white border-slate-200 text-slate-600';
        button.className = statusClass;
        grid.appendChild(button);
    });
}

export function updateTimerDisplay() { 
    if (!state.exam?.timer) return;
    const timeLeft = state.exam.timer.timeLeft;
    const h = Math.floor(timeLeft / 3600).toString().padStart(2,'0'); 
    const m = Math.floor((timeLeft % 3600) / 60).toString().padStart(2,'0'); 
    const s = (timeLeft % 60).toString().padStart(2,'0'); 
    const el = document.getElementById('timer-display'); 
    const container = document.getElementById('timer-display-container');
    if (container) container.classList.remove('hidden');
    if (el) el.textContent = `${h}:${m}:${s}`; 
}

export function startTimer() {
    if (!state.exam?.timer) return;
    if (state.exam.timer.interval) return; 
    
    const btn = document.getElementById('timer-button');
    if(btn) btn.innerHTML = "⏸️ Pausar";

    const interval = setInterval(() => {
        if (state.exam.timer.timeLeft > 0) {
            mutations.setTimerTimeLeft(state.exam.timer.timeLeft - 1);
            updateTimerDisplay();
        } else {
            stopTimer();
            showToast("¡Tiempo finalizado!", 'warning');
            correctExam();
        }
    }, 1000);
    mutations.setTimerInterval(interval);
}

export function stopTimer() {
    if (state.exam?.timer?.interval) {
        clearInterval(state.exam.timer.interval);
        mutations.setTimerInterval(null);
        const btn = document.getElementById('timer-button');
        if(btn) btn.innerHTML = "▶️ Reanudar";
    }
}

export function toggleTimer() {
    if (state.exam?.timer?.interval) { stopTimer(); showToast("Examen pausado", "info"); } 
    else { startTimer(); showToast("Examen reanudado", "success"); }
}

function updateProgress() {
    const total = state.exam.data?.questions?.length || 0;
    // Contamos cuántas respuestas hay registradas en el estado
    const answered = Object.keys(state.exam.answers || {}).length;
    
    const el = document.getElementById('progress-count');
    if (el) {
        el.textContent = `${answered}/${total}`;
    }
}