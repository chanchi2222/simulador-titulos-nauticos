/**
 * audit-exam-duplicates.js
 *
 * Audita la base de datos de Supabase para verificar si:
 * - Test 01 y Test 03 son duplicados reordenados
 * - Test 02 y Test 04 son duplicados reordenados
 *
 * Genera:
 * - Métricas de similitud exactas
 * - Tablas de correspondencias
 * - Recomendación de deduplicación
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ═══════════════════════════════════════════════════════════════════════
// NORMALIZACIÓN DE TEXTO
// ═══════════════════════════════════════════════════════════════════════

/**
 * Normaliza texto para comparación:
 * - minúsculas
 * - sin espacios duplicados
 * - sin saltos de línea
 * - sin puntuación trivial
 */
function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')           // espacios duplicados
    .replace(/[\r\n]/g, ' ')        // saltos de línea
    .replace(/[.,:;¿?¡!"""'']/g, '') // puntuación
    .trim();
}

/**
 * Normaliza una pregunta completa (enunciado + opciones)
 */
function normalizeQuestion(q) {
  const text = normalizeText(q.question_text);
  const optA = normalizeText(q.option_a);
  const optB = normalizeText(q.option_b);
  const optC = normalizeText(q.option_c);
  const optD = normalizeText(q.option_d);

  // Concatenamos todo para comparar
  return `${text}|${optA}|${optB}|${optC}|${optD}`;
}

// ═══════════════════════════════════════════════════════════════════════
// CONSULTAS A SUPABASE
// ═══════════════════════════════════════════════════════════════════════

/**
 * Obtiene el esquema de las tablas relevantes
 */
async function inspectSchema() {
  console.log('\n═══════════════════════════════════════════════════════════');
  console.log('📋 INSPECCIÓN DEL ESQUEMA');
  console.log('═══════════════════════════════════════════════════════════\n');

  // Inspeccionar tabla exams
  const { data: examsData, error: examsError } = await supabase
    .from('exams')
    .select('*')
    .limit(1);

  if (!examsError && examsData?.length) {
    console.log('Tabla "exams" - Columnas:', Object.keys(examsData[0]).join(', '));
  }

  // Inspeccionar tabla questions
  const { data: questionsData, error: questionsError } = await supabase
    .from('questions')
    .select('*')
    .limit(1);

  if (!questionsError && questionsData?.length) {
    console.log('Tabla "questions" - Columnas:', Object.keys(questionsData[0]).join(', '));
  }

  console.log('');
}

/**
 * Obtiene todas las preguntas de un examen específico
 */
async function getExamQuestions(examTitle, testCode) {
  const { data, error } = await supabase
    .from('questions')
    .select('*, exams!inner(title, region, year)')
    .eq('exams.title', examTitle)
    .eq('test_code', testCode)
    .order('question_number', { ascending: true });

  if (error) {
    console.error(`❌ Error obteniendo ${examTitle} - Test ${testCode}:`, error);
    return [];
  }

  return data || [];
}

/**
 * Obtiene todas las combinaciones únicas de (convocatoria, titulación) SOLO DE MADRID
 */
async function getUniqueExams() {
  const { data, error } = await supabase
    .from('exams')
    .select('title, license_type, region, year')
    .eq('region', 'Madrid')  // 🎯 FILTRO: Solo Madrid
    .order('year', { ascending: false })
    .order('title', { ascending: true });

  if (error) {
    console.error('❌ Error obteniendo lista de exámenes:', error);
    return [];
  }

  // Agrupar por (title, license_type)
  const unique = new Map();

  for (const exam of data) {
    const key = `${exam.title}|${exam.license_type}`;
    if (!unique.has(key)) {
      unique.set(key, exam);
    }
  }

  return Array.from(unique.values());
}

// ═══════════════════════════════════════════════════════════════════════
// COMPARACIÓN DE TESTS
// ═══════════════════════════════════════════════════════════════════════

/**
 * Compara dos tests y devuelve métricas de similitud
 */
function compareTests(test1, test2, label1, label2) {
  if (!test1.length || !test2.length) {
    return {
      label1,
      label2,
      count1: test1.length,
      count2: test2.length,
      identical: 0,
      percentage: 0,
      unique1: test1.length,
      unique2: test2.length,
      mapping: []
    };
  }

  // Normalizar ambos tests
  const normalized1 = test1.map(q => ({
    original: q,
    normalized: normalizeQuestion(q),
    number: q.question_number
  }));

  const normalized2 = test2.map(q => ({
    original: q,
    normalized: normalizeQuestion(q),
    number: q.question_number
  }));

  // Crear mapa de test2 para búsqueda rápida
  const map2 = new Map(normalized2.map(q => [q.normalized, q]));

  // Encontrar coincidencias
  let identical = 0;
  const mapping = [];
  const found2 = new Set();

  for (const q1 of normalized1) {
    const match = map2.get(q1.normalized);
    if (match) {
      identical++;
      found2.add(match.normalized);
      mapping.push({
        test1_q: q1.number,
        test2_q: match.number,
        text: q1.original.question_text.substring(0, 80) + '...'
      });
    }
  }

  const percentage = ((identical / Math.max(test1.length, test2.length)) * 100).toFixed(2);

  return {
    label1,
    label2,
    count1: test1.length,
    count2: test2.length,
    identical,
    percentage: parseFloat(percentage),
    unique1: test1.length - identical,
    unique2: test2.length - identical,
    mapping: mapping.sort((a, b) => a.test1_q - b.test1_q)
  };
}

// ═══════════════════════════════════════════════════════════════════════
// AUDITORÍA PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════

async function auditExams() {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║   AUDITORÍA DE DUPLICADOS - EXÁMENES DE MADRID            ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  // 1. Inspeccionar esquema
  await inspectSchema();

  // 2. Obtener lista de exámenes únicos
  console.log('📥 Obteniendo lista de exámenes...\n');
  const exams = await getUniqueExams();

  if (!exams.length) {
    console.error('❌ No se encontraron exámenes en la base de datos');
    return;
  }

  console.log(`✅ Encontrados ${exams.length} exámenes únicos\n`);

  // 3. Resultados generales
  const results = [];

  // 4. Auditar cada examen
  for (const exam of exams) {
    console.log('─'.repeat(60));
    console.log(`📝 Analizando: ${exam.title} (${exam.license_type})`);
    console.log('─'.repeat(60));

    // Obtener los 4 tests
    const [test01, test02, test03, test04] = await Promise.all([
      getExamQuestions(exam.title, '01'),
      getExamQuestions(exam.title, '02'),
      getExamQuestions(exam.title, '03'),
      getExamQuestions(exam.title, '04')
    ]);

    console.log(`  Test 01: ${test01.length} preguntas`);
    console.log(`  Test 02: ${test02.length} preguntas`);
    console.log(`  Test 03: ${test03.length} preguntas`);
    console.log(`  Test 04: ${test04.length} preguntas\n`);

    // Comparaciones clave
    const comp01vs03 = compareTests(test01, test03, 'Test 01', 'Test 03');
    const comp02vs04 = compareTests(test02, test04, 'Test 02', 'Test 04');
    const comp01vs02 = compareTests(test01, test02, 'Test 01', 'Test 02');
    const comp03vs04 = compareTests(test03, test04, 'Test 03', 'Test 04');

    console.log('  Comparaciones:');
    console.log(`    01 vs 03: ${comp01vs03.identical}/${comp01vs03.count1} coincidencias (${comp01vs03.percentage}%)`);
    console.log(`    02 vs 04: ${comp02vs04.identical}/${comp02vs04.count1} coincidencias (${comp02vs04.percentage}%)`);
    console.log(`    01 vs 02: ${comp01vs02.identical}/${comp01vs02.count1} coincidencias (${comp01vs02.percentage}%)`);
    console.log(`    03 vs 04: ${comp03vs04.identical}/${comp03vs04.count1} coincidencias (${comp03vs04.percentage}%)\n`);

    results.push({
      exam,
      test01,
      test02,
      test03,
      test04,
      comp01vs03,
      comp02vs04,
      comp01vs02,
      comp03vs04
    });
  }

  return results;
}

// ═══════════════════════════════════════════════════════════════════════
// GENERACIÓN DE REPORTES
// ═══════════════════════════════════════════════════════════════════════

/**
 * Formatea porcentaje para tabla resumen
 */
function formatPercentage(percentage) {
  if (percentage >= 99.5) return '100% iguales ✓';
  if (percentage >= 95) return `${percentage}% iguales ~`;
  if (percentage >= 50) return `${percentage}% parcial`;
  return 'distintos ✗';
}

/**
 * Genera tabla resumen
 */
function generateSummaryTable(results) {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                    TABLA RESUMEN                           ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  console.log('| Convocatoria                    | Licencia | 01 vs 03        | 02 vs 04        | 01 vs 02        |');
  console.log('|----------------------------------|----------|-----------------|-----------------|-----------------|');

  for (const r of results) {
    const title = r.exam.title.padEnd(32).substring(0, 32);
    const license = r.exam.license_type.padEnd(8).substring(0, 8);
    const vs0103 = formatPercentage(r.comp01vs03.percentage).padEnd(15);
    const vs0204 = formatPercentage(r.comp02vs04.percentage).padEnd(15);
    const vs0102 = formatPercentage(r.comp01vs02.percentage).padEnd(15);

    console.log(`| ${title} | ${license} | ${vs0103} | ${vs0204} | ${vs0102} |`);
  }

  console.log('');
}

/**
 * Genera correspondencias detalladas para duplicados exactos
 */
function generateMappings(results) {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║              CORRESPONDENCIAS DE REORDENACIÓN              ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  for (const r of results) {
    // Solo mostrar si hay duplicación > 95%
    if (r.comp01vs03.percentage >= 95) {
      console.log(`\n📋 ${r.exam.title} (${r.exam.license_type}) - Test 01 vs Test 03`);
      console.log('─'.repeat(60));
      console.log('| Test 01 | Test 03 | Fragmento del enunciado');
      console.log('|---------|---------|----------------------------------');

      const sample = r.comp01vs03.mapping.slice(0, 10);
      for (const m of sample) {
        console.log(`| P${m.test1_q.toString().padStart(2)} | P${m.test2_q.toString().padStart(2)} | ${m.text.substring(0, 35)}...`);
      }

      if (r.comp01vs03.mapping.length > 10) {
        console.log(`... y ${r.comp01vs03.mapping.length - 10} coincidencias más`);
      }
    }

    if (r.comp02vs04.percentage >= 95) {
      console.log(`\n📋 ${r.exam.title} (${r.exam.license_type}) - Test 02 vs Test 04`);
      console.log('─'.repeat(60));
      console.log('| Test 02 | Test 04 | Fragmento del enunciado');
      console.log('|---------|---------|----------------------------------');

      const sample = r.comp02vs04.mapping.slice(0, 10);
      for (const m of sample) {
        console.log(`| P${m.test1_q.toString().padStart(2)} | P${m.test2_q.toString().padStart(2)} | ${m.text.substring(0, 35)}...`);
      }

      if (r.comp02vs04.mapping.length > 10) {
        console.log(`... y ${r.comp02vs04.mapping.length - 10} coincidencias más`);
      }
    }
  }

  console.log('');
}

/**
 * Genera estadísticas globales
 */
function generateStatistics(results) {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                  ESTADÍSTICAS GLOBALES                     ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  let total01 = 0, total02 = 0, total03 = 0, total04 = 0;
  let perfectDuplicates0103 = 0;
  let perfectDuplicates0204 = 0;

  for (const r of results) {
    total01 += r.test01.length;
    total02 += r.test02.length;
    total03 += r.test03.length;
    total04 += r.test04.length;

    if (r.comp01vs03.percentage >= 99.5) perfectDuplicates0103++;
    if (r.comp02vs04.percentage >= 99.5) perfectDuplicates0204++;
  }

  console.log(`Total de preguntas en Tests 01: ${total01}`);
  console.log(`Total de preguntas en Tests 02: ${total02}`);
  console.log(`Total de preguntas en Tests 03: ${total03}`);
  console.log(`Total de preguntas en Tests 04: ${total04}`);
  console.log('');
  console.log(`Exámenes con Test 01 ≈ Test 03 (≥99.5%): ${perfectDuplicates0103}/${results.length}`);
  console.log(`Exámenes con Test 02 ≈ Test 04 (≥99.5%): ${perfectDuplicates0204}/${results.length}`);
  console.log('');
}

/**
 * Genera recomendación final
 */
function generateRecommendation(results) {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                  RECOMENDACIÓN FINAL                       ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  let canDelete03 = true;
  let canDelete04 = true;
  const problematic = [];

  for (const r of results) {
    const hasTest03 = r.test03.length > 0;
    const hasTest04 = r.test04.length > 0;

    if (hasTest03 && r.comp01vs03.percentage < 99.5) {
      canDelete03 = false;
      problematic.push(`${r.exam.title} (${r.exam.license_type}): Test 01 vs 03 solo ${r.comp01vs03.percentage}% iguales`);
    }

    if (hasTest04 && r.comp02vs04.percentage < 99.5) {
      canDelete04 = false;
      problematic.push(`${r.exam.title} (${r.exam.license_type}): Test 02 vs 04 solo ${r.comp02vs04.percentage}% iguales`);
    }
  }

  if (canDelete03 && canDelete04) {
    console.log('✅ SEGURO ELIMINAR Tests 03 y 04');
    console.log('');
    console.log('Todos los Tests 03 son reordenaciones exactas de Tests 01');
    console.log('Todos los Tests 04 son reordenaciones exactas de Tests 02');
    console.log('');
    console.log('SQL recomendado:');
    console.log('');
    console.log('  DELETE FROM questions WHERE test_code = \'03\';');
    console.log('  DELETE FROM questions WHERE test_code = \'04\';');
    console.log('');
  } else {
    console.log('⚠️  PRECAUCIÓN - No es seguro eliminar todo');
    console.log('');
    console.log('Se encontraron diferencias significativas:');
    console.log('');
    for (const p of problematic) {
      console.log(`  - ${p}`);
    }
    console.log('');
    console.log('Recomendación:');
    console.log('  1. Revisar manualmente los casos problemáticos');
    console.log('  2. Eliminar solo los duplicados confirmados');
    console.log('  3. Preservar los tests con variaciones');
    console.log('');
  }
}

/**
 * Genera consulta SQL para obtener ejemplos
 */
function generateSQLExamples(results) {
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║                  CONSULTAS SQL UTILIZADAS                  ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');

  console.log('-- Obtener preguntas de un test específico');
  console.log('SELECT q.*, e.title, e.region, e.year');
  console.log('FROM questions q');
  console.log('INNER JOIN exams e ON q.exam_id = e.id');
  console.log('WHERE e.title = \'2024-Murcia-Febrero\'');
  console.log('  AND q.test_code = \'01\'');
  console.log('ORDER BY q.question_number;');
  console.log('');

  console.log('-- Contar preguntas por test');
  console.log('SELECT e.title, e.license_type, q.test_code, COUNT(*) as total');
  console.log('FROM questions q');
  console.log('INNER JOIN exams e ON q.exam_id = e.id');
  console.log('GROUP BY e.title, e.license_type, q.test_code');
  console.log('ORDER BY e.title, q.test_code;');
  console.log('');

  console.log('-- Eliminar Tests 03 (solo si auditoria lo permite)');
  console.log('DELETE FROM questions WHERE test_code = \'03\';');
  console.log('');

  console.log('-- Eliminar Tests 04 (solo si auditoria lo permite)');
  console.log('DELETE FROM questions WHERE test_code = \'04\';');
  console.log('');

  // Mostrar 3 ejemplos concretos de coincidencias
  console.log('-- Ejemplos concretos de preguntas coincidentes:');
  console.log('');

  let examplesShown = 0;
  for (const r of results) {
    if (examplesShown >= 3) break;

    if (r.comp01vs03.mapping.length > 0) {
      const m = r.comp01vs03.mapping[0];
      console.log(`-- ${r.exam.title} (${r.exam.license_type})`);
      console.log(`-- Test 01 Pregunta ${m.test1_q} = Test 03 Pregunta ${m.test2_q}`);
      console.log('SELECT question_text, test_code, question_number');
      console.log('FROM questions q');
      console.log('INNER JOIN exams e ON q.exam_id = e.id');
      console.log(`WHERE e.title = '${r.exam.title}'`);
      console.log(`  AND q.test_code IN ('01', '03')`);
      console.log(`  AND (q.question_number = ${m.test1_q} OR q.question_number = ${m.test2_q});`);
      console.log('');
      examplesShown++;
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
// EJECUCIÓN PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  try {
    const results = await auditExams();

    if (!results || results.length === 0) {
      console.error('❌ No se pudieron obtener resultados');
      process.exit(1);
    }

    // Generar reportes
    generateSummaryTable(results);
    generateStatistics(results);
    generateMappings(results);
    generateSQLExamples(results);
    generateRecommendation(results);

    console.log('\n✅ Auditoría completada exitosamente\n');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error durante la auditoría:', error);
    process.exit(1);
  }
}

main();
