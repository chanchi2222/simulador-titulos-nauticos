/**
 * compare-pdfs-vs-json.js
 * Compara PDFs físicos vs JSON para detectar tests faltantes
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Rutas
const PDFS_DIR = join(__dirname, '..', 'admin-scripts', 'examenes madrid', 'MADRID');
const JSON_PATH = join(__dirname, '..', 'admin-scripts', 'examenes-madrid.json');

function findAllTests(dir, files = []) {
  const items = fs.readdirSync(dir);

  for (const item of items) {
    const fullPath = path.join(dir, item);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      findAllTests(fullPath, files);
    } else if (item.match(/test_\d+\.(pdf|jpg)$/i)) {
      files.push(fullPath);
    }
  }

  return files;
}

function parseTestPath(filePath) {
  const filename = path.basename(filePath);

  // patron_embarcaciones_recreo_madrid_abril_2026_test_01.jpg
  const match = filename.match(/([a-z_]+)_madrid_([a-z]+)_(\d{4})_test_(\d+)/i);

  if (!match) return null;

  const [, titulo, mes, year, testNum] = match;

  // Convertir título a tipo de licencia
  const licenseMap = {
    'patron_embarcaciones_recreo': 'PER',
    'patron_navegacion_basica': 'PNB',
    'patron_yate': 'PY',
    'capitan_yate': 'CY'
  };

  const license = licenseMap[titulo] || titulo.toUpperCase();

  return {
    license,
    mes: mes.charAt(0).toUpperCase() + mes.slice(1),
    year: parseInt(year),
    testNum: testNum,
    filename
  };
}

async function compare() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║        COMPARACIÓN PDFs FÍSICOS vs JSON                       ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // 1. Buscar todos los tests en PDFs
  console.log('📂 Escaneando PDFs...\n');
  const testFiles = findAllTests(PDFS_DIR);
  console.log(`✅ Encontrados ${testFiles.length} archivos de tests\n`);

  // 2. Parsear y agrupar
  const testsByExam = new Map();

  for (const file of testFiles) {
    const parsed = parseTestPath(file);
    if (!parsed) continue;

    const key = `${parsed.license}-${parsed.year}-${parsed.mes}`;

    if (!testsByExam.has(key)) {
      testsByExam.set(key, {
        license: parsed.license,
        year: parsed.year,
        mes: parsed.mes,
        tests: []
      });
    }

    testsByExam.get(key).tests.push(parsed.testNum);
  }

  // 3. Leer JSON
  console.log('📄 Leyendo JSON original...\n');
  const jsonData = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));

  // 4. Agrupar exámenes del JSON
  const jsonByExam = new Map();

  for (const examData of jsonData.exams) {
    const { license_type, year, month } = examData.exam;
    const key = `${license_type}-${year}-${month}`;

    if (!jsonByExam.has(key)) {
      jsonByExam.set(key, {
        license: license_type,
        year,
        mes: month,
        tests: []
      });
    }

    // Extraer test de URL
    const urls = typeof examData.exam.solutions_url === 'string'
      ? (examData.exam.solutions_url.startsWith('[')
          ? JSON.parse(examData.exam.solutions_url)
          : [examData.exam.solutions_url])
      : examData.exam.solutions_url;

    for (const url of urls) {
      const match = url.match(/test_(\d+)/);
      if (match) {
        jsonByExam.get(key).tests.push(match[1]);
      }
    }
  }

  // 5. Comparar
  console.log('═══ COMPARACIÓN DETALLADA ═══\n');
  console.log('| Convocatoria                    | PDFs | JSON | Faltan | Tests Faltantes |');
  console.log('|---------------------------------|------|------|--------|-----------------|');

  const missing = [];

  for (const [key, pdfData] of Array.from(testsByExam.entries()).sort()) {
    const jsonData = jsonByExam.get(key);

    const pdfTests = [...new Set(pdfData.tests)].sort();
    const jsonTests = jsonData ? [...new Set(jsonData.tests)].sort() : [];

    const missingTests = pdfTests.filter(t => !jsonTests.includes(t));

    const convName = `${pdfData.license} ${pdfData.year} ${pdfData.mes}`.padEnd(31);
    const pdfCount = pdfTests.length.toString().padStart(4);
    const jsonCount = jsonTests.length.toString().padStart(4);
    const missingCount = missingTests.length.toString().padStart(6);
    const missingStr = missingTests.length > 0
      ? missingTests.map(t => `Test ${t}`).join(', ')
      : '-';

    console.log(`| ${convName} | ${pdfCount} | ${jsonCount} | ${missingCount} | ${missingStr.substring(0, 15)} |`);

    if (missingTests.length > 0) {
      missing.push({
        key,
        ...pdfData,
        pdfTests,
        jsonTests,
        missingTests
      });
    }
  }

  // 6. Resumen
  console.log('\n═══ RESUMEN ═══\n');

  const totalMissing = missing.reduce((sum, m) => sum + m.missingTests.length, 0);

  console.log(`Total convocatorias en PDFs: ${testsByExam.size}`);
  console.log(`Total convocatorias en JSON: ${jsonByExam.size}`);
  console.log(`Convocatorias con tests faltantes: ${missing.length}`);
  console.log(`Total tests faltantes: ${totalMissing}\n`);

  // 7. Detalle de faltantes (solo PER)
  const missingPER = missing.filter(m => m.license === 'PER');

  if (missingPER.length > 0) {
    console.log('═══ TESTS FALTANTES - PER ═══\n');

    for (const m of missingPER) {
      console.log(`📝 ${m.license} Madrid ${m.mes} ${m.year}`);
      console.log(`   En PDFs: ${m.pdfTests.join(', ')}`);
      console.log(`   En JSON: ${m.jsonTests.join(', ')}`);
      console.log(`   FALTAN: ${m.missingTests.join(', ')}\n`);
    }
  }

  // 8. Conclusión
  console.log('═══ CONCLUSIÓN ═══\n');

  if (totalMissing === 0) {
    console.log('✅ Todos los tests de los PDFs están en el JSON\n');
  } else {
    console.log(`⚠️  FALTAN ${totalMissing} tests por importar\n`);
    console.log('Distribución por licencia:');

    const byLicense = {};
    for (const m of missing) {
      if (!byLicense[m.license]) byLicense[m.license] = 0;
      byLicense[m.license] += m.missingTests.length;
    }

    for (const [license, count] of Object.entries(byLicense)) {
      console.log(`  ${license}: ${count} tests`);
    }

    console.log('\nRecomendación:');
    console.log('  1. Extraer preguntas de los PDFs faltantes');
    console.log('  2. Verificar si son duplicados (comparar con tests existentes)');
    console.log('  3. Si son únicos, importar a la base de datos\n');
  }
}

compare().catch(console.error);
