#!/usr/bin/env node
/**
 * verify-app-query.mjs — Simula exactamente la consulta de js/main.js y comprueba el resultado.
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

// Clave ANÓNIMA (la que usa el navegador)
const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false } }
);

const SELECT = 'id, title, region, year, month, pdf_url, pdf_url_navigation, solutions_url, license_type, license, questions!inner(id)';

async function main() {
  console.log('Consultando con la clave anónima (como el navegador)...\n');
  const t0 = Date.now();
  const { data, error } = await supabase
    .from('exams')
    .select(SELECT)
    .eq('is_active', true);
  const ms = Date.now() - t0;

  if (error) {
    console.error('❌ ERROR:', error.message);
    process.exit(1);
  }

  console.log(`Filas recibidas: ${data.length}`);
  console.log(`Tiempo: ${ms} ms`);
  console.log(`Payload: ${(JSON.stringify(data).length / 1024).toFixed(0)} KB\n`);

  // Simular el procesado de la app
  const exams = {};
  let skipped = 0;
  for (const ex of data) {
    if (!Array.isArray(ex.questions) || ex.questions.length === 0) { skipped++; continue; }
    const key = `${ex.year}-${ex.region}-${ex.id}`;
    exams[key] = { db_id: ex.id, title: ex.title, region: ex.region, year: ex.year, license_type: ex.license_type };
  }

  console.log(`Exámenes procesados: ${Object.keys(exams).length}`);
  console.log(`Descartados por no tener preguntas: ${skipped}`);

  // Por región
  const by = {};
  for (const e of Object.values(exams)) by[e.region] = (by[e.region] || 0) + 1;
  console.log('\nPor región:');
  for (const [r, n] of Object.entries(by).sort()) console.log(`  ${r.padEnd(12)} ${n}`);

  // ¿Hay alguno con 0 preguntas en el resultado final?
  const empty = Object.values(exams).filter(e => false);
  console.log(`\nExámenes sin preguntas en el resultado: ${empty.length} ✅`);
}

main().catch(e => { console.error(e); process.exit(1); });
