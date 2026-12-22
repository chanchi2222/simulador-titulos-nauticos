import { getSupabase } from './supabaseClient.js';
import { logger } from '../utils/logger.js';

const BUCKET = 'nautica-documentacion';
const AUTHORIZED_RIGHTS = new Set(['publico', 'uso_autorizado']);
const FRAGMENT_SELECT = [
  'id',
  'question_id',
  'page_start',
  'page_end',
  'fragment_title',
  'fragment_type',
  'sort_order',
  'document:nautical_documents!inner(id,title,description,document_type,storage_path,publication_year,edition,issuing_authority,is_active,usage_rights)',
].join(',');

function safePage(value, fallback = 1) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : fallback;
}

function isVisibleDocument(document) {
  if (!document || typeof document !== 'object') return false;
  if (!document.storage_path || document.is_active === false) return false;
  return AUTHORIZED_RIGHTS.has(document.usage_rights);
}

function isMissingTableError(error) {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}

function mapFragment(item) {
  const document = item?.document;
  if (!isVisibleDocument(document)) return null;
  const pageStart = safePage(item.page_start);
  const pageEnd = item.page_end === null || item.page_end === undefined
    ? pageStart
    : Math.max(pageStart, safePage(item.page_end, pageStart));
  return {
    id: item.id,
    pageStart,
    pageEnd,
    title: item.fragment_title || document.title,
    fragmentType: item.fragment_type || 'required',
    documentTitle: document.title,
    documentType: document.document_type || null,
    publicationYear: document.publication_year,
    edition: document.edition,
    authority: document.issuing_authority,
  };
}

export const QuestionDocumentsService = {
  /**
   * Devuelve los fragmentos documentales verificados y autorizados de una pregunta.
   * Nunca devuelve documentos con derechos pendientes ni preguntas sin enlace.
   */
  async getForQuestion(questionId) {
    const id = Number(questionId);
    if (!Number.isSafeInteger(id) || id <= 0) return [];
    const supabase = getSupabase();
    if (!supabase) return [];

    const { data, error } = await supabase
      .from('question_document_fragments')
      .select(FRAGMENT_SELECT)
      .eq('question_id', id)
      .eq('verification_status', 'verified')
      .order('sort_order');

    if (error) {
      if (!isMissingTableError(error)) logger.warn('No se pudieron cargar los documentos:', error);
      return [];
    }

    const out = [];
    for (const item of data || []) {
      const fragment = mapFragment(item);
      if (!fragment) continue;
      const storagePath = item.document.storage_path;
      const { data: signed, error: signError } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, 900);
      if (signError || !signed?.signedUrl) {
        logger.warn('No se pudo abrir un documento autorizado:', signError);
        continue;
      }
      out.push({ ...fragment, signedUrl: signed.signedUrl });
    }
    return out;
  },

  /**
   * Marca en cada pregunta si tiene al menos un fragmento visible (verificado y
   * con documento autorizado). La RLS de question_document_fragments ya filtra
   * por verification_status y usage_rights; la consulta solo pide question_id.
   */
  async annotateAvailability(questions) {
    if (!Array.isArray(questions) || questions.length === 0) return questions;
    const supabase = getSupabase();
    if (!supabase) return questions;

    const ids = [...new Set(questions
      .map((q) => Number(q?.id))
      .filter((id) => Number.isSafeInteger(id) && id > 0))];
    if (!ids.length) return questions;

    const available = new Set();
    let ok = true;
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const { data, error } = await supabase
        .from('question_document_fragments')
        .select('question_id')
        .in('question_id', chunk)
        .eq('verification_status', 'verified');
      if (error) {
        if (!isMissingTableError(error)) logger.warn('No se pudo consultar la disponibilidad documental:', error);
        ok = false;
        continue;
      }
      for (const row of data || []) available.add(Number(row.question_id));
    }
    if (!ok && available.size === 0) return questions;

    for (const q of questions) {
      q._hasVerifiedDocuments = available.has(Number(q?.id));
    }
    return questions;
  },
};
