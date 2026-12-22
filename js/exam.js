/**
 * js/exam.js
 * Motor lógico para la gestión de exámenes.
 */
import { state } from './state.js';
import { mutations } from './state/mutations.js';
import { showToast } from './ui/toast.ui.js';
import { openResultsModal, closeResults } from './ui/modals.ui.js';
import { QuestionService, shuffle } from './services/questions.service.js';
import { AudioService } from './services/audio.service.js';
import { ExamEngine, extractFailures, getCorrectOption } from './core/exam.engine.js';
import { SurvivalEngine } from './core/survival.engine.js';
import { renderSurvivalQuestion } from './ui/survival.ui.js';
import { updateRestoreBanner } from './ui/home.ui.js';
import { getSupabase } from './services/supabaseClient.js';
import { showExamScreen } from './ui/navigation.ui.js';
import { showExamCorrectionProgress, hideProgressOverlay } from './ui/progress.ui.js';
import { saveUserState, clearUserState } from './services/userState.service.js';
import { AccessService } from './services/access.service.js';
import { renderSurvivalSummary } from './ui/survival.ui.js';
import { updateVipCounter } from './ui/home.ui.js';
import { DiagnosticService } from './services/diagnostic.service.js';
import { loadUserHistorySafe } from './services/userHistory.service.js';
import { ProModalUI } from './ui/proModal.ui.js';
import { renderResultsRadarChart } from './ui/charts.ui.js';
import { createOptionsGrid } from './ui/question.ui.js';
import { escapeHtml } from './utils/html.js';
import { createExplanationBlock } from './ui/feedback.ui.js';
import { renderDetailedResults } from './ui/results.ui.js';
import confetti from 'canvas-confetti';
import { logger } from './utils/logger.js';
import { track } from './utils/analytics.js';
import { TimerPickerUI } from './ui/timerPicker.ui.js';
import { QuestionTimer } from './ui/questionTimer.ui.js';
import { getLicenseConfig } from './config.js';
import { NotesService } from './services/notes.service.js';
import { openQuestionDocumentViewer } from './ui/documentViewer.ui.js';
import { getQuestionDocumentationState } from './ui/questionDocumentEntry.js';
import { QuestionDocumentsService } from './services/questionDocuments.service.js';
import { initSwipeNavigation } from './ui/swipe.ui.js';

// --- LÓGICA PRINCIPAL ---

/**
 * Muestra u oculta el botón de tablas náuticas según la titulación.
 * Las tablas de correcciones astronómicas solo aplican a Capitán de Yate.
 */
