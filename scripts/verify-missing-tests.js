/**
 * verify-missing-tests.js
 * Verifica si faltan Tests 03 y 04 en la importación
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function verifyMissing() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║         VERIFICACIÓN DE TESTS FALTANTES (2022-2026)          ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // 1. Verificar en JSON original
  console.log('═══ Análisis del JSON Original ═══\n');

  const jsonPath = join(__dirname, '..', 'admin-scripts', 'examenes-madrid.json');
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

  // Filtrar exámenes PER de 2022-2026
  const recentPER = data.exams.filter(e =>
    e.exam.license_type === 'PER' &&
    e.exam.year >= 2022 &&
    e.exam.year <= 2026
  );

  console.log(`Total exámenes PER 2022-2026 en JSON: ${recentPER.length}\n`);

  // Analizar URLs de tests
  const testsByYear = new Map();

  for (const examData of recentPER) {
    const { title, solutions_url, year, month } = examData.exam;
    const key = `${year}-${month}`;

    if (!testsByYear.has(key)) {
      testsByYear.set(key, { title: `${year} ${month}`, tests: [] });
    }

    // Extraer número de test de URL
    const urls = typeof solutions_url === 'string'
      ? (solutions_url.startsWith('[') ? JSON.parse(solutions_url) : [solutions_url])
      : solutions_url;

    for (const url of urls) {
      const match = url.match(/test_(\d+)/);
      if (match) {
        testsByYear.get(key).tests.push(match[1]);
      }
    }
  }

  console.log('Tests en JSON por convocatoria:\n');
  console.log('| Año-Mes         | Tests en JSON | ¿Tiene 4 tests? |');
  console.log('|-----------------|---------------|-----------------|');

  for (const [key, data] of Array.from(testsByYear.entries()).sort().reverse()) {
    const uniqueTests = [...new Set(data.tests)].sort();
    const testsStr = uniqueTests.join(', ');
    const has4 = uniqueTests.length === 4 ? '✅' : '❌';

    console.log(`| ${key.padEnd(15)} | ${testsStr.padEnd(13)} | ${has4.padEnd(15)} |`);
  }

  // 2. Verificar en Supabase
  console.log('\n═══ Verificación en Supabase ═══\n');

  const { data: examsDB } = await supabase
    .from('exams')
    .select('title, year, month')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .gte('year', 2022)
    .lte('year', 2026)
    .order('year', { ascending: false });

  const byConvocatoriaDB = new Map();

  for (const exam of examsDB) {
    const key = `${exam.year}-${exam.month}`;
    if (!byConvocatoriaDB.has(key)) {
      byConvocatoriaDB.set(key, 0);
    }
    byConvocatoriaDB.set(key, byConvocatoriaDB.get(key) + 1);
  }

  console.log('Modelos en Supabase por convocatoria:\n');
  console.log('| Año-Mes         | Modelos en BD | Esperados |');
  console.log('|-----------------|---------------|-----------|');

  for (const [key, countDB] of Array.from(byConvocatoriaDB.entries()).sort().reverse()) {
    const testsInJSON = testsByYear.get(key)?.tests.length || 0;
    const status = countDB === testsInJSON ? '✅' : '⚠️';

    console.log(`| ${key.padEnd(15)} | ${String(countDB).padEnd(13)} | ${String(testsInJSON).padEnd(9)} ${status} |`);
  }

  // 3. Conclusión
  console.log('\n═══ CONCLUSIÓN ═══\n');

  const missing = Array.from(testsByYear.entries()).filter(([key, data]) => {
    const countDB = byConvocatoriaDB.get(key) || 0;
    return data.tests.length > countDB;
  });

  if (missing.length > 0) {
    console.log('⚠️  PROBLEMA DETECTADO:\n');
    console.log('Las siguientes convocatorias tienen MENOS modelos en BD que tests en JSON:\n');

    for (const [key, data] of missing) {
      const countDB = byConvocatoriaDB.get(key) || 0;
      const uniqueTests = [...new Set(data.tests)].sort();
      console.log(`  ${key}:`);
      console.log(`    Tests en JSON: ${uniqueTests.join(', ')} (${uniqueTests.length} tests)`);
      console.log(`    Modelos en BD: ${countDB}`);
      console.log(`    FALTAN: ${uniqueTests.length - countDB} modelos\n`);
    }

    console.log('CAUSA PROBABLE:');
    console.log('  Los Tests 03 y 04 NO fueron importados desde el JSON original.');
    console.log('  O fueron eliminados incorrectamente durante la limpieza.\n');

    console.log('SOLUCIÓN:');
    console.log('  1. Restaurar desde backups si se eliminaron por error');
    console.log('  2. O importar Tests 03 y 04 faltantes desde PDFs oficiales');
    console.log('');
  } else {
    console.log('✅ Todo correcto: Todos los tests del JSON están en la BD\n');
    console.log('NOTA: Si el PDF oficial tiene más tests que el JSON,');
    console.log('      significa que esos tests nunca fueron importados.\n');
  }
}

verifyMissing().catch(console.error);
