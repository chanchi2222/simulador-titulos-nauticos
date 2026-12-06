#!/usr/bin/env node
/**
 * check-duplicates.mjs — Analiza duplicados y huérfanos en exams.
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const PAGE = 1000;
async function fetchAll(table, cols) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(cols).order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    if (!data?.length) break;
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out;
}

async function main() {
  const exams = await fetchAll('exams', 'id, title, region, year, month, license_type, is_active');
  const questions = await fetchAll('questions', 'exam_id');
  const qCount = {};
  for (const q of questions) qCount[q.exam_id] = (qCount[q.exam_id] || 0) + 1;

  // 1. Huérfanos: CY Nov 2024 Lanzarote
  console.log('=== HUÉRFANOS: CY Canarias Noviembre 2024 ===');
  const cyNov = exams.filter(e =>
    e.region === 'Canarias' && e.year === 2024 && e.month === 'Noviembre' && e.license_type === 'CY');
  for (const e of cyNov) {
    console.log(`  ID:${e.id} | ${e.title} | ${qCount[e.id] || 0} preguntas`);
  }

  // 2. Duplicados por (region, year, month, license)
  console.log('\n=== GRUPOS DUPLICADOS (misma región/año/mes/licencia) ===');
  const groups = {};
  for (const e of exams) {
    const key = `${e.region}|${e.year}|${e.month || ''}|${e.license_type}`;
    (groups[key] ||= []).push(e);
  }
  const dupGroups = Object.entries(groups).filter(([, v]) => v.length > 1);
  console.log(`Grupos con más de un registro: ${dupGroups.length}`);

  let totalDup = 0;
  for (const [k, v] of dupGroups) totalDup += v.length;
  console.log(`Registros implicados: ${totalDup}`);

  // 3. Duplicados donde una copia tiene preguntas y otra no
  console.log('\n=== DUPLICADOS CON PREGUNTAS EN UNA COPIA Y NO EN OTRA ===');
  const mixed = [];
  for (const [k, v] of dupGroups) {
    const withQ = v.filter(e => (qCount[e.id] || 0) > 0);
    const withoutQ = v.filter(e => !qCount[e.id]);
    if (withQ.length && withoutQ.length) {
      mixed.push({ key: k, withQ: withQ.map(e => `${e.id}(${qCount[e.id]}q)`), withoutQ: withoutQ.map(e => e.id) });
    }
  }
  console.log(`Grupos mixtos: ${mixed.length}`);
  for (const g of mixed) {
    console.log(`  ${g.key}`);
    console.log(`     con preguntas: ${g.withQ.join(', ')}`);
    console.log(`     vacíos:        ${g.withoutQ.join(', ')}`);
  }

  // 4. Duplicados donde AMBAS copias tienen preguntas
  console.log('\n=== DUPLICADOS DONDE AMBAS COPIAS TIENEN PREGUNTAS ===');
  const both = [];
  for (const [k, v] of dupGroups) {
    const withQ = v.filter(e => (qCount[e.id] || 0) > 0);
    if (withQ.length > 1) both.push({ key: k, items: withQ.map(e => `${e.id}(${qCount[e.id]}q)`) });
  }
  console.log(`Grupos: ${both.length}`);
  for (const g of both) console.log(`  ${g.key} → ${g.items.join(', ')}`);

  // 5. Exámenes vacíos totales y activos
  const empty = exams.filter(e => !qCount[e.id]);
  console.log('\n=== EXÁMENES VACÍOS ===');
  console.log(`Total: ${empty.length}`);
  console.log(`Activos: ${empty.filter(e => e.is_active).length}`);
  console.log(`Inactivos: ${empty.filter(e => !e.is_active).length}`);

  // 6. ¿La app filtra por is_active?
  console.log('\n=== EXÁMENES INACTIVOS (total) ===');
  console.log(`Inactivos en BD: ${exams.filter(e => !e.is_active).length}`);
}

main().catch(e => { console.error(e); process.exit(1); });
