#!/usr/bin/env node
/**
 * audit-supabase.mjs — Auditoría completa de exámenes y preguntas en Supabase.
 * Pagina todas las consultas para no perder filas por el límite de 1000.
 */
import 'dotenv/config';
import { writeFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const PAGE = 1000;

async function fetchAll(table, columns, orderBy = 'id') {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(columns)
      .order(orderBy)
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  return rows;
}

async function main() {
  console.log('Leyendo exámenes...');
  const exams = await fetchAll(
    'exams',
    'id, title, region, year, month, license_type, is_active'
  );
  console.log(`  ${exams.length} exámenes`);

  console.log('Leyendo preguntas (paginado)...');
  const questions = await fetchAll('questions', 'exam_id, correct_index, explanation');
  console.log(`  ${questions.length} preguntas`);

  // Agregados
  const qCount = {};
  const qNoAnswer = {};
  const qNoExplanation = {};
  for (const q of questions) {
    const id = q.exam_id;
    qCount[id] = (qCount[id] || 0) + 1;
    if (q.correct_index === null || q.correct_index === undefined) qNoAnswer[id] = (qNoAnswer[id] || 0) + 1;
    if (!q.explanation) qNoExplanation[id] = (qNoExplanation[id] || 0) + 1;
  }

  const rows = exams.map(e => ({
    id: e.id,
    region: e.region,
    year: e.year,
    month: e.month,
    license_type: e.license_type,
    title: e.title,
    is_active: e.is_active,
    q_count: qCount[e.id] || 0,
    q_no_answer: qNoAnswer[e.id] || 0,
    q_no_explanation: qNoExplanation[e.id] || 0,
  }));

  writeFileSync('data/imports/supabase-audit.json', JSON.stringify(rows, null, 2), 'utf8');

  const withQ = rows.filter(r => r.q_count > 0).length;
  const noAnswer = rows.reduce((a, r) => a + r.q_no_answer, 0);
  const noExpl = rows.reduce((a, r) => a + r.q_no_explanation, 0);

  console.log('\n=== TOTALES ===');
  console.log(`Exámenes:            ${rows.length}`);
  console.log(`Con preguntas:       ${withQ}`);
  console.log(`Sin preguntas:       ${rows.length - withQ}`);
  console.log(`Preguntas totales:   ${questions.length}`);
  console.log(`Sin respuesta:       ${noAnswer}`);
  console.log(`Sin explicación:     ${noExpl}`);
  console.log('\nGuardado en data/imports/supabase-audit.json');
}

main().catch(e => { console.error(e); process.exit(1); });
