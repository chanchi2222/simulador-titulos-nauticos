/**
 * js/ui/modals.ui.js
 * Gestión centralizada de todas las ventanas modales de la aplicación.
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { updateAuthModalUI } from '../auth.js';
import { renderHistoryCharts, switchTab } from './charts.ui.js';
import { renderRanking } from './ranking.ui.js';
import { ReportService } from '../services/report.service.js';
import { showToast } from './toast.ui.js';

// --- AUTH ---

// Cuando es true, el modal no se puede cerrar sin iniciar sesión
let _authRequired = false;

export function openAuthModal(mode = 'login', required = false) {
    _authRequired = required;
    mutations.setAuthMode(mode);
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
        // Ocultar el botón Cancelar cuando el login es obligatorio
        const cancelBtn = modal.querySelector('[data-action="closeAuthModal"]');
        if (cancelBtn) cancelBtn.style.display = required ? 'none' : '';
        updateAuthModalUI();
    }
}


export function closeAuthModal() {
    // Si el login es obligatorio y no hay sesión activa, no cerrar
    if (_authRequired && !state.user?.data?.id) return;
    _authRequired = false;
    const modal = document.getElementById('auth-modal');
    if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
        // Restaurar el botón Cancelar
        const cancelBtn = modal.querySelector('[data-action="closeAuthModal"]');
        if (cancelBtn) cancelBtn.style.display = '';
    }
}

export function toggleAuthMode() {
    const newMode = state.ui.authMode === 'login' ? 'signup' : 'login';
    mutations.setAuthMode(newMode);
    updateAuthModalUI();
}

// --- GENERIC MODAL HANDLERS ---
function openModal(id) {
    const modal = document.getElementById(id);
    if(modal) {
        modal.classList.remove('hidden');
        modal.style.display = 'flex';
    }
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if(modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }
}

// Cerrar modales con Escape (el auth-modal no cierra si es obligatorio — lo gestiona closeAuthModal)
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const modals = document.querySelectorAll('[role="dialog"]:not(.hidden)');
    if (modals.length > 0) {
        const topModal = modals[modals.length - 1];
        // Delegar al closeAuthModal para que respete el modo obligatorio
        if (topModal.id === 'auth-modal') {
            closeAuthModal();
            return;
        }
        topModal.classList.add('hidden');
        topModal.style.display = 'none';
    }
});


// --- SETTINGS ---
export function openSettings() { openModal('settings-modal'); }
export function closeSettings() { closeModal('settings-modal'); }

// --- PREMIUM ---
export function showPremiumModal() { openModal('premium-modal'); }
export function closePremiumModal() { closeModal('premium-modal'); }

// --- REPORTES ---
let currentReportingQuestion = null;

export function openReportModal(index) { 
    if (index === undefined || index === null) return;
    
    // Buscamos la pregunta en el estado actual
    const question = state.exam.data?.questions?.[index];
    if (!question) return;

    currentReportingQuestion = question;
    
    const previewEl = document.getElementById('report-question-preview');
    if (previewEl) previewEl.textContent = (question.question_text || question.question || '').substring(0, 60) + '...';
    
    openModal('report-modal'); 
}

export function closeReportModal() { closeModal('report-modal'); }

export async function sendReport() {
    const type = document.getElementById('report-type')?.value;
    const comment = document.getElementById('report-comment')?.value;

    if (!comment) return showToast("Por favor, describe el error", "warning");

    const { error } = await ReportService.sendReport({
        question_id: currentReportingQuestion?.id,
        question_text: currentReportingQuestion?.question_text || currentReportingQuestion?.question,
        issue_type: type,
        comment: comment
    });

    if (error) {
        showToast("Error enviando reporte: " + error.message, "error");
    } else {
        showToast("✅ Reporte enviado. ¡Gracias!", "success");
        closeReportModal();
        document.getElementById('report-comment').value = ''; // Limpiar
    }
}

// --- HISTORIAL ---
export function openHistory() {

  const modal = document.getElementById('history-modal');
  if (!modal) return;

  modal.classList.remove('hidden', 'opacity-0', 'pointer-events-none');
  modal.classList.add('opacity-100');

  // 🔑 Forzar pestaña visible
  switchTab('summary');

  // 🔑 Renderizar datos
  renderHistoryCharts();
}




export function closeHistory() {
  const modal = document.getElementById('history-modal');
  if (!modal) return;

  // 🔒 Ocultar correctamente
  modal.classList.add(
    'opacity-0',
    'pointer-events-none'
  );

  // Esperar a la animación antes de ocultar
  setTimeout(() => {
    modal.classList.add('hidden');
    modal.classList.remove('opacity-100');
  }, 200);
}


// --- RANKING ---
export function openRanking() { 
    openModal('ranking-modal'); 
    renderRanking('global'); // Cargar por defecto global
}
export function closeRanking() { closeModal('ranking-modal'); }

// --- GRADUADO ---
export function openGraduateModal() { openModal('graduate-modal'); }
export function closeGraduateModal() { closeModal('graduate-modal'); }

// --- RESULTADOS ---
export function openResultsModal() { openModal('results-modal'); }
export function closeResults() { closeModal('results-modal'); }

// --- CHULETA / REPASO ---
export function showCheatsheet() { openModal('cheatsheet-modal'); }
export function closeCheatsheet() { closeModal('cheatsheet-modal'); }

// --- LEGAL ---
export function openLegalModal(tab) {
    openModal('legal-modal');
    const title   = document.getElementById('legal-title');
    const content = document.getElementById('legal-content');

    if (tab === 'privacidad') {
        if (title) title.textContent = "Política de Privacidad";
        if (content) content.innerHTML = `
          <div class="text-sm text-slate-600 space-y-4">
            <p class="text-xs text-slate-400">Última actualización: diciembre de 2026</p>

            <div>
              <strong class="text-slate-800 block mb-1">1. Responsable del tratamiento</strong>
              Francisco Javier Marín Estévez, NIF 78035863Z<br>
              Correo electrónico: <a href="mailto:legal@nauticarecreoespana.es" class="text-blue-600">legal@nauticarecreoespana.es</a><br>
              Sitio web: <a href="https://nauticarecreoespana.es" class="text-blue-600">nauticarecreoespana.es</a>
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">2. Datos que recopilamos</strong>
              <ul class="list-disc pl-4 space-y-1">
                <li><strong>Datos de cuenta:</strong> dirección de correo electrónico y contraseña (cifrada) al registrarse.</li>
                <li><strong>Datos de uso:</strong> historial de exámenes realizados, respuestas, fallos y progreso de estudio.</li>
                <li><strong>Datos de pago:</strong> gestionados íntegramente por Stripe. No almacenamos datos de tarjetas bancarias.</li>
                <li><strong>Datos técnicos:</strong> dirección IP y datos de sesión para garantizar la seguridad del servicio.</li>
              </ul>
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">3. Finalidad y base legal</strong>
              <ul class="list-disc pl-4 space-y-1">
                <li>Prestación del servicio de preparación de exámenes náuticos (ejecución de contrato).</li>
                <li>Gestión de suscripciones y pagos (ejecución de contrato).</li>
                <li>Mejora del servicio mediante análisis de uso agregado (interés legítimo).</li>
                <li>Envío de comunicaciones sobre el servicio (consentimiento).</li>
              </ul>
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">4. Conservación de datos</strong>
              Tus datos se conservan mientras mantengas una cuenta activa. Al eliminar tu cuenta, se borran en un plazo máximo de 30 días, salvo obligación legal de conservación.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">5. Destinatarios</strong>
              Tus datos se comparten únicamente con:
              <ul class="list-disc pl-4 space-y-1 mt-1">
                <li><strong>Supabase Inc.</strong> — almacenamiento de datos (servidores en la UE).</li>
                <li><strong>Stripe Inc.</strong> — procesamiento de pagos.</li>
              </ul>
              No vendemos ni cedemos tus datos a terceros con fines comerciales.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">6. Tus derechos (RGPD)</strong>
              Tienes derecho a acceder, rectificar, suprimir, oponerte y solicitar la portabilidad de tus datos. También puedes retirar el consentimiento en cualquier momento. Para ejercer estos derechos escríbenos a <a href="mailto:legal@nauticarecreoespana.es" class="text-blue-600">legal@nauticarecreoespana.es</a>. Si consideras que vulneramos tus derechos, puedes reclamar ante la <a href="https://www.aepd.es" target="_blank" class="text-blue-600">Agencia Española de Protección de Datos (AEPD)</a>.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">7. Cookies</strong>
              Utilizamos únicamente cookies técnicas necesarias para el funcionamiento del servicio (sesión de usuario). No usamos cookies de seguimiento ni publicidad.
            </div>
          </div>`;

    } else if (tab === 'terminos') {
        if (title) title.textContent = "Términos y Condiciones";
        if (content) content.innerHTML = `
          <div class="text-sm text-slate-600 space-y-4">
            <p class="text-xs text-slate-400">Última actualización: diciembre de 2026</p>

            <div>
              <strong class="text-slate-800 block mb-1">1. Objeto del servicio</strong>
              Náutica Recreo España (nauticarecreoespana.es) es una plataforma educativa de preparación de exámenes para titulaciones náuticas de recreo (PNB, PER, Patrón de Yate y Capitán de Yate) según el RD 875/2014. <strong>No sustituye a una escuela náutica homologada ni garantiza la obtención del título oficial.</strong>
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">2. Planes y precios</strong>
              <ul class="list-disc pl-4 space-y-1">
                <li><strong>Plan Gratuito:</strong> acceso limitado a 2 exámenes, 5 temas y 2 partidas de supervivencia diarias.</li>
                <li><strong>Plan Mensual:</strong> 7,99 €/mes — acceso completo, renovación automática mensual.</li>
                <li><strong>Plan Trimestral:</strong> 15,00 € cada 3 meses — acceso completo.</li>
                <li><strong>Plan Anual:</strong> 50,00 €/año — acceso completo.</li>
                <li><strong>Plan Vitalicio:</strong> 75,00 € pago único — acceso permanente sin renovaciones.</li>
              </ul>
              Los precios incluyen IVA aplicable.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">3. Cancelación y reembolsos</strong>
              Puedes cancelar tu suscripción en cualquier momento desde tu cuenta de Stripe. Al cancelar, mantendrás el acceso hasta el final del período pagado. <strong>No se realizan reembolsos prorrateados</strong> salvo en los casos previstos por la normativa de consumidores (derecho de desistimiento de 14 días desde la contratación, siempre que no se haya hecho uso del servicio premium).
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">4. Propiedad intelectual</strong>
              Las preguntas de examen son reproducciones de convocatorias oficiales publicadas por las Comunidades Autónomas. El resto del contenido (código, diseño, textos) es propiedad de Francisco Javier Marín Estévez. Queda prohibida su reproducción sin autorización expresa.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">5. Limitación de responsabilidad</strong>
              El servicio se ofrece "tal cual". No nos responsabilizamos de interrupciones del servicio, pérdida de datos por causas ajenas a nuestra voluntad, ni del resultado en los exámenes oficiales.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">6. Ley aplicable</strong>
              Estos términos se rigen por la legislación española. Para cualquier controversia, las partes se someten a los juzgados y tribunales del domicilio del consumidor.
            </div>

            <div>
              <strong class="text-slate-800 block mb-1">7. Contacto</strong>
              <a href="mailto:legal@nauticarecreoespana.es" class="text-blue-600">legal@nauticarecreoespana.es</a>
            </div>
          </div>`;

    } else {
        if (title) title.textContent = "Soporte";
        if (content) content.innerHTML = `
          <div class="text-sm text-slate-600 space-y-3">
            <p>Para cualquier duda, incidencia técnica o consulta sobre tu suscripción:</p>
            <p><strong class="text-slate-800">Email:</strong><br>
            <a href="mailto:legal@nauticarecreoespana.es" class="text-blue-600">legal@nauticarecreoespana.es</a></p>
            <p class="text-xs text-slate-400">Tiempo de respuesta habitual: 24-48 horas en días laborables.</p>
          </div>`;
    }
}
export function closeLegalModal() { closeModal('legal-modal'); }

// --- GOOGLE PAY ---
export function openGooglePay() {
    const sheet = document.getElementById('gplay-sheet-backdrop');
    if(sheet) {
        sheet.classList.remove('hidden');
        setTimeout(() => sheet.classList.add('visible'), 10);
    }
}
export function closeGooglePay() {
    const sheet = document.getElementById('gplay-sheet-backdrop');
    if(sheet) {
        sheet.classList.remove('visible');
        setTimeout(() => sheet.classList.add('hidden'), 300);
    }
}

// --- WELCOME MODAL ---
export function openWelcomeModal() { openModal('welcome-modal'); }
export function closeWelcomeModal() { closeModal('welcome-modal'); }

// --- UTILIDADES ---
export function closeImageModal() {
  const modal = document.getElementById('image-modal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
}

// --- PREDICCIÓN DE APROBADO ---
export function openPredictionModal(data) {
    const modal = document.getElementById('prediction-modal');
    if (!modal) return;

    const probEl = document.getElementById('prediction-value');
    const circleEl = document.getElementById('prediction-circle');
    const msgEl = document.getElementById('prediction-message');
    const subEl = document.getElementById('prediction-details');

    if (probEl) probEl.textContent = `${data.probability}%`;
    
    // Color del círculo según probabilidad
    let colorClass = 'text-red-500';
    let message = "Probabilidad Baja";
    if (data.probability >= 80) { colorClass = 'text-green-500'; message = "¡Lo tienes hecho!"; }
    else if (data.probability >= 60) { colorClass = 'text-blue-500'; message = "Vas por buen camino"; }
    else if (data.probability >= 40) { colorClass = 'text-yellow-500'; message = "Zona de riesgo"; }

    if (circleEl) {
        circleEl.className = `text-6xl font-black mb-2 ${colorClass}`;
    }

    if (msgEl) msgEl.textContent = message;
    if (subEl) subEl.textContent = `Basado en tus últimos ${data.examCount} exámenes (Media: ${data.avg}%)`;

    openModal('prediction-modal');
}

export function closePredictionModal() {
    closeModal('prediction-modal');
}