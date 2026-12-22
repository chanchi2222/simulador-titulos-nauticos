import { QuestionDocumentsService } from '../services/questionDocuments.service.js';
import { showToast } from './toast.ui.js';

let activeDialog = null;

const DOCUMENT_TYPE_LABELS = {
  almanaque_nautico: 'Almanaque Náutico',
  almanaque: 'Almanaque Náutico',
  tablas_correccion: 'Tablas de corrección',
  anuario_mareas: 'Anuario de Mareas',
  carta_nautica: 'Carta náutica',
  tabla: 'Tablas náuticas',
  otro: 'Documento',
};

const PENDING_TEXT = {
  anuario_mareas: 'La tabla del Anuario de Mareas de esta convocatoria está pendiente de verificación o de autorización de derechos.',
  almanaque: 'La página del Almanaque Náutico de esta convocatoria está pendiente de verificación o de autorización de derechos.',
  carta_nautica: 'La carta náutica de esta convocatoria no está disponible para consulta en línea.',
};

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

function close() {
  activeDialog?.remove();
  activeDialog = null;
  document.body.classList.remove('qdoc-modal-open');
}

function emptyStateMessage(question) {
  const kind = question?.needs_material;
  if (kind && PENDING_TEXT[kind]) return PENDING_TEXT[kind];
  if (kind) return 'La documentación de esta pregunta está pendiente de verificación o de autorización de derechos.';
  return 'No hay fragmentos documentales verificados para esta pregunta.';
}

function documentTypeLabel(fragment) {
  return fragment.documentType
    ? (DOCUMENT_TYPE_LABELS[fragment.documentType] || fragment.documentType)
    : '';
}

export async function openQuestionDocumentViewer(question, number) {
  if (!question?.id) {
    return showToast('Esta pregunta todavía no tiene documentación vinculada.', 'info');
  }
  showToast('Buscando documentación verificada…', 'info', 1800);
  const fragments = await QuestionDocumentsService.getForQuestion(question.id);
  if (!fragments.length) {
    return showToast(emptyStateMessage(question), 'info', 6000);
  }

  close();
  const backdrop = el('div', 'qdoc-backdrop');
  const panel = el('section', 'qdoc-panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', `Documentación de la pregunta ${number || ''}`.trim());

  const header = el('header', 'qdoc-header');
  const heading = el('div', 'qdoc-heading');
  const eyebrow = el('p', 'qdoc-eyebrow', 'DOCUMENTACIÓN DE LA PREGUNTA');
  const title = el('h2', 'qdoc-title', `Pregunta ${number || ''}`.trim());
  heading.append(eyebrow, title);
  const closeBtn = el('button', 'qdoc-close', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Cerrar visor');
  closeBtn.onclick = close;
  header.append(heading, closeBtn);

  const body = el('div', 'qdoc-body');
  body.append(el('p', 'qdoc-intro', 'Material de consulta. La página indicada se abre directamente; utiliza los controles del lector PDF para ampliar y desplazarte. Este visor no muestra respuestas ni explicaciones del examen.'));

  fragments.forEach((f) => {
    const card = el('article', 'qdoc-document');
    const top = el('div', 'qdoc-document-top');
    const titleWrap = el('div', 'qdoc-document-title-wrap');
    titleWrap.append(el('h3', 'qdoc-document-title', f.title));
    const meta = [documentTypeLabel(f), f.publicationYear, f.edition, f.authority]
      .filter(Boolean)
      .join(' · ');
    if (meta) titleWrap.append(el('p', 'qdoc-meta', meta));

    const pages = f.pageEnd > f.pageStart
      ? `Páginas ${f.pageStart}–${f.pageEnd}`
      : `Página ${f.pageStart}`;
    top.append(titleWrap, el('span', 'qdoc-page-label', pages));

    const frame = el('iframe', 'qdoc-frame');
    frame.title = `${f.documentTitle}, ${pages}`;
    frame.setAttribute('loading', 'lazy');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.src = `${f.signedUrl}#page=${f.pageStart}&zoom=page-fit`;

    const actions = el('div', 'qdoc-actions');
    const open = el('button', 'qdoc-open-button', 'Abrir PDF completo');
    open.type = 'button';
    open.onclick = () => {
      if (!window.open(f.signedUrl, '_blank', 'noopener,noreferrer')) {
        showToast('El navegador ha bloqueado la pestaña nueva.', 'warning');
      }
    };
    actions.append(open);
    card.append(top, frame, actions);
    body.append(card);
  });

  panel.append(header, body);
  backdrop.append(panel);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close();
  });
  backdrop.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  document.body.append(backdrop);
  document.body.classList.add('qdoc-modal-open');
  activeDialog = backdrop;
  closeBtn.focus();
}