function updateTablesButton() {
  const btn = document.getElementById('tables-btn');
  if (!btn) return;

  const lic = state.exam.licenseType
    || state.exam.data?.licenseType
    || state.exam.data?.license_type
    || state.app.activeLicense;

  if (lic === 'CY') {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

export async function startExam(examKey) {
  AccessService.executeProtectedAction('exam', async () => {
    const examData = state.exams.allExams?.[examKey];
    if (!examData) {
      showToast("Examen no encontrado", "error");
      throw new Error("Examen no encontrado");
    }

    // Determinar license_type del examen
    const licenseType = examData.license_type || 'PER';
    const config = getLicenseConfig(licenseType);

    // Validar que la licencia esté habilitada
    if (!config.enabled) {
      showToast('Este título aún no está disponible', 'info');
      throw new Error('License type not enabled');
    }

    // 1️⃣ Modo examen
    mutations.setExamMode('exam');
    mutations.setExamLicenseType(licenseType);

    // 2️⃣ Reset limpio
    mutations.resetSurvival();
    mutations.resetExamState();

    // 3️⃣ Cargar preguntas si hace falta
    let questions = examData.questions;
    if (!questions || questions.length === 0) {
      questions = await QuestionService.getByExamId(examData.db_id);
      if (!questions?.length) {
        showToast("No se pudieron cargar preguntas", "error");
        throw new Error("No se pudieron cargar las preguntas");
      }
    }

    // Validar cantidad de preguntas esperadas
    if (questions.length !== config.totalQuestions) {
      logger.warn(`Expected ${config.totalQuestions} questions for ${licenseType}, got ${questions.length}`);
    }

    // 4️⃣ Guardar examen completo
    mutations.setExamData({ ...examData, questions, licenseType });
    // 5️⃣ Render
    renderExam();
  });
}

async function renderExam() {
  // Usar transición suave en lugar de toggle brusco
  await showExamScreen();

  // 🛠️ FIX: Actualizar título del examen oficial (evita que se quede el anterior)
  if (state.exam.data) {
      const titleEl = document.getElementById('main-exam-title');
      const subtitleEl = document.getElementById('main-exam-subtitle');
      if (titleEl) titleEl.textContent = state.exam.data.title;
      if (subtitleEl) subtitleEl.textContent = `${state.exam.data.region} · ${state.exam.data.year}`;
  }

  // 📄 DOCUMENTOS OFICIALES: PNB/PER muestran dos; PY/CY pueden mostrar cuatro.
  const pdfContainer = document.getElementById('official-source-container');
  if (pdfContainer && state.exam.data) {
      // PNB/PER tienen un único PDF de preguntas y otro de respuestas.
      // "Genérico" solo identifica el módulo de los exámenes PY/CY.
      const license = String(
          state.exam.data.licenseType
          || state.exam.data.license_type
          || state.exam.licenseType
          || state.app.activeLicense
          || ''
      ).toUpperCase();
      const hasModules = license === 'PY' || license === 'CY';

      const setPdfLabel = (buttonId, label) => {
          const button = document.getElementById(buttonId);
          const text = button?.querySelector('span:last-child');
          if (text) text.textContent = label;
      };

      setPdfLabel(
          'pdf-generic-questions-btn',
          hasModules
              ? 'Examen oficial · Preguntas · Módulo Genérico'
              : 'Examen oficial · Preguntas'
      );
      setPdfLabel(
          'pdf-generic-answers-btn',
          hasModules
              ? 'Plantilla oficial · Respuestas · Módulo Genérico'
              : 'Plantilla oficial · Respuestas'
      );
      setPdfLabel(
          'pdf-navigation-questions-btn',
          'Examen oficial · Preguntas · Módulo de Navegación'
      );
      setPdfLabel(
          'pdf-navigation-answers-btn',
          'Plantilla oficial · Respuestas · Módulo de Navegación'
      );

      const documents = [
          ['pdf-generic-questions-btn', state.exam.data.pdfUrl],
          ['pdf-generic-answers-btn', state.exam.data.solutionsUrl],
          ['pdf-navigation-questions-btn', state.exam.data.pdfUrlNavigation],
          ['pdf-navigation-answers-btn', state.exam.data.solutionsUrlNavigation],
      ];

      let visibleDocuments = 0;
      documents.forEach(([buttonId, url]) => {
          const button = document.getElementById(buttonId);
          if (!button) return;
          const available = Boolean(url);
          button.classList.toggle('hidden', !available);
          if (available) visibleDocuments += 1;
      });

      pdfContainer.classList.toggle('hidden', visibleDocuments === 0);
  }

  // 🛠️ FIX: Selector de temas
  const topicSelect = document.getElementById('topic-select');
  if (topicSelect) {
      topicSelect.value = 'all';
      topicSelect.onchange = (e) => filterModules(e.target.value);
  }

  // 🛠️ FIX: Resetear botón de modo estudio
  const studyBtn = document.getElementById('study-mode-button');
  if (studyBtn) {
      studyBtn.textContent = "Estudio: OFF";
      studyBtn.className = "px-3 py-1.5 text-xs font-bold text-slate-600 border border-slate-200 rounded hover:bg-slate-50 transition";
  }

  // 📚 Disponibilidad de documentación verificada y autorizada (solo consulta)
  await QuestionDocumentsService.annotateAvailability(state.exam.data?.questions || []);

  // 📐 TABLAS NÁUTICAS: solo para Capitán de Yate (correcciones astronómicas)
  updateTablesButton();

  // ✅ FIX Bug 2: Inicializar timer, autosave y swipe también en exámenes oficiales
  stopTimer();
  const chosenSeconds = await TimerPickerUI.show();
  if (chosenSeconds === false) { mutations.resetExamState(); showHomeScreen(); return; }
  mutations.setTimer({ interval: null, timeLeft: chosenSeconds !== null ? chosenSeconds : 5400 });
  mutations.setTimerEnabled(chosenSeconds !== null);

  updateTimerDisplay();
  const timerBtn = document.getElementById('timer-button');
  if (timerBtn) timerBtn.innerHTML = "⏱️ Iniciar";

  renderAllQuestions();
  saveSessionLocal();
  startAutosave();
  initSwipeNavigation();
}


async function launchExamEngine(examData) {

  mutations.setExamMode('exam');
    const homeScreen = document.getElementById('exam-selection');
    const examScreen = document.getElementById('exam-container');
    if (!homeScreen || !examScreen) return;

    const licenseType = examData.license_type || examData.licenseType || state.app.activeLicense || 'PER';
    const config = getLicenseConfig(licenseType);

    if (!config.enabled) {
      showToast('Este título aún no está disponible', 'info');
      throw new Error('License type not enabled');
    }

    mutations.setExamLicenseType(licenseType);
    const normalizedExamData = {
      ...examData,
      license_type: licenseType,
      licenseType
    };
    
    mutations.setExamData(normalizedExamData);
    mutations.setAnswers({});
    mutations.setExamFinished(false);
    mutations.setStudyMode(false);
    stopTimer();

    // Elegir tiempo antes de lanzar
    const chosenSeconds = await TimerPickerUI.show();
    if (chosenSeconds === false) { mutations.resetExamState(); return; }
    mutations.setTimer({ interval: null, timeLeft: chosenSeconds !== null ? chosenSeconds : 5400 });
    mutations.setTimerEnabled(chosenSeconds !== null);

    mutations.setExamFilter('all');

    if (!examData.questions || examData.questions.length === 0) {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) overlay.classList.remove('hidden');
        
        if (normalizedExamData.db_id) {
            const questions = await QuestionService.getByExamId(normalizedExamData.db_id);
            if (questions && questions.length > 0) {
                const examDataWithQuestions = { ...normalizedExamData, questions: questions };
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
    if (titleEl) titleEl.textContent = normalizedExamData.title;
    if (subtitleEl) subtitleEl.textContent = normalizedExamData.region || 'Modo Práctica';

    // 📄 GESTIÓN PDF OFICIAL
    const pdfContainer = document.getElementById('official-source-container');
    if (pdfContainer) {
        if (normalizedExamData.pdfUrl) {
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

    // 📐 TABLAS NÁUTICAS: solo para Capitán de Yate (correcciones astronómicas)
    updateTablesButton();

    // 📚 Disponibilidad documental de las preguntas cargadas (solo consulta)
    await QuestionDocumentsService.annotateAvailability(state.exam.data?.questions || []);

    updateTimerDisplay();
    const timerBtn = document.getElementById('timer-button');
    if (timerBtn) {
        timerBtn.innerHTML = "⏱️ Iniciar";
    }
    renderAllQuestions();
    saveSessionLocal();
    startAutosave();
    initSwipeNavigation();
}

export function filterModules(topic) {
    mutations.setExamFilter(topic);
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
            const licenseType = state.exam.licenseType || state.exam.data?.license_type || 'PER';
            const config = getLicenseConfig(licenseType);
            if (state.exam.data?.questions?.length === config.totalQuestions) {
                const questionNum = idx + 1;
                const foundTopic = config.topics.find(t => questionNum >= t.start && questionNum <= t.end);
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

// Escucha las selecciones de opciones desde el componente de UI
document.addEventListener('option-selected', (e) => {
    const { index, option } = e.detail;
    selectOption(index, option);
});

// Teclas A/B/C/D para responder en modo examen y supervivencia
document.addEventListener('keydown', (e) => {
    if (state.exam.isFinished) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

    const key = e.key.toLowerCase();
    const optionMap = { a: 'a', b: 'b', c: 'c', d: 'd' };
    const option = optionMap[key];
    if (!option) return;

    if (state.exam.mode === 'survival') {
        if (!state.survival.isResolving) handleSurvivalAnswer(option);
        return;
    }

    if (state.exam.mode !== 'exam') return;

    // En modo examen normal: responder la pregunta más visible en pantalla
    const cards = document.querySelectorAll('[id^="question-card-"]');
    if (!cards.length) return;

    let visibleIndex = 0;
    let minDist = Infinity;
    const center = window.innerHeight / 2;
    cards.forEach((card) => {
        const rect = card.getBoundingClientRect();
        const dist = Math.abs(rect.top + rect.height / 2 - center);
        if (dist < minDist) {
            minDist = dist;
            visibleIndex = parseInt(card.id.replace('question-card-', ''), 10);
        }
    });

    handleExamAnswer(visibleIndex, option);
});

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

  if (!state.survival.isActive) return;
  if (state.survival.isResolving) return;

  mutations.setSurvivalResolving(true);

  try {
    const question = state.survival.currentQuestion;
    if (!question) return;

    const correct = getCorrectOption(question);
    const isCorrect = option === correct;

    // 🧾 Guardamos la jugada para que el servidor pueda recalcular la puntuación.
    const questionId = Number(question?.id);
    if (Number.isFinite(questionId)) {
      mutations.addSurvivalAnswer({
        question_id: questionId,
        selected: ['a', 'b', 'c', 'd'].indexOf(String(option).toLowerCase())
      });
    }

    // 👉 FEEDBACK VISUAL
    mutations.setAnswers({ 0: option });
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
    mutations.setAnswers({});

    // 👉 SI SE QUEDÓ SIN VIDAS, TERMINAMOS AQUÍ
    if (state.survival.lives <= 0) {
      endSurvival();
      return;
    }

    // 👉 NUEVA PREGUNTA
    const next = await SurvivalEngine.nextQuestion(state.survival.licenseType || 'PER');
    if (!next) {
      endSurvival();
      return;
    }

    mutations.setSurvivalQuestion(next);
    renderSurvivalQuestion();
  } finally {
    mutations.setSurvivalResolving(false);
  }
}


async function saveSurvivalScore(score) {
    logger.log('🏆 Intentando guardar score:', score, state.user?.data?.email);
  const supabase = getSupabase();
  const licenseType = state.survival.licenseType || state.app.activeLicense || 'PER';

  // Seguridad básica
  if (!supabase || !state.user?.data || score <= 0) return;

  try {
    // 🔒 El servidor recuenta los aciertos con la secuencia de la partida.
    // Ver supabase/migrations/20261207_secure_survival_scores.sql
    const items = (state.survival.answered || []).filter(i => i.selected >= 0);

    if (items.length > 0) {
      const { data, error } = await supabase.rpc('submit_survival_score', {
        p_license_type: licenseType,
        p_items: items
      });

      if (!error) {
        logger.log('Puntuación de supervivencia verificada en servidor:', data);
        track('survival_finished', {
          license: licenseType,
          score: data?.score ?? score,
          is_record: data?.saved === true
        });
        return;
      }

      if (!isMissingRpc(error)) {
        logger.error('submit_survival_score rechazó la partida:', error);
        return;
      }

      logger.warn('Migración de supervivencia pendiente; guardando con el método antiguo.');
    }

    // Obtenemos el mejor score previo del usuario
    const { data: best, error } = await supabase
      .from('survival_scores')
      .select('score')
      .eq('user_id', state.user.data.id)
      .eq('license_type', licenseType)
      .order('score', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      logger.error('Error leyendo récord previo', error);
      return;
    }

    // Si no mejora el récord, no guardamos
    if (best && best.score >= score) return;

    // Guardamos nuevo récord
    await supabase.from('survival_scores').insert({
      user_id: state.user.data.id,
      score: score,
      license_type: licenseType
    });

  } catch (e) {
    logger.error('Error guardando score de supervivencia', e);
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


document.querySelectorAll('[data-action="startTopicPracticeExam"], [data-action="startRandomTest"]')
  .forEach(el => el.classList.remove('hidden'));

document.body.classList.remove('mode-survival');
}




/**
 * Construye el bloque visual con la tabla de mareas de referencia.
 * Los datos proceden de la API oficial del Instituto Hidrográfico de la Marina.
 */
function buildTideTableBlock(data) {
    const wrap = document.createElement('div');
    wrap.className = "mb-4 rounded-lg border border-blue-200 bg-blue-50 overflow-hidden";

    const fecha = (data.date || '').split('-').reverse().join('/');

    const filas = (data.tides || []).map(t => {
        const esPlea = /plea/i.test(t.tipo);
        return `
          <tr class="border-t border-blue-100">
            <td class="py-1.5 px-3 text-xs font-bold ${esPlea ? 'text-blue-700' : 'text-slate-600'}">
              ${esPlea ? 'Pleamar' : 'Bajamar'}
            </td>
            <td class="py-1.5 px-3 text-xs font-mono text-slate-700">${escapeHtml(t.hora)}</td>
            <td class="py-1.5 px-3 text-xs font-mono font-bold text-slate-800">${Number(t.altura).toFixed(3)} m</td>
          </tr>`;
    }).join('');

    wrap.innerHTML = `
      <div class="px-3 py-2 bg-blue-100 flex items-center justify-between gap-2">
        <span class="text-[11px] font-extrabold text-blue-900 uppercase tracking-wide">
          🌊 Tabla de mareas
        </span>
        <span class="text-[10px] text-blue-700 font-bold">
          ${escapeHtml(data.port || '')} · ${escapeHtml(fecha)}
        </span>
      </div>
      <table class="w-full">
        <thead>
          <tr class="text-[10px] uppercase text-blue-700">
            <th class="py-1 px-3 text-left font-bold">Marea</th>
            <th class="py-1 px-3 text-left font-bold">Hora</th>
            <th class="py-1 px-3 text-left font-bold">Altura</th>
          </tr>
        </thead>
        <tbody>${filas}</tbody>
      </table>
      <div class="px-3 py-1.5 bg-blue-50 border-t border-blue-100">
        <span class="text-[10px] text-blue-600">
          Fuente: ${escapeHtml(data.source || 'IHM')}
        </span>
      </div>
    `;

    return wrap;
}

/**
 * Construye el bloque visual con los datos del Almanaque Náutico.
 * Se usa en las preguntas CY de astronomía: el alumno interpola con la tabla
 * de incrementos, igual que con el libro en papel.
 *
 * reference_data.type === 'almanac'
 *   body: 'aries'  → gha_aries_0h
 *         'sun'    → hourly: [{h, gha, dec}]
 *         'star:N' → star, star_number, sha, dec, gha_aries_0h
 */
function buildAlmanacBlock(data) {
    const wrap = document.createElement('div');
    wrap.className = "mb-4 rounded-lg border border-amber-200 bg-amber-50 overflow-hidden";

    const fecha = (data.date || '').split('-').reverse().join('/');
    const esAries = data.body === 'aries';
    const esSol = data.body === 'sun';
    const esEstrella = typeof data.body === 'string' && data.body.startsWith('star');

    const grados = v => {
        const g = ((Number(v) % 360) + 360) % 360;
        const d = Math.floor(g);
        const m = (g - d) * 60;
        return `${d}° ${m.toFixed(1).padStart(4, '0')}′`;
    };

    let cuerpo = '';

    if (esAries) {
        cuerpo = `
          <div class="px-3 py-3">
            <div class="text-[11px] text-amber-800 font-bold mb-1">Horario de Aries a 0h UT</div>
            <div class="font-mono text-lg font-bold text-amber-900">${grados(data.gha_aries_0h)}</div>
            <div class="text-[10px] text-amber-700 mt-2">
              Suma los incrementos de la tabla de incrementos y correcciones para la hora UT del ejercicio.
            </div>
          </div>`;
    } else if (esSol) {
        const filas = (data.hourly || []).map(r => `
          <tr class="border-t border-amber-100">
            <td class="py-0.5 px-2 text-[11px] font-mono text-amber-700">${String(r.h).padStart(2, '0')}h</td>
            <td class="py-0.5 px-2 text-[11px] font-mono font-bold text-amber-900">${grados(r.gha)}</td>
            <td class="py-0.5 px-2 text-[11px] font-mono text-amber-800">${Number(r.dec) >= 0 ? '+' : '−'}${grados(Math.abs(r.dec))}</td>
          </tr>`).join('');
        cuerpo = `
          <div class="max-h-64 overflow-y-auto">
            <table class="w-full">
              <thead class="sticky top-0 bg-amber-100">
                <tr class="text-[10px] uppercase text-amber-700">
                  <th class="py-1 px-2 text-left font-bold">UT</th>
                  <th class="py-1 px-2 text-left font-bold">hG ☉</th>
                  <th class="py-1 px-2 text-left font-bold">Dec ☉</th>
                </tr>
              </thead>
              <tbody>${filas}</tbody>
            </table>
          </div>`;
    } else if (esEstrella) {
        cuerpo = `
          <div class="px-3 py-3 grid grid-cols-2 gap-3">
            <div>
              <div class="text-[10px] text-amber-700 font-bold uppercase">Estrella</div>
              <div class="text-sm font-bold text-amber-900">${escapeHtml(data.star || '')} (nº ${escapeHtml(String(data.star_number || ''))})</div>
            </div>
            <div>
              <div class="text-[10px] text-amber-700 font-bold uppercase">Ángulo sidéreo</div>
              <div class="font-mono text-sm font-bold text-amber-900">${grados(data.sha)}</div>
            </div>
            <div>
              <div class="text-[10px] text-amber-700 font-bold uppercase">Declinación</div>
              <div class="font-mono text-sm font-bold text-amber-900">${Number(data.dec) >= 0 ? '+' : '−'}${grados(Math.abs(data.dec))}</div>
            </div>
            <div>
              <div class="text-[10px] text-amber-700 font-bold uppercase">Aries 0h UT</div>
              <div class="font-mono text-sm font-bold text-amber-900">${grados(data.gha_aries_0h)}</div>
            </div>
          </div>
          <div class="px-3 pb-2 text-[10px] text-amber-700">
            hG★ = horario de Aries a la hora UT + ángulo sidéreo de la estrella.
          </div>`;
    }

    wrap.innerHTML = `
      <div class="px-3 py-2 bg-amber-100 flex items-center justify-between gap-2">
        <span class="text-[11px] font-extrabold text-amber-900 uppercase tracking-wide">
          🧭 Almanaque Náutico
        </span>
        <span class="text-[10px] text-amber-700 font-bold">
          ${escapeHtml(String(data.year || ''))} · ${escapeHtml(fecha)}
        </span>
      </div>
      ${cuerpo}
      <div class="px-3 py-1.5 bg-amber-50 border-t border-amber-100">
        <span class="text-[10px] text-amber-600">Fuente: ${escapeHtml(data.source || 'Almanaque Náutico Perseis')}</span>
      </div>
    `;

    return wrap;
}

/**
 * Aviso cuando el ejercicio necesita material que la app no puede mostrar
 * (carta náutica, Anuario de Mareas pre-2020, Almanaque de una edición
 * concreta). El alumno ve por qué no puede resolverlo y qué le falta.
 */
const MATERIAL_NOTICES = {
    anuario_mareas: {
        icon: '🌊',
        title: 'Necesita el Anuario de Mareas',
        body: 'Este ejercicio se resuelve con la tabla de mareas del día. Para estas fechas no hay datos públicos digitales: usa el Anuario de Mareas en papel del año del examen.',
    },
    almanaque: {
        icon: '🧭',
        title: 'Necesita el Almanaque Náutico',
        body: 'Este ejercicio se resuelve con el Almanaque Náutico del año. Consulta el Almanaque en papel o la sección de tablas de referencia.',
    },
    carta_nautica: {
        icon: '🗺️',
        title: 'Necesita la carta náutica',
        body: 'Este ejercicio se resuelve situándose sobre la carta del Estrecho de Gibraltar, que se entrega con el examen. Con la carta a mano puedes resolverlo: las opciones son válidas tal cual.',
    },
};

function buildMaterialNoticeBlock(kind) {
    const info = MATERIAL_NOTICES[kind];
    if (!info) return null;

    const wrap = document.createElement('div');
    wrap.className = "mb-4 rounded-lg border border-slate-300 bg-slate-100 overflow-hidden";
    wrap.innerHTML = `
      <div class="px-3 py-2 bg-slate-200 flex items-center gap-2">
        <span class="text-sm">${info.icon}</span>
        <span class="text-[11px] font-extrabold text-slate-700 uppercase tracking-wide">${info.title}</span>
      </div>
      <div class="px-3 py-2 text-[11px] text-slate-600 leading-relaxed">${info.body}</div>
    `;
    return wrap;
}

function createQuestionCard(q, index) {
    const card = document.createElement('div');
    card.id = `question-card-${index}`;
    card.className = "mb-8 p-4 bg-slate-50 rounded-xl border border-slate-200 shadow-sm animate-fade-in";

    let topic = q.module || q.module_name || q.topic || q.modulo;

    if (!topic || topic === 'General' || topic === 'Examen Oficial') {
        const licenseType = state.exam.licenseType || state.exam.data?.license_type || 'PER';
        const config = getLicenseConfig(licenseType);
        if (state.exam.data?.questions?.length === config.totalQuestions) {
            const questionNum = index + 1;
            const foundTopic = config.topics.find(t => questionNum >= t.start && questionNum <= t.end);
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
            <span class="bg-blue-100 text-blue-700 text-[10px] font-bold px-2 py-1 rounded uppercase tracking-wider">${escapeHtml(labelText)}</span>
            <div class="flex items-center gap-3">
                <button type="button" class="text-slate-300 hover:text-red-500 transition-colors" data-action="openReportModal" data-index="${index}" title="Reportar error" aria-label="Reportar error en esta pregunta">
                    🚩
                </button>
                <button type="button" class="vip-star-btn text-2xl leading-none focus:outline-none transition-transform active:scale-125 hover:scale-110 text-yellow-500" data-qid="${escapeHtml(q.id)}" aria-label="Guardar pregunta en favoritos">
                    ${starIcon}
                </button>
                <span class="text-slate-400 text-xs">#${index + 1}</span>
            </div>
        </div>
        <h3 class="text-lg font-bold text-slate-800 mb-4">${index + 1}. ${escapeHtml(q.question_text || q.question)}</h3>
    `;

    // 📐 DATOS DE REFERENCIA (p. ej. tabla de mareas oficial del IHM)
    if (q.reference_data && q.reference_data.type === 'tide_table') {
        card.appendChild(buildTideTableBlock(q.reference_data));
    }

    // 🧭 DATOS DEL ALMANAQUE NÁUTICO (CY: Aries, Sol, estrellas)
    if (q.reference_data && q.reference_data.type === 'almanac') {
        card.appendChild(buildAlmanacBlock(q.reference_data));
    }

    // 📋 MATERIAL QUE LA APP NO PUEDE MOSTRAR (carta náutica, Anuario, Almanaque)
    if (q.needs_material && !q.reference_data) {
        const notice = buildMaterialNoticeBlock(q.needs_material);
        if (notice) card.appendChild(notice);
    }

    // 📚 Documentación asociada a esta pregunta: solo se muestra el acceso a
    // material verificado/autorizado o el aviso de que está pendiente.
    // No se altera el contenido del examen ni se mezclan recursos de otras preguntas.
    const docState = getQuestionDocumentationState(q);
    if (docState.visible) {
        const documentBlock = document.createElement('section');
        documentBlock.className = 'qdoc-question-entry';
        const copy = document.createElement('div');
        copy.className = 'qdoc-question-copy';
        const title = document.createElement('strong');
        title.textContent = 'Documentación de apoyo';
        const hint = document.createElement('span');
        hint.textContent = docState.hint;
        copy.append(title, hint);

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'qdoc-question-button';
        button.textContent = docState.buttonLabel;
        button.addEventListener('click', () => openQuestionDocumentViewer(q, index + 1));
        documentBlock.append(copy, button);
        card.appendChild(documentBlock);
    }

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

    // 📷 Imagen de la pregunta (solo en modo flashcard)
    if (q.image_url && state.exam.data?.isFlashcard) {
        const imgContainer = document.createElement('div');
        imgContainer.className = "mb-4 flex justify-center";
        const img = document.createElement('img');
        img.src = q.image_url;
        img.alt = "Imagen de la pregunta";
        img.className = "max-h-48 rounded-lg border border-slate-200 cursor-pointer hover:opacity-90 transition shadow-sm";
        img.loading = "lazy";
        img.addEventListener('click', () => {
            const modal = document.getElementById('image-modal');
            const modalImg = document.getElementById('modal-image-content');
            if (modal && modalImg) {
                modalImg.src = q.image_url;
                modalImg.alt = q.question_text || 'Imagen de la pregunta';
                modal.classList.add('active');
                modal.style.display = 'flex';
            }
        });
        img.addEventListener('error', () => { imgContainer.remove(); });
        imgContainer.appendChild(img);
        card.appendChild(imgContainer);
    }

    card.appendChild(createOptionsGrid(q, index));

    const isAnswered = !!state.exam.answers[index];
    // Feedback activo si: Examen acabado O (Modo Estudio/Supervivencia Y Respondida)
    const showFeedback = state.exam.isFinished || 
  ((state.exam.isStudyMode || state.exam.mode === 'survival') && isAnswered);

    if (showFeedback) {
        const feedback = createExplanationBlock(q);
        if (feedback) card.appendChild(feedback);
    }

    // Nota personal (si la pregunta está marcada o tiene nota)
    if (q.id) {
      const existingNote = NotesService.get(q.id);
      const noteDiv = document.createElement('div');
      noteDiv.className = "mt-3";
      noteDiv.innerHTML = `
        <details class="text-xs" ${existingNote ? 'open' : ''}>
          <summary class="cursor-pointer text-slate-400 hover:text-slate-600 select-none">
            ${existingNote ? '📝 Mi nota' : '📝 Añadir nota'}
          </summary>
          <textarea class="question-note-input w-full mt-1 p-2 border border-slate-200 rounded text-xs resize-none outline-none focus:border-blue-400" rows="2"
            placeholder="Escribe tu nota personal..." data-qid="${escapeHtml(q.id)}">${escapeHtml(existingNote)}</textarea>
        </details>`;
      const textarea = noteDiv.querySelector('textarea');
      textarea.addEventListener('blur', () => {
        NotesService.set(q.id, textarea.value);
      });
      card.appendChild(noteDiv);
    }

    return card;
}

// --- MODOS ---

export async function startRandomTest() {
  const target = arguments[0];
  const params = target?.dataset;

  let count, region;

  if (params && params.count) {
    count = parseInt(params.count, 10);
    region = params.region || 'all';
  } else {
    const countSelect = document.getElementById('random-test-select');
    const regionSelect = document.getElementById('random-region-select');
    count = countSelect ? parseInt(countSelect.value) : 10;
    region = regionSelect ? regionSelect.value : 'all';
  }

  if (count > 15 && !state.user.isPremium) {
    ProModalUI.show('simulacro_extended');
    return;
  }

  AccessService.executeProtectedAction('simulacro', async () => {

    const licenseType = state.app.activeLicense || 'PER';
    const regionName = region === 'all' ? 'Toda España' : region;
    showToast(`Generando test: ${count} pregs. (${regionName})...`, "info");
    const questions = await QuestionService.getRandom(count, region, licenseType);

    if (questions && questions.length > 0) {
      const randomExam = {
        title: `Aleatorio ${licenseType}: ${regionName}`,
        region: regionName,
        year: new Date().getFullYear(),
        questions: questions,
        db_id: 'random-custom',
        license_type: licenseType
      };
      await launchExamEngine(randomExam);
    } else {
      showToast("No se encontraron preguntas con esos criterios.", "warning");
      throw new Error("No se encontraron preguntas para el test aleatorio");
    }
  });
}

export async function startTopicPracticeExam() {
  const target = arguments[0];
  const params = target?.dataset;

  let topic, region, limit, mode;

  if (params && params.topic) {
    topic = params.topic;
    region = params.region || 'all';
    limit = parseInt(params.limit, 10) || 10;
    mode = params.mode || 'all';
  } else {
    const topicSelect = document.getElementById('topic-practice-select');
    const regionSelect = document.getElementById('topic-region-select');
    const countSelect = document.getElementById('topic-count-select');
    const modeSelect = document.getElementById('topic-mode-select');
    topic = topicSelect?.value;
    region = regionSelect?.value || 'all';
    limit = countSelect ? parseInt(countSelect.value, 10) : 10;
    mode = modeSelect?.value || 'all';
  }

  if (limit > 15 && !state.user.isPremium) {
    ProModalUI.show('topic_extended');
    return;
  }

  AccessService.executeProtectedAction('topic', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    logger.log('📚 Práctica por tema:', { topic, region, limit, mode, licenseType });

    if (!topic) {
      showToast('Selecciona un tema para empezar', 'warning');
      throw new Error("No se seleccionó ningún tema");
    }
    let questions = [];
    if (mode === 'failures' || mode === 'mix') {
      const allFailures = state.history?.allHistoricalFailures || [];
      const topicFailures = allFailures.filter(f =>
        f.topic?.toLowerCase().includes(topic.toLowerCase()) &&
        ((f.license_type || f.licenseType || 'PER') === licenseType)
      );
      const failureIds = [...new Set(topicFailures.map(f => f.question_id))];
      logger.log('🧩 Fallos detectados:', failureIds);

      if (mode === 'failures') {
        if (failureIds.length === 0) {
          showToast(`No tienes fallos en ${topic}. ¡Perfecto!`, 'success');
          questions = await QuestionService.getByTopic(topic, limit, region, licenseType);
        } else {
          questions = await QuestionService.getByIds(failureIds.slice(0, limit), licenseType);
        }
      } else { // mode === 'mix'
        const failLimit = Math.floor(limit / 2);
        const failuresList = failureIds.length > 0 ? await QuestionService.getByIds(failureIds.slice(0, failLimit), licenseType) : [];
        // ✅ CORREGIDO: El límite de preguntas de la DB se ajusta para completar el total.
        const dbLimit = limit - failuresList.length;
        const dbQuestions = await QuestionService.getByTopic(topic, dbLimit, region, licenseType);
        questions = [...failuresList, ...dbQuestions].sort(() => Math.random() - 0.5);
      }
    } else { // mode === 'all'
      questions = await QuestionService.getByTopic(topic, limit, region, licenseType);
    }

    if (!questions || questions.length === 0) {
      showToast('No se encontraron preguntas para este tema', 'warning');
      throw new Error("No se encontraron preguntas para el tema");
    }

    const modeTitle = mode === 'failures' ? 'Repaso de Fallos' : mode === 'mix' ? 'Entrenamiento Híbrido' : 'Práctica';
    const examData = {
      title: `${modeTitle}: ${topic}`,
      region: region === 'all' ? 'Nacional' : region,
      year: new Date().getFullYear(),
      questions,
      license_type: licenseType
    };
    logger.log('🚀 Lanzando examen con:', examData.title);
    await launchExamEngine(examData);
  });
}

export async function startSavedQuestionsExam() {
  AccessService.executeProtectedAction('vip_review', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    const ids = state.history.vipReview?.starredIds || [];
    if (ids.length === 0) {
      showToast("No tienes preguntas marcadas ⭐", "info");
      return; // No es un error, no se cobra uso.
    }
    const questions = await QuestionService.getByIds(ids, licenseType);
    if (!questions || questions.length === 0) {
      showToast("Error cargando preguntas VIP", "error");
      throw new Error("Error al cargar preguntas VIP");
    }
    const examData = { title: `Repaso VIP ${licenseType} ⭐`, region: "Tus Favoritas", year: new Date().getFullYear(), questions: questions, license_type: licenseType };
    logger.log('🚀 Lanzando examen con:', examData.title);
    await launchExamEngine(examData);
  });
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
    AccessService.executeProtectedAction('national_mix', async () => {
        const licenseType = state.app.activeLicense || 'PER';
        const countSelect = document.getElementById('random-test-select');
        const count = countSelect ? parseInt(countSelect.value) : 45;
        showToast(`Generando Mix Nacional ${licenseType} (${count} pregs.)...`, "info");
        const questions = await QuestionService.getRandom(count, 'all', licenseType);

        if (questions && questions.length > 0) {
            const randomExam = { title: `Mix Nacional ${licenseType}`, region: "Todas las CC.AA.", year: new Date().getFullYear(), questions: questions, db_id: 'mix-national', license_type: licenseType };
            await launchExamEngine(randomExam);
        } else {
            showToast("Error conectando con la base de datos", "error");
            throw new Error("Error al obtener preguntas para Mix Nacional");
        }
    });
}

export async function startFailurePracticeExam() {
    AccessService.executeProtectedAction('diagnostic', async () => {
        const licenseType = state.app.activeLicense || 'PER';
        closeResults(); // 1️⃣ Cerrar modal de resultados para ver el examen
        const failures = (state.history.allHistoricalFailures || []).filter(f => (f.license_type || f.licenseType || 'PER') === licenseType);
        if (!failures || failures.length === 0) { 
            showToast("Aún no tienes fallos registrados 👍", "info"); 
            return; 
        }
        showToast("Analizando tus puntos débiles...", "info");
        const ids = DiagnosticService.getSmartFailureMix(failures);
        if (ids.length === 0) { 
            showToast("No hay preguntas válidas para practicar", "warning"); 
            return; 
        }
        const questions = await QuestionService.getByIds(ids, licenseType);
        if (!questions || questions.length === 0) { 
            showToast("No se pudieron cargar las preguntas", "error"); 
            throw new Error("No se pudieron cargar las preguntas de fallos");
        }
        const examData = { title: `Repaso Inteligente ${licenseType}`, region: "Tus Puntos Débiles", year: new Date().getFullYear(), questions, license_type: licenseType };
        await launchExamEngine(examData);
    });
}

export async function retryCurrentExamFailures() {
    AccessService.executeProtectedAction('diagnostic', async () => {
        closeResults();

        if (!state.exam.data || !state.exam.data.questions) {
            showToast("No hay datos de examen para repasar.", "warning");
            return;
        }

        // Extraemos los fallos del examen ACTUAL
        const failures = extractFailures(state.exam.data.questions, state.exam.answers);

        if (failures.length === 0) {
            showToast("¡No tuviste fallos en este examen!", "success");
            return;
        }

        // Filtramos las preguntas originales que coinciden con los fallos
        const failedIds = new Set(failures.map(f => f.question_id));
        const questionsToRetry = state.exam.data.questions.filter((q, index) => {
            const id = q.id || `${q.exam_id || 'local'}-${index}`;
            return failedIds.has(id);
        });

        const licenseType = state.exam.licenseType || state.exam.data?.license_type || 'PER';
        const examData = { title: "Repaso: Fallos Recientes", region: "Tus Errores", year: new Date().getFullYear(), questions: questionsToRetry, license_type: licenseType };
        await launchExamEngine(examData);
    });
}

export async function startSmartRepetition() {
    AccessService.executeProtectedAction('smart_repetition', async () => {
        const licenseType = state.app.activeLicense || 'PER';
        const failures = (state.history.allHistoricalFailures || []).filter(f => (f.license_type || f.licenseType || 'PER') === licenseType);
        if (!failures || failures.length === 0) { 
            showToast("No hay datos suficientes para el algoritmo SRS", "info"); 
            return; 
        }

        showToast("🧠 Calculando ruta de aprendizaje óptima...", "info");
        const ids = DiagnosticService.getSmartRepetitionIds(failures);
        
        const questions = await QuestionService.getByIds(ids, licenseType);
        if (!questions || questions.length === 0) { 
            showToast("Error cargando preguntas inteligentes", "error"); 
            throw new Error("No se pudieron cargar las preguntas para repetición inteligente");
        }
        const examData = { title: `Repetición Inteligente ${licenseType}`, region: "Algoritmo SRS", year: new Date().getFullYear(), questions, license_type: licenseType };
        await launchExamEngine(examData);
    });
}

export async function startLastWeekMode() {
    AccessService.executeProtectedAction('last_week', async () => {
        const licenseType = state.app.activeLicense || 'PER';
        showToast("🔥 Iniciando protocolo de Recta Final...", "warning");

        // ESTRATEGIA: Cargar preguntas de temas "Killer" (Eliminatorios + Carta)
        // RIPA (10), Balizamiento (5), Carta (5), Maniobra (5), Seguridad (5) = 30 preguntas intensas
        const p1 = QuestionService.getByTopic("Reglamento", 10, 'all', licenseType);
        const p2 = QuestionService.getByTopic("Balizamiento", 5, 'all', licenseType);
        const p3 = QuestionService.getByTopic("Carta", 5, 'all', licenseType);
        const p4 = QuestionService.getByTopic("Maniobra", 5, 'all', licenseType);
        const p5 = QuestionService.getByTopic("Seguridad", 5, 'all', licenseType);
        const results = await Promise.all([p1, p2, p3, p4, p5]);
        const questions = results.flat().sort(() => Math.random() - 0.5);
        if (questions.length === 0) {
            showToast("Error cargando preguntas de alta intensidad", "error");
            throw new Error("No se pudieron cargar las preguntas para el modo última semana");
        }
        const examData = { 
            title: "🔥 Recta Final", 
            region: "Alta Intensidad", 
            year: new Date().getFullYear(), 
            questions,
            license_type: licenseType
        };
        await launchExamEngine(examData);
        // ⏱️ PRESIÓN EXTRA: Reducir tiempo (30 mins para 30 preguntas = 1 min/preg)
        stopTimer();
        mutations.setTimer({ interval: null, timeLeft: 30 * 60 });
        updateTimerDisplay();
    });
}

export async function startOfficialSimulacro() {
  AccessService.executeProtectedAction('simulacro', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    const config = getLicenseConfig(licenseType);
    showToast(`⏱️ Simulacro oficial ${licenseType}: ${config.totalQuestions} preguntas, ${config.timeLimit / 60} minutos...`, "info");

    const questions = await QuestionService.getRandom(config.totalQuestions, 'all', licenseType);
    if (!questions || questions.length === 0) {
      showToast("No se pudieron cargar las preguntas", "error");
      return;
    }

    const examData = {
      title: `Simulacro Oficial ${licenseType}`,
      region: "Condiciones Reales",
      year: new Date().getFullYear(),
      questions,
      license_type: licenseType
    };
    await launchExamEngine(examData);
    // Forzar timer al tiempo oficial sin preguntar
    stopTimer();
    mutations.setTimer({ interval: null, timeLeft: config.timeLimit });
    mutations.setTimerEnabled(true);
    updateTimerDisplay();
    startTimer();
  });
}

export async function startDifficultyExam(target) {
  const difficulty = target?.dataset?.difficulty || 'hard';

  if (!state.user.isPremium) {
    ProModalUI.show('difficulty_mode');
    return;
  }

  AccessService.executeProtectedAction('simulacro', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    const failures = state.history.allHistoricalFailures || [];

    // Contar fallos por question_id para determinar dificultad
    const failCount = {};
    failures.forEach(f => {
      if (f.question_id) failCount[f.question_id] = (failCount[f.question_id] || 0) + 1;
    });

    // Obtener pool de preguntas
    const allQuestions = await QuestionService.getRandom(100, 'all', licenseType);
    if (!allQuestions || allQuestions.length === 0) {
      showToast("No se pudieron cargar las preguntas", "error");
      return;
    }

    let filtered;
    if (difficulty === 'hard') {
      // Preguntas más falladas (aparecen en historial de fallos)
      const hardIds = new Set(Object.keys(failCount));
      filtered = allQuestions.filter(q => hardIds.has(String(q.id)));
      // Si no hay suficientes de las falladas, completar con las que no se han visto
      if (filtered.length < 15) {
        const unseen = allQuestions.filter(q => !hardIds.has(String(q.id)));
        filtered = [...filtered, ...unseen.slice(0, 20 - filtered.length)];
      }
    } else {
      // Preguntas fáciles: las que NUNCA has fallado
      const hardIds = new Set(Object.keys(failCount));
      filtered = allQuestions.filter(q => !hardIds.has(String(q.id)));
    }

    filtered = filtered.slice(0, 20);
    if (filtered.length === 0) {
      showToast("No hay suficientes preguntas para este modo", "warning");
      return;
    }

    const label = difficulty === 'hard' ? 'Difícil' : 'Fácil';
    const examData = {
      title: `Test ${label}: ${licenseType}`,
      region: `Nivel ${label}`,
      year: new Date().getFullYear(),
      questions: filtered,
      license_type: licenseType
    };
    await launchExamEngine(examData);
  });
}

export async function startFlashcardsMode() {
  AccessService.executeProtectedAction('topic', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    showToast("🎴 Cargando flashcards de señales y balizamiento...", "info");

    // Cargar solo preguntas CON imagen de cada módulo
    const [balizas, luces, senales] = await Promise.all([
      QuestionService.getByTopicWithImages("Balizamiento", 20, licenseType),
      QuestionService.getByTopicWithImages("Luces", 15, licenseType),
      QuestionService.getByTopicWithImages("Señales", 10, licenseType),
    ]);

    const sorted = shuffle([...(balizas || []), ...(luces || []), ...(senales || [])]).slice(0, 25);

    if (sorted.length === 0) {
      showToast("No se encontraron preguntas de señales", "warning");
      return;
    }

    const examData = {
      title: "🎴 Flashcards: Señales y Balizamiento",
      region: "Luces, Marcas y Señales de Día",
      year: new Date().getFullYear(),
      questions: sorted,
      license_type: licenseType,
      isFlashcard: true
    };
    await launchExamEngine(examData);
    // Activar modo estudio automáticamente para feedback inmediato
    mutations.setStudyMode(true);
    const btn = document.getElementById('study-mode-button');
    if (btn) {
      btn.textContent = "Estudio: ON";
      btn.className = "px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 border border-indigo-600 rounded shadow-sm";
    }
    renderAllQuestions();
  });
}

export async function startFlashcardsRIPAMode() {
  AccessService.executeProtectedAction('topic', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    showToast("🚢 Cargando flashcards RIPA...", "info");

    // Cargar solo preguntas CON imagen del módulo RIPA
    const ripaConImagen = await QuestionService.getByTopicWithImages("RIPA", 30, licenseType);

    const sorted = ripaConImagen || [];

    if (sorted.length === 0) {
      showToast("No se encontraron preguntas RIPA con imagen", "warning");
      return;
    }

    const examData = {
      title: "🚢 Flashcards: Luces y Señales RIPA",
      region: "Reglamento Internacional para Prevenir Abordajes",
      year: new Date().getFullYear(),
      questions: sorted,
      license_type: licenseType,
      isFlashcard: true
    };
    await launchExamEngine(examData);
    mutations.setStudyMode(true);
    const btn = document.getElementById('study-mode-button');
    if (btn) {
      btn.textContent = "Estudio: ON";
      btn.className = "px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 border border-indigo-600 rounded shadow-sm";
    }
    renderAllQuestions();
  });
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

let _autosaveInterval = null;
let _offlineSyncHandler = null;

function startAutosave() {
  stopAutosave();
  _autosaveInterval = setInterval(() => {
    saveSessionLocal();
    if (navigator.onLine) persistExamState();
  }, 30000);

  _offlineSyncHandler = () => {
    if (navigator.onLine && state.exam.mode === 'exam' && state.exam.data) {
      persistExamState();
    }
  };
  window.addEventListener('online', _offlineSyncHandler);
}

function stopAutosave() {
  if (_autosaveInterval) {
    clearInterval(_autosaveInterval);
    _autosaveInterval = null;
  }
  if (_offlineSyncHandler) {
    window.removeEventListener('online', _offlineSyncHandler);
    _offlineSyncHandler = null;
  }
}



let _restorationInProgress = false;

export async function restoreExamSession() {
  if (_restorationInProgress) return;
  _restorationInProgress = true;

  const saved = localStorage.getItem('per_exam_session');
  if (!saved) {
    _restorationInProgress = false;
    return;
  }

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

    // Transición suave a pantalla de examen
    await showExamScreen();

    const banner = document.getElementById('restore-banner');
    if (banner) banner.classList.add('hidden');

    const titleEl = document.getElementById('main-exam-title');
    if (titleEl) titleEl.textContent = session.examData.title;

    // 📚 La disponibilidad documental puede haber cambiado desde la sesión guardada
    await QuestionDocumentsService.annotateAvailability(session.examData?.questions || []);

    updateTimerDisplay();
    renderAllQuestions();

    const timerBtn = document.getElementById('timer-button');
    if (timerBtn) {
        timerBtn.innerHTML = "⏱️ Iniciar";
    }

    showToast("Sesión restaurada", "success");

  } catch (e) {
    discardExamSession();
  } finally {
    _restorationInProgress = false;
  }
}


export function checkSavedSession() {
    updateRestoreBanner();
}

// --- MODO SUPERVIVENCIA ---

export async function startSurvivalMode() {
  AccessService.executeProtectedAction('survival', async () => {
    const licenseType = state.app.activeLicense || 'PER';
    const config = getLicenseConfig(licenseType);

    if (!config.enabled) {
      showToast('Este título aún no está disponible', 'info');
      throw new Error('License type not enabled');
    }

    document.body.classList.add('mode-survival');

    mutations.setExamMode('survival');
    mutations.setSurvivalLicenseType(licenseType);
    mutations.resetExamState();
    mutations.resetSurvival();
    SurvivalEngine.reset(); // 🧹 Limpiamos la cola anterior
    mutations.setSurvivalActive(true);

    // 🧼 LIMPIEZA VISUAL ENTRE PARTIDAS
    mutations.setAnswers({});
    mutations.setSurvivalResolving(false);

    // ⏳ Feedback visual de carga
    const overlay = document.getElementById('loading-overlay');
    if(overlay) overlay.classList.remove('hidden');
    
    const question = await SurvivalEngine.nextQuestion(licenseType);
    
    if(overlay) overlay.classList.add('hidden');

    if (!question) {
      showToast("Error de conexión: No se pudieron cargar preguntas.", "error");
      mutations.resetSurvival();
      document.body.classList.remove('mode-survival');
      throw new Error("No se pudieron cargar preguntas para Supervivencia");
    }

    mutations.setSurvivalQuestion(question);

    // Transición suave a pantalla de examen
    await showExamScreen();

    const titleEl = document.getElementById('main-exam-title');
    const subtitleEl = document.getElementById('main-exam-subtitle');
    if (titleEl) titleEl.textContent = "Modo Supervivencia 💀";
    if (subtitleEl) subtitleEl.textContent = "Resiste todo lo que puedas";
   
    renderSurvivalQuestion();
    showToast("💀 Modo Supervivencia iniciado", "warning");
  });
}

// --- RESULTADOS Y FINALIZACIÓN ---

/**
 * Convierte el examen en la lista que espera submit_exam_result():
 * [{ question_id, selected }] con selected 0-3, o null si no se respondió.
 * Las respuestas visibles son letras ('a'-'d'), así que se traducen aquí.
 */
function buildAnswerItems() {
  const questions = state.exam?.data?.questions || [];
  const answers = state.exam?.answers || {};
  const letters = ['a', 'b', 'c', 'd'];
  const items = [];

  questions.forEach((q, index) => {
    const questionId = Number(q?.id);
    if (!Number.isFinite(questionId)) return;

    const raw = answers[index];
    let selected = null;

    if (raw !== undefined && raw !== null) {
      const asNumber = Number(raw);
      selected = Number.isInteger(asNumber) && asNumber >= 0 && asNumber <= 3
        ? asNumber
        : letters.indexOf(String(raw).toLowerCase());
      if (selected < 0) selected = null;
    }

    items.push({ question_id: questionId, selected });
  });

  return items;
}

/** true cuando la migración de 20261207 aún no está aplicada en la BD. */
function isMissingRpc(error) {
  const code = error?.code || '';
  const message = error?.message || '';
  return code === 'PGRST202' || /could not find the function|submit_(?:exam_result|survival_score).*does not exist/i.test(message);
}

async function saveResultToDB(score, total, examId, examTitle) {
  const supabase = getSupabase();
  if (!supabase || !state.user.data) return;

  // 🛡️ PROTECCIÓN CONTRA ERROR 400
  // Convertimos a número si es posible. Si es texto (ej: 'random-custom'), enviamos null.
  const safeExamId = (examId && !isNaN(examId))
    ? parseInt(examId)
    : null;

  const licenseType = state.exam.licenseType || 'PER';
  // `mode` permite validar los límites diarios en el servidor. Antes no se
  // guardaba y el contador server-side siempre daba 0.
  const mode = state.exam.usageType || state.exam.mode || 'exam';

  try {
    // 🔒 La nota la calcula el servidor comparando con questions.correct_index.
    // Ver supabase/migrations/20261207_secure_exam_results.sql
    const items = buildAnswerItems();

    if (items.length > 0) {
      const { data, error } = await supabase.rpc('submit_exam_result', {
        p_exam_id: safeExamId,
        p_license_type: licenseType,
        p_mode: mode,
        p_items: items
      });

      if (!error) {
        logger.log('Resultado verificado en servidor:', data);
        track('exam_finished', {
          mode,
          license: licenseType,
          score: data?.score ?? score,
          total: data?.total ?? total
        });
        return;
      }

      if (!isMissingRpc(error)) {
        logger.error('submit_exam_result rechazó el resultado:', error);
        if (String(error.message || '').includes('daily_limit_reached')) {
          showToast('Has llegado al límite de hoy. Vuelve mañana o pásate a PRO.', 'info', 6000);
        }
        return;
      }

      logger.warn('Migración 20261207 pendiente; guardando con el método antiguo.');
    }

    const payload = {
      user_id: state.user.data.id,
      // exam_title: examTitle || 'Examen', // ⚠️ COMENTADO: Error PGRST204 (Columna no existe en DB)
      score,
      total_questions: total,
      license_type: licenseType,
      mode,
      created_at: new Date().toISOString()
    };

    // Solo enviamos exam_id si es un número válido (evita enviar null si la BD no lo permite o strings)
    if (safeExamId !== null) {
        payload.exam_id = safeExamId;
    }

    let { error } = await supabase.from('exam_results').insert(payload);

    // Compatibilidad: si la migración que añade `mode` aún no se aplicó,
    // reintentamos sin la columna para no perder el resultado.
    if (error) {
        const modeColumnMissing = error.code === 'PGRST204' || /\bmode\b/i.test(error.message || '');

        if (modeColumnMissing) {
            const { mode: _mode, ...legacyPayload } = payload;
            const retry = await supabase.from('exam_results').insert(legacyPayload);
            error = retry.error;
        }
    }

    if (error) {
      logger.error('Error saving result:', error);
    } else {
      track('exam_finished', { mode, license: licenseType, score, total });
    }
  } catch (e) {
    logger.error('Error en saveResultToDB:', e);
  }
}

async function saveFailuresToDB(questions, answers, examId) {
    const supabase = getSupabase();
    if (!supabase || !state.user.data) return;

    const failures = extractFailures(questions, answers);
    if (failures.length === 0) return;

    // user_failures.exam_id es TEXT en la BD (no bigint), así que
    // guardamos el examId como string directamente. null si no hay.
    const safeExamId = examId ? String(examId) : null;

    const licenseType = state.exam.licenseType || 'PER';

    const records = failures.map(f => {
        const rec = {
            user_id:     state.user.data.id,
            question_id: f.id,
            topic:       f.module || f.topic || 'General',
            license_type: licenseType
        };
        if (safeExamId !== null) rec.exam_id = safeExamId;
        return rec;
    }).filter(r => r.question_id != null);

    if (records.length > 0) {
        await supabase.from('user_failures').insert(records);
    }
}

export function filterResultsFailures(target) {
    const filter = target.dataset.filter;
    if (!filter) return;

    // 1. Actualizar UI de botones (Estilos)
    const container = document.getElementById('results-filter-container');
    if (container) {
        const buttons = container.querySelectorAll('button');
        buttons.forEach(btn => {
            // Reset a estado inactivo base
            btn.className = 'results-filter-btn text-slate-500 flex-1 px-4 py-2 text-sm font-bold rounded-md transition-all';
            // Añadir hovers específicos según el tipo
            if (btn.dataset.filter === 'all') btn.classList.add('hover:bg-blue-50', 'hover:text-blue-600');
            if (btn.dataset.filter === 'failed') btn.classList.add('hover:bg-red-50', 'hover:text-red-600');
            if (btn.dataset.filter === 'unanswered') btn.classList.add('hover:bg-amber-50', 'hover:text-amber-600');
        });

        // Estilo ACTIVO según el filtro seleccionado
        target.classList.remove('text-slate-500', 'hover:bg-blue-50', 'hover:text-blue-600', 'hover:bg-red-50', 'hover:text-red-600', 'hover:bg-amber-50', 'hover:text-amber-600');
        target.classList.add('shadow-md', 'text-white');
        
        if (filter === 'all') target.classList.add('bg-blue-600');
        else if (filter === 'failed') target.classList.add('bg-red-600');
        else if (filter === 'unanswered') target.classList.add('bg-amber-500');
    }

    // 2. Filtrar cartas
    const allCards = document.querySelectorAll('#results-content .review-card');
    allCards.forEach(card => {
        let show = false;
        if (filter === 'all') {
            show = true;
        } else if (filter === 'failed') {
            // Solo fallos rojos (excluye blancos)
            if (card.classList.contains('review-failed') && !card.classList.contains('review-unanswered')) {
                show = true;
            }
        } else if (filter === 'unanswered') {
            if (card.classList.contains('review-unanswered')) {
                show = true;
            }
        }

        if (show) card.classList.remove('hidden');
        else card.classList.add('hidden');
    });

    const msgs = {
        all: "Mostrando todo",
        failed: "Mostrando errores",
        unanswered: "Mostrando preguntas en blanco"
    };
    showToast(msgs[filter], "info");
}

export async function correctExam() {
  logger.log('🧹 Correcting exam...');
  stopAutosave();

  // Mostrar progress overlay con steps
  const progress = showExamCorrectionProgress();

  try {
      // 🛡️ COMPROBACIÓN DE SEGURIDAD
      if (!state.exam.data || !state.exam.data.questions) {
          hideProgressOverlay();
          showToast("No hay datos de examen para corregir.", "warning");
          return;
      }

      // 1️⃣ Solo exámenes normales
      if (state.exam.mode !== 'exam' || !state.exam.data?.questions) {
          hideProgressOverlay();
          showToast("No hay ningún examen activo", "warning");
          return;
      }

      // 2️⃣ Detener tiempo y marcar finalizado
      stopTimer();
      mutations.setExamFinished(true);

      // 3️⃣ Calcular resultado
      progress.updateStep('Analizando respuestas', 'done');
      progress.updateStep('Calculando puntuación', 'active');

      await new Promise(resolve => setTimeout(resolve, 300)); // Breve delay para feedback visual

      const { score, total, isPass, reasons, topicStats } = ExamEngine.calculateResults(
          state.exam.data.questions,
          state.exam.answers
      );

      progress.updateStep('Calculando puntuación', 'done');
      progress.updateStep('Identificando temas fallados', 'active');

      await new Promise(resolve => setTimeout(resolve, 300));

      // 4️⃣ Guardar resultado (también en prácticas, para validar límites en servidor)
      progress.updateStep('Identificando temas fallados', 'done');
      progress.updateStep('Guardando resultados', 'active');

      if (state.user.data) {
          await saveResultToDB(score, total, state.exam.data.db_id, state.exam.data.title);
      }

      // 5️⃣ Guardar fallos (ANTES de recargar historial)
      if (state.user.data) {
          await saveFailuresToDB(state.exam.data.questions, state.exam.answers, state.exam.data.db_id);
      }

      // 6️⃣ Recargar historial para tener datos frescos (Racha + Nuevos Fallos)
      if (state.user.data) {
          await loadUserHistorySafe(state.user.data.id);
      }

      progress.updateStep('Guardando resultados', 'done');

      // 5️⃣ UI de resultados (NUEVO MODAL)
      const titleEl = document.getElementById('result-title');
      if (titleEl) titleEl.textContent = isPass ? "Resultados: ¡APTO!" : "Resultados: NO APTO";

      // Mostrar puntuación + comparativa
      const scoreEl = document.getElementById('result-score');
      if (scoreEl) {
        const percentage = ((score / total) * 100).toFixed(1);
        let compareText = '';
        // Calcular percentil entre los exámenes del usuario
        const allHistory = state.history.examHistoryCache || [];
        if (allHistory.length >= 3) {
          const scores = allHistory.map(h => {
            const s = h.score !== undefined ? h.score : h.general_correct;
            const t = h.total_questions !== undefined ? h.total_questions : h.general_total;
            return t > 0 ? (s / t) * 100 : 0;
          });
          const betterThan = scores.filter(s => parseFloat(percentage) > s).length;
          const percentile = Math.round((betterThan / scores.length) * 100);
          if (percentile > 50) {
            compareText = ` · Mejor que el ${percentile}% de tus intentos`;
          }
        }
        scoreEl.textContent = `Puntuación: ${score}/${total} (${percentage}%)${compareText}`;
      }

      // Renderizar gráfica y desglose
      renderResultsRadarChart(topicStats);
      renderDetailedResults();

      // Botón "Repetir Fallos"
      const retryBtn = document.getElementById('modal-retry-btn');
      const hasFailures = score < total;
      if (retryBtn) {
          retryBtn.classList.toggle('hidden', !hasFailures);
      }

      if (isPass) {
          AudioService.play('pass');
          const confettiContainer = document.getElementById('confetti-container');
          if (confettiContainer) {
              confettiContainer.classList.remove('hidden');
              confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 }, zIndex: 71 });
              setTimeout(() => confettiContainer.classList.add('hidden'), 4000);
          }
      } else {
          AudioService.play('fail');
      }

      // 🧹 LIMPIAR ESTADO PERSISTIDO
      if (state.user?.data) {
        clearUserState(state.user.data.id);
      }

      // Breve pausa para ver el último step completado
      await new Promise(resolve => setTimeout(resolve, 500));

      // Ocultar progress overlay
      hideProgressOverlay();

      openResultsModal();
  } catch (error) {
      logger.error("❌ Error fatal durante la corrección:", error);
      hideProgressOverlay();
      showToast("Hubo un error al corregir el examen.", "error");
  }
}


// ✅ FIX Bug 4: closeResultsModal eliminada — se usa closeResults de modals.ui.js

export async function shareResults() {
  const data = state.exam.data;
  if (!data) return;

  const questions = data.questions || [];
  const answers = state.exam.answers || {};
  const results = ExamEngine.calculateResults(questions, answers);
  const emoji = results.isPass ? '✅' : '❌';
  const title = data.title || 'Examen PER';

  const text = `${emoji} ${title}\n⚓ Nota: ${results.score}/${results.total}\n${results.isPass ? '🎉 ¡APTO!' : '📚 Sigo practicando...'}\n\n📱 Náutica Recreo España`;

  if (navigator.share) {
    try {
      await navigator.share({ title: 'Mi resultado PER', text });
    } catch (e) {
      if (e.name !== 'AbortError') copyToClipboard(text);
    }
  } else {
    copyToClipboard(text);
  }
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    showToast('📋 Resultado copiado al portapapeles', 'success');
  }).catch(() => {
    showToast('No se pudo compartir', 'warning');
  });
}

export function clearCurrentExamSession() {
    stopAutosave();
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

export function openOfficialPdf(type = 'generic-questions') {
    const urls = {
        'generic-questions': state.exam.data?.pdfUrl,
        'generic-answers': state.exam.data?.solutionsUrl,
        'navigation-questions': state.exam.data?.pdfUrlNavigation,
        'navigation-answers': state.exam.data?.solutionsUrlNavigation,
        // Compatibilidad con acciones antiguas.
        primary: state.exam.data?.pdfUrl,
        navigation: state.exam.data?.pdfUrlNavigation,
    };
    const url = urls[type];

    if (url) {
        window.open(url, '_blank', 'noopener');
    } else {
        showToast("Este documento oficial no está disponible", "info");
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
    }
    // FIX Bug 6: También detener el contrarreloj por pregunta
    QuestionTimer.stop();
}

/** Activa el Modo Contrarreloj por Pregunta */
export function startQuestionTimerMode(secs = 30) {
    QuestionTimer.start(secs);
    showToast('Contrarreloj activo: ' + secs + 's por pregunta', 'info');
}

export function toggleTimer() {
    const btn = document.getElementById('timer-button');
    if (state.exam?.timer?.interval) { 
        stopTimer(); 
        showToast("Examen pausado", "info"); 
        if(btn) btn.innerHTML = "▶️ Reanudar";
    } else { 
        startTimer(); 
        showToast("Examen reanudado", "success"); 
        if(btn) btn.innerHTML = "⏸️ Pausar";
    }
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

// Exponer para uso en HTML onclick
window.openOfficialPdf = openOfficialPdf;
