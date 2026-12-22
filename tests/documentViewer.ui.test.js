import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import fixture from './fixtures/andalucia_documentacion.json' with { type: 'json' };

const mocked = vi.hoisted(() => ({
  getForQuestion: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock('../js/services/questionDocuments.service.js', () => ({
  QuestionDocumentsService: { getForQuestion: mocked.getForQuestion },
}));

vi.mock('../js/ui/toast.ui.js', () => ({
  showToast: mocked.showToast,
}));

import { openQuestionDocumentViewer } from '../js/ui/documentViewer.ui.js';
import { getQuestionDocumentationState } from '../js/ui/questionDocumentEntry.js';

const q = (id) => ({ ...fixture.preguntas[String(id)] });
const prepared = (id) => fixture.fragmentos_preparados[String(id)];

function fragmentFromPrepared(questionId, idx) {
  const prep = prepared(questionId);
  const item = prep.fragmentos[idx];
  return {
    id: `frag-${questionId}-${idx}`,
    pageStart: item.page_start,
    pageEnd: item.page_end,
    title: item.fragment_title,
    fragmentType: item.fragment_type,
    documentTitle: `Almanaque Náutico Perseis ${prep.almanaque_anio}`,
    documentType: 'almanaque_nautico',
    publicationYear: prep.almanaque_anio,
    edition: '1.2.2',
    authority: 'Pedro Rosende',
    signedUrl: `about:blank?almanaque=${prep.almanaque_anio}&doc=${questionId}&frag=${idx}`,
  };
}

beforeEach(() => {
  document.body.innerHTML = '';
  document.body.className = '';
  mocked.getForQuestion.mockReset();
  mocked.showToast.mockReset();
  vi.restoreAllMocks();
});

describe('Ayudas de documentación por pregunta', () => {
  it('PY 52508 (Junio 2016) con tabla de mareas inline: los datos están completos y no exige visor externo', () => {
    const question = q(52508);
    expect(question.reference_data.type).toBe('tide_table');
    expect(question.reference_data.port).toBe('Cádiz');
    expect(question.reference_data.date).toBe('2016-06-07');
    expect(question.reference_data.tides).toHaveLength(4);
    const state = getQuestionDocumentationState(question);
    expect(state.visible).toBe(false);
    expect(state.hasVerifiedDocs).toBe(false);
  });

  it('PY Abril 2016 q39 y q40 (52469/52470): needs_material anuario_mareas, sin tabla, muestra estado pendiente', () => {
    for (const id of [52469, 52470]) {
      const question = q(id);
      expect(question.needs_material).toBe('anuario_mareas');
      expect(question.reference_data).toBeNull();
      const state = getQuestionDocumentationState(question);
      expect(state.visible).toBe(true);
      expect(state.hasVerifiedDocs).toBe(false);
      expect(state.hint).toContain('pendiente');
      expect(state.buttonLabel).toContain('Ver estado');
    }
  });

  it('PY 52508 u otra pregunta con fragmentos verificados muestra el botón de consulta', () => {
    const state = getQuestionDocumentationState({ ...q(52508), _hasVerifiedDocuments: true });
    expect(state.visible).toBe(true);
    expect(state.hasVerifiedDocs).toBe(true);
    expect(state.buttonLabel).toContain('Consultar documentación');
  });

  it('CY 49087 (necesita Almanaque) muestra acceso cuando tiene documentos verificados o needs_material', () => {
    const base = q(49087);
    expect(getQuestionDocumentationState(base).visible).toBe(false);
    expect(getQuestionDocumentationState({ ...base, _hasVerifiedDocuments: true }).visible).toBe(true);
    expect(getQuestionDocumentationState({ ...base, needs_material: 'almanaque' }).visible).toBe(true);
  });

  it('CY 49324 y 48449 (sin material externo) no muestran acceso documental', () => {
    expect(getQuestionDocumentationState(q(49324)).visible).toBe(false);
    expect(getQuestionDocumentationState(q(48449)).visible).toBe(false);
  });

  it('un almanaque inline en reference_data también habilita el acceso documental', () => {
    const state = getQuestionDocumentationState({ id: 1, reference_data: { type: 'almanac' } });
    expect(state.visible).toBe(true);
    expect(state.hasAlmanacInline).toBe(true);
  });
});

describe('Visor documental', () => {
  it('PY Abril 2016 q39 sin fragmentos: aviso específico de Anuario de Mareas pendiente de autorización', async () => {
    mocked.getForQuestion.mockResolvedValue([]);
    await openQuestionDocumentViewer(q(52469), 39);
    expect(mocked.getForQuestion).toHaveBeenCalledWith(52469);
    expect(mocked.showToast).toHaveBeenLastCalledWith(expect.stringContaining('Anuario de Mareas'), 'info', 6000);
    expect(mocked.showToast).toHaveBeenLastCalledWith(expect.stringContaining('autorización'), 'info', 6000);
    expect(document.querySelector('.qdoc-backdrop')).toBeNull();
  });

  it('PY Abril 2016 q40 sin fragmentos: mismo aviso y sin abrir el diálogo', async () => {
    mocked.getForQuestion.mockResolvedValue([]);
    await openQuestionDocumentViewer(q(52470), 40);
    expect(mocked.getForQuestion).toHaveBeenCalledWith(52470);
    expect(mocked.showToast).toHaveBeenLastCalledWith(expect.stringContaining('Anuario de Mareas'), 'info', 6000);
    expect(document.querySelector('.qdoc-backdrop')).toBeNull();
  });

  it('pregunta CY sin material (49324): mensaje genérico sin sugerir material pendiente', async () => {
    mocked.getForQuestion.mockResolvedValue([]);
    await openQuestionDocumentViewer(q(49324), 14);
    expect(mocked.showToast).toHaveBeenLastCalledWith('No hay fragmentos documentales verificados para esta pregunta.', 'info', 6000);
    expect(document.querySelector('.qdoc-backdrop')).toBeNull();
  });

  it('documento pendiente de autorización (servicio devuelve vacío): aviso de Almanaque pendiente', async () => {
    mocked.getForQuestion.mockResolvedValue([]);
    await openQuestionDocumentViewer({ ...q(49290), needs_material: 'almanaque' }, 20);
    const lastCall = mocked.showToast.mock.calls[mocked.showToast.mock.calls.length - 1];
    const msg = lastCall[0];
    expect(msg).toContain('Almanaque Náutico');
    expect(msg).toContain('pendiente');
    expect(msg).toContain('autorización');
  });

  it('PY/CY con documento autorizado y varios fragmentos (49087): tarjetas, tipo, año, edición y páginas', async () => {
    const frags = [0, 1, 2].map((i) => fragmentFromPrepared(49087, i));
    mocked.getForQuestion.mockResolvedValue(frags);
    await openQuestionDocumentViewer(q(49087), 17);

    const dialog = document.querySelector('.qdoc-backdrop');
    expect(dialog).not.toBeNull();
    const cards = document.querySelectorAll('.qdoc-document');
    expect(cards).toHaveLength(3);
    expect(cards[0].querySelector('.qdoc-document-title').textContent).toContain('Página diaria 08/11/2020');
    const meta = cards[0].querySelector('.qdoc-meta').textContent;
    expect(meta).toContain('Almanaque Náutico');
    expect(meta).toContain('2020');
    expect(meta).toContain('1.2.2');
    expect(meta).toContain('Pedro Rosende');
    expect(cards[0].querySelector('.qdoc-page-label').textContent).toBe('Página 326');
    expect(cards[1].querySelector('.qdoc-page-label').textContent).toBe('Página 380');
    const frame = cards[0].querySelector('iframe.qdoc-frame');
    expect(frame.getAttribute('src')).toBe('about:blank?almanaque=2020&doc=49087&frag=0#page=326&zoom=page-fit');
    expect(frame.getAttribute('loading')).toBe('lazy');
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(document.body.classList.contains('qdoc-modal-open')).toBe(true);
    expect(document.querySelector('.qdoc-intro').textContent).toContain('no muestra respuestas ni explicaciones');
  });

  it('muestra 5 fragmentos de una pregunta Polar (48605) con sus páginas correctas', async () => {
    const frags = [0, 1, 2, 3, 4].map((i) => fragmentFromPrepared(48605, i));
    mocked.getForQuestion.mockResolvedValue(frags);
    await openQuestionDocumentViewer({ ...q(48605), needs_material: 'almanaque' }, 15);
    const cards = [...document.querySelectorAll('.qdoc-document')];
    expect(cards).toHaveLength(5);
    expect(cards.map((c) => c.querySelector('.qdoc-page-label').textContent)).toEqual([
      'Página 174', 'Página 376', 'Página 377', 'Página 378', 'Página 381',
    ]);
    expect(cards[1].querySelector('.qdoc-document-title').textContent).toContain('Polar');
    expect(cards[0].querySelector('iframe').getAttribute('src')).toContain('#page=174&zoom=page-fit');
  });

  it('no revela respuestas ni explicaciones del examen en el material de consulta', async () => {
    const frags = [fragmentFromPrepared(49290, 0)];
    mocked.getForQuestion.mockResolvedValue(frags);
    const question = {
      ...q(49290),
      options: ['OPCION_SECRETA_A', 'OPCION_SECRETA_B', 'OPCION_SECRETA_C', 'OPCION_SECRETA_D'],
      correct_index: 2,
      explanation: 'EXPLICACION_SECRETA_QUE_NO_DEBE_VERSE',
      original_answer: 'C',
    };
    await openQuestionDocumentViewer(question, 20);
    const dialog = document.querySelector('.qdoc-backdrop');
    const visibleText = dialog.textContent;
    const html = dialog.innerHTML;
    expect(visibleText).not.toContain('EXPLICACION_SECRETA_QUE_NO_DEBE_VERSE');
    expect(visibleText).not.toContain('OPCION_SECRETA_C');
    expect(visibleText).not.toContain('correct_index');
    expect(html).not.toContain('EXPLICACION_SECRETA_QUE_NO_DEBE_VERSE');
    expect(html).not.toContain('OPCION_SECRETA_C');
  });

  it('botón Abrir PDF completo abre la URL firmada en pestaña nueva', async () => {
    mocked.getForQuestion.mockResolvedValue([fragmentFromPrepared(49290, 0)]);
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({});
    await openQuestionDocumentViewer(q(49290), 20);
    document.querySelector('.qdoc-open-button').click();
    expect(openSpy).toHaveBeenCalledWith(
      'about:blank?almanaque=2022&doc=49290&frag=0',
      '_blank',
      'noopener,noreferrer',
    );
  });

  it('cierra el visor con el botón ×, con Escape y con clic fuera del panel', async () => {
    mocked.getForQuestion.mockResolvedValue([fragmentFromPrepared(49290, 0)]);
    await openQuestionDocumentViewer(q(49290), 20);
    document.querySelector('.qdoc-close').click();
    expect(document.querySelector('.qdoc-backdrop')).toBeNull();
    expect(document.body.classList.contains('qdoc-modal-open')).toBe(false);

    await openQuestionDocumentViewer(q(49290), 20);
    document.querySelector('.qdoc-backdrop').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.qdoc-backdrop')).toBeNull();

    await openQuestionDocumentViewer(q(49290), 20);
    document.querySelector('.qdoc-backdrop').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.querySelector('.qdoc-backdrop')).toBeNull();
  });

  it('funciona en viewport móvil (390px) y escritorio (1280px) con el mismo componente', async () => {
    mocked.getForQuestion.mockResolvedValue([fragmentFromPrepared(49290, 0)]);
    for (const width of [390, 1280]) {
      Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
      document.body.innerHTML = '';
      await openQuestionDocumentViewer(q(49290), 20);
      expect(document.querySelector('.qdoc-panel')).not.toBeNull();
      expect(document.querySelector('.qdoc-frame')).not.toBeNull();
    }
    const css = readFileSync(resolve(process.cwd(), 'css/styles.css'), 'utf8');
    expect(css).toContain('.qdoc-backdrop');
    expect(css).toContain('.qdoc-frame{');
    expect(css).toMatch(/@media\s*\(max-width:640px\)/);
    expect(css).toContain('.qdoc-frame{height:66vh}');
    expect(css).toContain('.qdoc-question-entry{flex-direction:column;align-items:stretch}');
  });
});
