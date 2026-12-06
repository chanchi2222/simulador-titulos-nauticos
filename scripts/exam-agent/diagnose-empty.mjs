#!/usr/bin/env node
/**
 * diagnose-empty.mjs — Investiga los exámenes sin preguntas.
 */
import 'dotenv/config';
import { readFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

async function main() {
  const audit = JSON.parse(readFileSync('data/imports/supabase-audit.json', 'utf8'));
  const empties = audit.filter(e => e.q_count === 0);
  console.log(`Exámenes con 0 preguntas: ${empties.length}\n`);

  // 1. ¿Existen tablas alternativas?
  console.log('=== TABLAS ALTERNATIVAS ===');
  for (const t of ['exam_questions', 'question_exam', 'exam_items', 'questions_old']) {
    const { error, count } = await supabase.from(t).select('*', { count: 'exact', head: true });
    if (error) console.log(`  ${t}: NO existe (${error.code})`);
    else console.log(`  ${t}: EXISTE con ${count} filas`);
  }

  // 2. Para cada vacío, buscar gemelo con preguntas
  console.log('\n=== CADA VACÍO: ¿TIENE GEMELO CON PREGUNTAS? ===\n');
  let withTwin = 0, orphan = 0;
  const orphans = [];

  for (const e of empties) {
    // Buscar exámenes con misma region/year/month/license (sin el propio)
    const { data: same } = await supabase
      .from('exams')
      .select('id, title')
      .eq('region', e.region)
      .eq('year', e.year)
      .eq('license_type', e.license_type);

    const others = (same || []).filter(s => s.id !== e.id);
    let twin = null;
    if (others.length > 0) {
      const ids = others.map(o => o.id);
      const { data: qRows } = await supabase.from('questions').select('exam_id').in('exam_id', ids);
      const counts = {};
      for (const q of qRows || []) counts[q.exam_id] = (counts[q.exam_id] || 0) + 1;
      const best = others.filter(o => (counts[o.id] || 0) > 0).sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0))[0];
      if (best) twin = { ...best, q: counts[best.id] };
    }

    const label = `${e.month || '?'} ${e.year}`;
    if (twin) {
      withTwin++;
      console.log(`✅ ID:${e.id} ${e.region} ${e.license_type} ${label} → gemelo ID:${twin.id} con ${twin.q} preguntas`);
    } else {
      orphan++;
      orphans.push(e);
      console.log(`❌ ID:${e.id} ${e.region} ${e.license_type} ${label} → SIN gemelo con preguntas`);
      console.log(`     "${e.title}"`);
    }
  }

  console.log('\n=== CONCLUSIÓN ===');
  console.log(`Con gemelo (duplicados): ${withTwin}`);
  console.log(`Huérfanos (sin preguntas en ninguna copia): ${orphan}`);
  if (orphans.length) {
    console.log('\nHuérfanos a eliminar o completar:');
    for (const o of orphans) console.log(`  ID:${o.id} ${o.region} ${o.license_type} ${o.month || ''} ${o.year} — "${o.title}"`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
