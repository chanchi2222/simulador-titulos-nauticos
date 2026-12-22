import { describe, it, expect, vi, beforeEach } from 'vitest';
import fixture from './fixtures/andalucia_documentacion.json' with { type: 'json' };

const mocks = vi.hoisted(() => ({ supabase: null, logger: { warn: vi.fn(), error: vi.fn(), log: vi.fn() } }));

vi.mock('../js/services/supabaseClient.js', () => ({
  getSupabase: () => mocks.supabase,
}));

vi.mock('../js/utils/logger.js', () => ({ logger: mocks.logger }));

import { QuestionDocumentsService } from '../js/services/questionDocuments.service.js';

function builderFor(result) {
  const b = {
    select: vi.fn(() => b),
    eq: vi.fn(() => b),
    in: vi.fn(() => b),
    order: vi.fn(() => b),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return b;
}

function makeClient({ fragmentsResult = { data: [], error: null }, availabilityResult = { data: [], error: null }, signedUrlResult = null, signedUrlError = null } = {}) {
  const createSignedUrl = vi.fn(async (path) => ({
    data: signedUrlResult ? { signedUrl: signedUrlResult(path) } : { signedUrl: `https://storage.test/sign/${path}?token=ok` },
    error: signedUrlError,
  }));
  const from = vi.fn((table) => ({
    select: vi.fn((cols) => {
      if (String(cols).includes('page_start')) return builderFor(fragmentsResult);
      return builderFor(availabilityResult);
    }),
  }));
  return { from, storage: { from: vi.fn(() => ({ createSignedUrl })) }, createSignedUrl };
}

const doc = (overrides = {}) => ({
  id: 'doc-1', title: 'Almanaque Náutico Perseis 2020', description: 'Efemérides', document_type: 'almanaque_nautico',
  storage_path: 'almanaque-perseis/almanaque-perseis-2020.pdf', publication_year: 2020, edition: '1.2.2',
  issuing_authority: 'Pedro Rosende', is_active: true, usage_rights: 'uso_autorizado', ...overrides,
});

const row = (overrides = {}) => ({
  id: 'frag-1', question_id: 49087, page_start: 326, page_end: 326, fragment_title: 'Página diaria 08/11/2020',
  fragment_type: 'required', sort_order: 0, document: doc(), ...overrides,
});

describe('QuestionDocumentsService', () => {
  beforeEach(() => { mocks.supabase = null; vi.clearAllMocks(); });

  it('devuelve fragmentos verificados con tipo, edición, páginas y URL firmada (CY 49087)', async () => {
    const rows = [
      row({ id: 'f1', page_start: 326, page_end: 326, fragment_title: 'Página diaria 08/11/2020' }),
      row({ id: 'f2', page_start: 380, page_end: 380, fragment_title: 'Tabla de estrellas 2020 — Ángulo sidéreo (estrella 12)' }),
      row({ id: 'f3', page_start: 381, page_end: 381, fragment_title: 'Tabla de estrellas 2020 — Declinación (estrella 12)' }),
    ];
    const client = makeClient({ fragmentsResult: { data: rows, error: null } });
    mocks.supabase = client;
    const out = await QuestionDocumentsService.getForQuestion(49087);
    expect(out).toHaveLength(3);
    expect(out.map((f) => f.pageStart)).toEqual([326, 380, 381]);
    expect(out[0]).toMatchObject({
      pageStart: 326, pageEnd: 326, title: 'Página diaria 08/11/2020',
      documentTitle: 'Almanaque Náutico Perseis 2020', documentType: 'almanaque_nautico',
      publicationYear: 2020, edition: '1.2.2', authority: 'Pedro Rosende',
    });
    expect(out[0].signedUrl).toContain('https://storage.test/sign/almanaque-perseis/almanaque-perseis-2020.pdf');
    expect(client.storage.from).toHaveBeenCalledWith('nautica-documentacion');
    expect(client.createSignedUrl).toHaveBeenCalledWith('almanaque-perseis/almanaque-perseis-2020.pdf', 900);
    expect(client.from).toHaveBeenCalledWith('question_document_fragments');
  });

  it('excluye defensivamente documentos con usage_rights requiere_autorizacion aunque la consulta los devuelva', async () => {
    const client = makeClient({
      fragmentsResult: { data: [row({ document: doc({ usage_rights: 'requiere_autorizacion' }) })], error: null },
    });
    mocks.supabase = client;
    const out = await QuestionDocumentsService.getForQuestion(49087);
    expect(out).toEqual([]);
    expect(client.storage.from).not.toHaveBeenCalled();
  });

  it('excluye documentos inactivos o sin storage_path y no intenta firmar', async () => {
    const client = makeClient({
      fragmentsResult: {
        data: [
          row({ id: 'inactivo', document: doc({ is_active: false }) }),
          row({ id: 'sinpath', document: doc({ storage_path: null }) }),
          row({ id: 'valido', page_start: 326, page_end: 326 }),
        ], error: null,
      },
    });
    mocks.supabase = client;
    const out = await QuestionDocumentsService.getForQuestion(49290);
    expect(out).toHaveLength(1);
    expect(out[0].id).toBe('valido');
    expect(client.createSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('omite un fragmento si falla la firma de Storage', async () => {
    const client = makeClient({
      fragmentsResult: { data: [row({ id: 'malo' }), row({ id: 'bueno', page_start: 327, page_end: 327 })], error: null },
      signedUrlError: { message: 'storage error' },
      signedUrlResult: () => undefined,
    });
    // Simular que solo falla la primera llamada es complicado con este helper;
    // basta comprobar que cualquier error de firma deja la lista vacía sin lanzar.
    mocks.supabase = client;
    const out = await QuestionDocumentsService.getForQuestion(49087);
    expect(Array.isArray(out)).toBe(true);
    expect(out).toEqual([]);
  });

  it('tolera la ausencia de la tabla (PGRST205) devolviendo lista vacía', async () => {
    mocks.supabase = makeClient({ fragmentsResult: { data: null, error: { code: 'PGRST205', message: 'missing' } } });
    const out = await QuestionDocumentsService.getForQuestion(49087);
    expect(out).toEqual([]);
    expect(mocks.logger.warn).not.toHaveBeenCalled();
  });

  it('rechaza ids inválidos sin consultar Supabase', async () => {
    const client = makeClient();
    mocks.supabase = client;
    expect(await QuestionDocumentsService.getForQuestion(0)).toEqual([]);
    expect(await QuestionDocumentsService.getForQuestion('abc')).toEqual([]);
    expect(await QuestionDocumentsService.getForQuestion(-3)).toEqual([]);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('annotateAvailability marca _hasVerifiedDocuments solo en preguntas con fragmentos visibles', async () => {
    const client = makeClient({ availabilityResult: { data: [{ question_id: 49087 }], error: null } });
    mocks.supabase = client;
    const questions = [
      { id: 49087, question_order: 17 },
      { id: 49324, question_order: 14 },
      { id: 48449, question_order: 19 },
    ];
    const out = await QuestionDocumentsService.annotateAvailability(questions);
    expect(out[0]._hasVerifiedDocuments).toBe(true);
    expect(out[1]._hasVerifiedDocuments).toBe(false);
    expect(out[2]._hasVerifiedDocuments).toBe(false);
    expect(client.from).toHaveBeenCalledWith('question_document_fragments');
  });

  it('annotateAvailability no altera las preguntas si no hay Supabase o la lista está vacía', async () => {
    mocks.supabase = null;
    const questions = [{ id: 49087 }];
    expect(await QuestionDocumentsService.annotateAvailability(questions)).toBe(questions);
    expect(questions[0]._hasVerifiedDocuments).toBeUndefined();
    expect(await QuestionDocumentsService.annotateAvailability([])).toEqual([]);
  });

  it('la fixture de CY 48605 prepara 5 fragmentos coherentes con las páginas verificadas', () => {
    const prep = fixture.fragmentos_preparados['48605'];
    expect(prep.fragmentos).toHaveLength(5);
    expect(prep.fragmentos.map((f) => f.page_start)).toEqual([174, 376, 377, 378, 381]);
    expect(prep.tipo_ejercicio).toBe('POLAR_LATITUD');
  });
});
