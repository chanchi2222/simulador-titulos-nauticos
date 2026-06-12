/**
 * check-exams-by-year.js
 * Verifica cuántos modelos hay por convocatoria después de la limpieza
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function checkByYear() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║        EXÁMENES PER MADRID POR AÑO Y CONVOCATORIA            ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  const { data: exams } = await supabase
    .from('exams')
    .select('title, year, month')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .order('year', { ascending: false })
    .order('month', { ascending: true });

  // Agrupar por año y mes
  const byConvocatoria = new Map();

  for (const exam of exams) {
    const key = `${exam.year}-${exam.month}`;
    if (!byConvocatoria.has(key)) {
      byConvocatoria.set(key, []);
    }
    byConvocatoria.get(key).push(exam.title);
  }

  // Mostrar resultados
  console.log('| Año  | Mes        | Modelos | Detalle                     |');
  console.log('|------|------------|---------|------------------------------|');

  for (const [key, titles] of Array.from(byConvocatoria.entries()).sort().reverse()) {
    const [year, month] = key.split('-');

    // Contar modelos
    const hasA = titles.some(t => t.includes('Modelo A'));
    const hasB = titles.some(t => t.includes('Modelo B'));
    const hasC = titles.some(t => t.includes('Modelo C'));

    const count = titles.length;
    const models = [
      hasA ? 'A' : '',
      hasB ? 'B' : '',
      hasC ? 'C' : ''
    ].filter(Boolean).join(', ');

    const detail = count === 1 ? 'Solo 1 modelo' : `${count} modelos`;

    console.log(`| ${year} | ${month.padEnd(10)} | ${count}       | ${models.padEnd(28)} |`);
  }

  console.log('\n═══ Resumen por Período ═══\n');

  // Periodo 2022-2026
  const recent = Array.from(byConvocatoria.entries())
    .filter(([key]) => {
      const year = parseInt(key.split('-')[0]);
      return year >= 2022;
    });

  console.log('📊 2022-2026 (período reciente):');
  console.log(`   Total convocatorias: ${recent.length}`);

  let onlyA = 0, bothAB = 0;
  for (const [key, titles] of recent) {
    if (titles.length === 1) onlyA++;
    else if (titles.length === 2) bothAB++;
  }

  console.log(`   Solo Modelo A: ${onlyA}`);
  console.log(`   Modelo A + B: ${bothAB}`);
  console.log('');

  // Periodo 2016-2021
  const old = Array.from(byConvocatoria.entries())
    .filter(([key]) => {
      const year = parseInt(key.split('-')[0]);
      return year < 2022;
    });

  console.log('📊 2016-2021 (período antiguo):');
  console.log(`   Total convocatorias: ${old.length}`);

  let oldOnlyA = 0, oldBothAB = 0, oldABC = 0;
  for (const [key, titles] of old) {
    if (titles.length === 1) oldOnlyA++;
    else if (titles.length === 2) oldBothAB++;
    else if (titles.length === 3) oldABC++;
  }

  console.log(`   Solo Modelo A: ${oldOnlyA}`);
  console.log(`   Modelo A + B: ${oldBothAB}`);
  console.log(`   Modelo A + B + C: ${oldABC}`);
  console.log('');

  console.log('═══ Conclusión ═══\n');
  console.log('Después de la limpieza:');
  console.log(`  - 2022-2026: ${onlyA} convocatorias con SOLO 1 modelo (A)`);
  console.log(`  - 2022-2026: ${bothAB} convocatorias con 2 modelos (A + B)`);
  console.log(`  - 2016-2021: ${oldBothAB} convocatorias con 2 modelos (A + B)`);
  console.log(`  - 2016-2021: ${oldOnlyA} convocatorias con 1 modelo (A)`);
  console.log('');

  if (bothAB > 0) {
    console.log('⚠️  ATENCIÓN: Algunas convocatorias 2022-2026 todavía tienen Modelo B');
    console.log('    Esto puede significar que:');
    console.log('    1. No todos los Modelos B de ese período eran duplicados');
    console.log('    2. O falta ejecutar la limpieza completa\n');
  } else {
    console.log('✅ Correcto: Todas las convocatorias 2022-2026 tienen solo 1 modelo\n');
  }
}

checkByYear().catch(console.error);
