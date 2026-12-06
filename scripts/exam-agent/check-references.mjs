#!/usr/bin/env node
/**
 * check-references.mjs — ¿Hay datos de usuarios que apunten a los exámenes vacíos?
 */
import 'dotenv/config';
import { readFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const EMPTY_IDS = [1642, 1643, 1644, 1645, 1646, 1647, 1648, 1649, 1650, 1651,
  1653, 1654, 1655, 1656, 1657, 1658, 1659, 1660, 1661, 1662];

// Columnas candidatas por tabla
const TARGETS = [
  { table: 'exam_results', cols: ['exam_id', 'exam_key'] },
  { table: 'exam_history', cols: ['exam_id', 'exam_key'] },
  { table: 'user_failures', cols: ['exam_id', 'question_id'] },
  { table: 'questions', cols: ['exam_id'] },
];

async function main() {
  console.log('Comprobando referencias a los 20 exámenes vacíos...\n');

  let totalRefs = 0;
  for (const { table, cols } of TARGETS) {
    // Descubrir columnas reales de la tabla
    const { data: sample, error: sErr } = await supabase.from(table).select('*').limit(1);
    if (sErr) { console.log(`⚠️  ${table}: ${sErr.message}`); continue; }
    const realCols = sample?.[0] ? Object.keys(sample[0]) : [];
    const usable = cols.filter(c => realCols.includes(c));
    if (usable.length === 0) {
      console.log(`ℹ️  ${table}: no tiene columnas de referencia (${realCols.join(', ')})`);
      continue;
    }

    for (const col of usable) {
      const { count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true })
        .in(col, EMPTY_IDS);
      if (error) { console.log(`⚠️  ${table}.${col}: ${error.message}`); continue; }
      const icon = count > 0 ? '🔴' : '🟢';
      console.log(`${icon} ${table}.${col}: ${count} referencias`);
      if (count > 0) totalRefs += count;
    }
  }

  console.log('\n' + '='.repeat(55));
  if (totalRefs === 0) {
    console.log('✅ SIN REFERENCIAS: los 20 exámenes no tienen datos asociados.');
    console.log('   Borrarlos es seguro (no afecta a ningún usuario).');
  } else {
    console.log(`⚠️  HAY ${totalRefs} REFERENCIAS: borrar rompería historiales.`);
    console.log('   Mejor mantenerlos desactivados.');
  }
}

main().catch(e => { console.error(e); process.exit(1); });
