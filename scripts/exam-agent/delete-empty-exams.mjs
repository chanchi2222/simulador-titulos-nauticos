#!/usr/bin/env node
/**
 * delete-empty-exams.mjs — Borra los exámenes sin preguntas (con backup previo).
 *
 * Solo borra si:
 *   - el examen tiene 0 preguntas
 *   - no hay resultados/historial/fallos de usuarios apuntando a él
 *
 * Uso: node delete-empty-exams.mjs [--apply]
 */
import 'dotenv/config';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const EMPTY_IDS = [1642, 1643, 1644, 1645, 1646, 1647, 1648, 1649, 1650, 1651,
  1653, 1654, 1655, 1656, 1657, 1658, 1659, 1660, 1661, 1662];

const APPLY = process.argv.includes('--apply');

async function count(table, col, ids) {
  const { count, error } = await supabase
    .from(table).select('*', { count: 'exact', head: true }).in(col, ids);
  if (error) throw new Error(`${table}.${col}: ${error.message}`);
  return count || 0;
}

async function main() {
  console.log(`Modo: ${APPLY ? 'BORRANDO' : 'SIMULACIÓN (usa --apply)'}\n`);

  // 1. Leer los registros actuales
  const { data: rows, error } = await supabase
    .from('exams')
    .select('*')
    .in('id', EMPTY_IDS);
  if (error) throw error;
  console.log(`Registros encontrados: ${rows.length}`);

  // 2. Verificar que siguen sin preguntas
  const qCount = {};
  const { data: qs } = await supabase.from('questions').select('exam_id').in('exam_id', EMPTY_IDS);
  for (const q of qs || []) qCount[q.exam_id] = (qCount[q.exam_id] || 0) + 1;

  const safe = [];
  for (const r of rows) {
    const n = qCount[r.id] || 0;
    if (n > 0) { console.log(`  ⚠️  ID:${r.id} tiene ${n} preguntas → NO se borra`); continue; }
    safe.push(r);
  }
  console.log(`Sin preguntas: ${safe.length}\n`);

  if (safe.length === 0) { console.log('Nada que borrar.'); return; }
  const ids = safe.map(r => r.id);

  // 3. Comprobar referencias de usuarios
  console.log('=== REFERENCIAS DE USUARIO ===');
  const refs = {
    'exam_results.exam_id': await count('exam_results', 'exam_id', ids),
    'exam_history.exam_key': await count('exam_history', 'exam_key', ids),
    'user_failures.exam_id': await count('user_failures', 'exam_id', ids),
    'questions.exam_id': await count('questions', 'exam_id', ids),
  };
  let total = 0;
  for (const [k, v] of Object.entries(refs)) {
    console.log(`  ${v === 0 ? '🟢' : '🔴'} ${k}: ${v}`);
    total += v;
  }
  if (total > 0) {
    console.log('\n❌ Hay referencias. Abortando para no romper historiales.');
    process.exit(1);
  }

  // 4. Backup antes de borrar
  mkdirSync('data/backups', { recursive: true });
  const backup = {
    fecha: new Date().toISOString(),
    motivo: 'Exámenes sin preguntas (todos de Canarias)',
    registros: safe,
  };
  const backupPath = `data/backups/exams-borrados-${new Date().toISOString().slice(0, 10)}.json`;
  writeFileSync(backupPath, JSON.stringify(backup, null, 2), 'utf8');
  console.log(`\n💾 Backup guardado: ${backupPath} (${safe.length} registros)`);

  if (!APPLY) {
    console.log('\nSimulación. Nada borrado. Ejecuta con --apply.');
    console.log(`Se borrarían: ${ids.join(', ')}`);
    return;
  }

  // 5. Borrar
  console.log('\n=== BORRANDO ===');
  const { data: deleted, error: dErr } = await supabase
    .from('exams')
    .delete()
    .in('id', ids)
    .select('id, title');
  if (dErr) { console.error('Error:', dErr.message); process.exit(1); }

  for (const d of deleted) console.log(`  🗑️  ID:${d.id} ${d.title?.slice(0, 55)}`);
  console.log(`\nBorrados: ${deleted.length}`);

  // 6. Verificar
  console.log('\n=== VERIFICACIÓN FINAL ===');
  const { data: rest } = await supabase.from('exams').select('id').in('id', ids);
  console.log(`Quedan de los borrados: ${rest?.length || 0} ${rest?.length === 0 ? '✅' : '⚠️'}`);

  const { count: totalExams } = await supabase.from('exams').select('*', { count: 'exact', head: true });
  const { count: totalQ } = await supabase.from('questions').select('*', { count: 'exact', head: true });
  console.log(`Exámenes en BD ahora: ${totalExams}`);
  console.log(`Preguntas en BD: ${totalQ}`);
}

main().catch(e => { console.error(e); process.exit(1); });
