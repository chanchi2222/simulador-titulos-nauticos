/**
 * AUDITORÍA DE CALIDAD de los exámenes de Cataluña.
 * Comprueba absolutamente todo y marca cada problema.
 */

import { createClient } from '@supabase/supabase-js';

const sb = createClient(
  'https://lizdcgchdwoejgvsywnn.supabase.co',
  'sb_publishable_p4IjzNJ1U0sdXkCm0C78bw_3OC3LcoN',
  { auth: { persistSession: false } }
);

const ESPERADO = { PER: 45, PNB: 27, PY: 40, CY: 40 };

const { data: exams } = await sb.from('exams')
  .select('*')
  .eq('region', 'Cataluña')
  .order('year', { ascending: false })
  .order('id');

console.log(`Auditando ${exams.length} exámenes de Cataluña\n`);

const problemas = [];
let examenesOk = 0;

for (const e of exams) {
  const p = [];

  // ── 1. PDF accesible ────────────────────────────────────────────────
  if (!e.pdf_url) {
    p.push('sin pdf_url');
  } else {
    try {
      const r = await fetch(e.pdf_url, { method: 'HEAD' });
      if (!r.ok) p.push(`pdf_url HTTP ${r.status}`);
    } catch { p.push('pdf_url inaccesible'); }
  }

  // ── 2. Metadatos ────────────────────────────────────────────────────
  if (!e.month) p.push('sin mes');
  if (!e.license_type) p.push('sin license_type');
  if (!e.title || e.title.length < 10) p.push('título sospechoso');

  // ── 3. Preguntas ────────────────────────────────────────────────────
  const { data: qs } = await sb.from('questions')
    .select('id, question_order, question_text, options, correct_index, module, explanation, image_url')
    .eq('exam_id', e.id)
    .order('question_order');

  const n = qs?.length || 0;
  const esperado = ESPERADO[e.license_type] || 45;

  if (n === 0) {
    p.push('SIN PREGUNTAS');
  } else {
    if (n < esperado) p.push(`${n}/${esperado} preguntas`);

    // Orden consecutivo
    const ordenes = qs.map(q => q.question_order);
    const faltan = [];
    for (let i = 1; i <= esperado; i++) if (!ordenes.includes(i)) faltan.push(i);
    if (faltan.length) p.push(`faltan P${faltan.slice(0, 6).join(',')}${faltan.length > 6 ? '…' : ''}`);

    // Texto
    const sinTexto = qs.filter(q => !q.question_text || q.question_text.trim().length < 8);
    if (sinTexto.length) p.push(`${sinTexto.length} sin texto`);

    // Opciones
    const opcionesMal = qs.filter(q => {
      const o = q.options;
      if (!o) return true;
      const v = Array.isArray(o) ? o : Object.values(o);
      return v.length !== 4 || v.some(x => !x || String(x).trim().length === 0);
    });
    if (opcionesMal.length) p.push(`${opcionesMal.length} con opciones incompletas`);

    // Respuesta
    const sinResp = qs.filter(q => q.correct_index === null || q.correct_index === undefined || q.correct_index < 0 || q.correct_index > 3);
    if (sinResp.length) p.push(`${sinResp.length} sin respuesta válida`);

    // Módulo
    const sinMod = qs.filter(q => !q.module || q.module === 'General');
    if (sinMod.length) p.push(`${sinMod.length} sin módulo`);

    // Explicaciones
    const sinExp = qs.filter(q => !q.explanation || !q.explanation.trim());
    if (sinExp.length) p.push(`${sinExp.length}/${n} sin explicación`);
  }

  if (p.length === 0) examenesOk++;
  else problemas.push({ id: e.id, title: e.title, p });

  const icono = p.length === 0 ? '✅' : '⚠️ ';
  console.log(`${icono} ${String(e.id).padEnd(5)} ${e.title.padEnd(46)} ${String(n).padStart(3)}Q  ${p.length ? p.join(' · ') : 'OK'}`);
}

console.log(`\n${'='.repeat(70)}`);
console.log(`PERFECTOS: ${examenesOk} de ${exams.length}`);
console.log(`CON PROBLEMAS: ${problemas.length}`);

// ── Comparar con un examen de otra región (referencia) ─────────────────
const { data: ref } = await sb.from('exams')
  .select('id, title, region, license_type').eq('region', 'Murcia').limit(1);

if (ref?.length) {
  const e = ref[0];
  const { data: qs } = await sb.from('questions')
    .select('question_text, options, correct_index, module, explanation')
    .eq('exam_id', e.id).limit(3);
  console.log(`\n${'='.repeat(70)}`);
  console.log(`REFERENCIA (examen ya existente): ${e.title}`);
  console.log('='.repeat(70));
  qs?.forEach(q => {
    console.log(`  módulo: ${q.module} | explicación: ${q.explanation ? q.explanation.substring(0, 70) : 'NINGUNA'}`);
  });
}
