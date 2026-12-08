#!/usr/bin/env node
/**
 * Auditoría global de exámenes y preguntas.
 * Uso:
 *   node scripts/audit-all.mjs            → errores + avisos (sin comprobar PDFs)
 *   node scripts/audit-all.mjs --pdf      → además comprueba que cada PDF responde 200
 *   node scripts/audit-all.mjs --json     → salida JSON
 *
 * Errores (el examen no es utilizable): sin mes/titulación, sin preguntas,
 *   pregunta sin respuesta válida, sin 4 opciones no vacías, enunciado vacío,
 *   módulo no canónico para su titulación.
 * Avisos (utilizable pero incompleto): nº de preguntas < 90% del esperado,
 *   orden con huecos o duplicados, sin explicación, sin pdf_url o PDF caído.
 */
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const ROOT = path.resolve(import.meta.dirname, '..');
const WANT_PDF = process.argv.includes('--pdf');
const AS_JSON = process.argv.includes('--json');

const CANON = {
  PER: ['Nomenclatura náutica', 'Elementos de amarre y fondeo', 'Seguridad', 'Legislación', 'Balizamiento', 'Reglamento (RIPA)', 'Maniobra', 'Emergencias en el mar', 'Meteorología', 'Teoría de la navegación', 'Carta de navegación'],
  PNB: ['Nomenclatura náutica', 'Elementos de amarre y fondeo', 'Seguridad', 'Legislación', 'Balizamiento', 'Reglamento (RIPA)'],
  PY: ['Seguridad en la mar', 'Meteorología', 'Teoría de navegación', 'Navegación carta'],
  CY: ['Teoría de navegación', 'Cálculo de navegación', 'Meteorología', 'Inglés'],
};
const EXPECTED = { PER: 45, PNB: 27, PY: 40, CY: 40 };

const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function fetchAll(table, select) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select(select).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

const optsOf = (o) => Array.isArray(o) ? o : (o && typeof o === 'object' ? [o.a, o.b, o.c, o.d] : []);

const exams = await fetchAll('exams', 'id,title,region,year,month,license_type,is_active,pdf_url,module_source,position_offset');
const questions = await fetchAll('questions', 'id,exam_id,module,options,correct_index,question_text,question_order,explanation');

const byExam = new Map();
for (const q of questions) {
  if (!byExam.has(q.exam_id)) byExam.set(q.exam_id, []);
  byExam.get(q.exam_id).push(q);
}

const examErrors = [];
const examWarnings = [];
const qErrors = [];
let pdfOk = 0, pdfBad = 0;
const wantsPdf = [];

async function checkPdf(url) {
  try {
    const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(15000) });
    const ct = r.headers.get('content-type') || '';
    return r.ok && (ct.includes('pdf') || ct.includes('octet-stream'));
  } catch { return false; }
}

for (const e of exams) {
  const qs = byExam.get(e.id) || [];
  const errs = [];
  const warns = [];

  if (!e.month) errs.push('sin mes');
  if (!e.license_type) errs.push('sin titulación');
  if (!e.title) errs.push('sin título');
  if (!qs.length) errs.push('sin preguntas');

  for (const q of qs) {
    const o = optsOf(q.options);
    const badOpts = !Array.isArray(q.options) || o.length !== 4 || o.some(x => !x || !String(x).trim());
    if (!Number.isInteger(q.correct_index) || q.correct_index < 0 || q.correct_index > 3) qErrors.push({ id: q.id, exam: e.id, why: 'correct_index inválido' });
    if (badOpts) qErrors.push({ id: q.id, exam: e.id, why: 'opciones no son 4 no vacías' });
    if (!q.question_text || q.question_text.trim().length < 8) qErrors.push({ id: q.id, exam: e.id, why: 'enunciado vacío o <8 caracteres' });
    if (!CANON[e.license_type]?.includes(q.module)) qErrors.push({ id: q.id, exam: e.id, why: `módulo no canónico: ${q.module}` });
  }

  const expected = EXPECTED[e.license_type];
  if (expected && qs.length < expected) warns.push(`${qs.length}/${expected} preguntas`);

  const orders = qs.map(q => q.question_order).sort((a, b) => a - b);
  const dup = new Set(orders).size !== orders.length;
  const gaps = orders.some((v, i) => v !== i + 1);
  if (dup) warns.push('orden duplicado');
  else if (gaps) warns.push('orden con huecos');

  if (qs.some(q => !q.explanation || !q.explanation.trim())) warns.push('sin explicación');
  if (!e.pdf_url) warns.push('sin pdf_url');
  else if (WANT_PDF) {
    if (await checkPdf(e.pdf_url)) pdfOk++; else { pdfBad++; wantsPdf.push(e.id); }
  }
  if (!e.is_active) warns.push('inactivo');

  if (errs.length) examErrors.push({ id: e.id, region: e.region, license: e.license_type, year: e.year, month: e.month, why: errs });
  else if (warns.length) examWarnings.push({ id: e.id, region: e.region, license: e.license_type, year: e.year, month: e.month, why: warns });
}

const whyCounts = {};
for (const e of examErrors) for (const w of e.why) whyCounts['E:' + w] = (whyCounts['E:' + w] || 0) + 1;
for (const e of examWarnings) for (const w of e.why) whyCounts['A:' + w] = (whyCounts['A:' + w] || 0) + 1;

const result = {
  generated: new Date().toISOString(),
  exams: exams.length,
  questions: questions.length,
  examErrors: examErrors.length,
  examWarnings: examWarnings.length,
  questionErrors: qErrors.length,
  pdf: WANT_PDF ? { ok: pdfOk, bad: pdfBad } : 'no comprobado (usa --pdf)',
  detail: { examErrors, examWarnings: examWarnings.slice(0, 80), questionErrors: qErrors.slice(0, 80) },
};

if (AS_JSON) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`Exámenes: ${result.exams} · Preguntas: ${result.questions}`);
  console.log(`Errores de examen: ${result.examErrors} · Preguntas con error: ${result.questionErrors} · Exámenes con avisos: ${result.examWarnings}`);
  if (WANT_PDF) console.log(`PDF: ${pdfOk} OK · ${pdfBad} caídos`);
  const byWhy = whyCounts;
  if (Object.keys(byWhy).length) console.log('Desglose:', JSON.stringify(byWhy));
  if (examErrors.length) console.log('\nPrimeros exámenes con error:'); 
  for (const e of examErrors.slice(0, 15)) console.log(`  ${e.id} ${e.region} ${e.license} ${e.year} ${e.month} → ${e.why.join(', ')}`);
}
fs.writeFileSync(path.join(ROOT, 'scripts', 'audit-all-report.json'), JSON.stringify(result, null, 2));
process.exit(examErrors.length || qErrors.length ? 1 : 0);
