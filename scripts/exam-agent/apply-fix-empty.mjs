#!/usr/bin/env node
/**
 * apply-fix-empty.mjs — Desactiva los exámenes sin preguntas (is_active = false).
 * Verifica antes y después. Reversible.
 */
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const DRY = !process.argv.includes('--apply');

async function countQuestions(examId) {
  const { count, error } = await supabase
    .from('questions')
    .select('*', { count: 'exact', head: true })
    .eq('exam_id', examId);
  if (error) throw error;
  return count || 0;
}

async function main() {
  const audit = JSON.parse(readFileSync('data/imports/supabase-audit.json', 'utf8'));
  const empties = audit.filter(e => e.q_count === 0);

  console.log(`Modo: ${DRY ? 'SIMULACIÓN (usa --apply para ejecutar)' : 'APLICANDO CAMBIOS'}`);
  console.log(`Candidatos del informe: ${empties.length}\n`);

  // 1. Re-verificar contra la BD (no confiar solo en el JSON)
  console.log('=== VERIFICACIÓN EN VIVO ===');
  const toDeactivate = [];
  for (const e of empties) {
    const n = await countQuestions(e.id);
    const { data: ex } = await supabase
      .from('exams')
      .select('id, title, is_active')
      .eq('id', e.id)
      .single();
    if (!ex) { console.log(`  ID:${e.id} — no existe, se omite`); continue; }
    if (n > 0) {
      console.log(`  ID:${e.id} — TIENE ${n} preguntas, se omite ⚠️`);
      continue;
    }
    toDeactivate.push({ id: e.id, title: ex.title, active: ex.is_active });
    console.log(`  ID:${e.id} — 0 preguntas, activo=${ex.is_active} → desactivar`);
  }

  console.log(`\nA desactivar: ${toDeactivate.length}`);

  if (toDeactivate.length === 0) {
    console.log('Nada que hacer.');
    return;
  }

  if (DRY) {
    console.log('\nSimulación. Ejecuta con --apply para desactivarlos.');
    return;
  }

  // 2. Desactivar en lotes
  console.log('\n=== DESACTIVANDO ===');
  const ids = toDeactivate.map(e => e.id);
  const { data, error } = await supabase
    .from('exams')
    .update({ is_active: false })
    .in('id', ids)
    .select('id, title, is_active');

  if (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }

  for (const d of data) {
    console.log(`  ✅ ID:${d.id} → is_active=${d.is_active}`);
  }
  console.log(`\nDesactivados: ${data.length}`);

  // 3. Verificar que no queda ningún activo vacío
  console.log('\n=== VERIFICACIÓN FINAL ===');
  const { data: activeExams } = await supabase
    .from('exams')
    .select('id, title')
    .eq('is_active', true);

  let stillEmpty = 0;
  const emptyActive = [];
  for (const e of activeExams || []) {
    const n = await countQuestions(e.id);
    if (n === 0) { stillEmpty++; emptyActive.push(e); }
  }
  console.log(`Exámenes activos: ${activeExams?.length || 0}`);
  console.log(`Activos SIN preguntas: ${stillEmpty} ${stillEmpty === 0 ? '✅' : '⚠️'}`);
  if (stillEmpty > 0) {
    for (const e of emptyActive) console.log(`  ID:${e.id} ${e.title}`);
  }

  // 4. Guardar registro del cambio
  const log = {
    fecha: new Date().toISOString(),
    accion: 'desactivar exámenes sin preguntas',
    desactivados: data.map(d => ({ id: d.id, title: d.title })),
    revertir_sql: `UPDATE exams SET is_active = true WHERE id IN (${ids.join(', ')});`,
  };
  writeFileSync('data/imports/fix-empty-exams-log.json', JSON.stringify(log, null, 2), 'utf8');
  console.log('\nRegistro guardado en data/imports/fix-empty-exams-log.json');
  console.log('Para revertir:');
  console.log(`  ${log.revertir_sql}`);
}

main().catch(e => { console.error(e); process.exit(1); });
