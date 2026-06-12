/**
 * audit-madrid-duplicates.js
 *
 * Audita los exámenes de Madrid para verificar si:
 * - Modelo A y Modelo C son duplicados reordenados
 * - Modelo B y Modelo D son duplicados reordenados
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

function normalizeText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[\r\n]/g, ' ')
    .replace(/[.,:;¿?¡!"""'']/g, '')
    .trim();
}

function normalizeQuestion(q) {
  const text = normalizeText(q.question_text);
  const options = q.options.map(opt => normalizeText(opt)).join('|');
  return `${text}|${options}`;
}

// ═══════════════════════════════════════════════════════════════════════
// CONSULTAS
// ═══════════════════════════════════════════════════════════════════════

async function getQuestionsByExamId(examId) {
  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .eq('exam_id', examId)
    .order('question_order', { ascending: true });

  if (error) {
    console.error(`❌ Error obteniendo preguntas para exam_id ${examId}:`, error);
    return [];
  }

  return data || [];
}

async function getExamGroups() {
  const { data, error } = await supabase
    .from('exams')
    .select('id, title, license_type, region, year, month')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .order('year', { ascending: false })
    .order('month', { ascending: true })
    .order('title', { ascending: true });

  if (error) {
    console.error('❌ Error obteniendo exámenes:', error);
    return [];
  }

  // Agrupar por convocatoria base (sin " - Modelo X")
  const groups = new Map();

  for (const exam of data) {
    const base = exam.title.replace(/ - Modelo [A-D]$/i, '');
    if (!groups.has(base)) {
      groups.set(base, []);
    }
    groups.get(base).push(exam);
  }

  return Array.from(groups.entries()).map(([base, exams]) => ({
    base,
    exams: exams.sort((a, b) => a.title.localeCompare(b.title))
  }));
}

// ═══════════════════════════════════════════════════════════════════════
// COMPARACIÓN
// ═══════════════════════════════════════════════════════════════════════

function compareModels(questions1, questions2, label1, label2) {
  if (!questions1.length || !questions2.length) {
    return {
      label1,
      label2,
      count1: questions1.length,
      count2: questions2.length,
      identical: 0,
      percentage: 0,
      unique1: questions1.length,
      unique2: questions2.length,
      mapping: []
    };
  }

  const normalized1 = questions1.map(q => ({
    original: q,
    normalized: normalizeQuestion(q),
    order: q.question_order
  }));

  const normalized2 = questions2.map(q => ({
    original: q,
    normalized: normalizeQuestion(q),
    order: q.question_order
  }));

  const map2 = new Map(normalized2.map(q => [q.normalized, q]));

  let identical = 0;
  const mapping = [];

  for (const q1 of normalized1) {
    const match = map2.get(q1.normalized);
    if (match) {
      identical++;
      mapping.push({
        model1_q: q1.order,
        model2_q: match.order,
        text: q1.original.question_text.substring(0, 60) + '...'
      });
    }
  }

  const percentage = ((identical / Math.max(questions1.length, questions2.length)) * 100).toFixed(2);

  return {
    label1,
    label2,
    count1: questions1.length,
    count2: questions2.length,
    identical,
    percentage: parseFloat(percentage),
    unique1: questions1.length - identical,
    unique2: questions2.length - identical,
    mapping: mapping.sort((a, b) => a.model1_q - b.model2_q)
  };
}

// ═══════════════════════════════════════════════════════════════════════
// AUDITORÍA PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════

async function audit() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║   AUDITORÍA DE DUPLICADOS - EXÁMENES PER MADRID               ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  const groups = await getExamGroups();

  if (!groups.length) {
    console.error('❌ No se encontraron grupos de exámenes');
    return [];
  }

  console.log(`✅ Encontrados ${groups.length} grupos de exámenes\n`);

  const results = [];

  for (const group of groups) {
    const { base, exams } = group;

    console.log('─'.repeat(65));
    console.log(`📝 ${base}`);
    console.log('─'.repeat(65));

    // Buscar Modelos A, B, C, D
    const modeloA = exams.find(e => e.title.endsWith('- Modelo A'));
    const modeloB = exams.find(e => e.title.endsWith('- Modelo B'));
    const modeloC = exams.find(e => e.title.endsWith('- Modelo C'));
    const modeloD = exams.find(e => e.title.endsWith('- Modelo D'));

    // Obtener preguntas
    const [questionsA, questionsB, questionsC, questionsD] = await Promise.all([
      modeloA ? getQuestionsByExamId(modeloA.id) : Promise.resolve([]),
      modeloB ? getQuestionsByExamId(modeloB.id) : Promise.resolve([]),
      modeloC ? getQuestionsByExamId(modeloC.id) : Promise.resolve([]),
      modeloD ? getQuestionsByExamId(modeloD.id) : Promise.resolve([])
    ]);

    console.log(`  Modelo A: ${questionsA.length} preguntas`);
    console.log(`  Modelo B: ${questionsB.length} preguntas`);
    console.log(`  Modelo C: ${questionsC.length} preguntas`);
    console.log(`  Modelo D: ${questionsD.length} preguntas\n`);

    // Comparaciones
    const compAvsC = compareModels(questionsA, questionsC, 'Modelo A', 'Modelo C');
    const compBvsD = compareModels(questionsB, questionsD, 'Modelo B', 'Modelo D');
    const compAvsB = compareModels(questionsA, questionsB, 'Modelo A', 'Modelo B');
    const compCvsD = compareModels(questionsC, questionsD, 'Modelo C', 'Modelo D');

    console.log('  Comparaciones:');
    console.log(`    A vs C: ${compAvsC.identical}/${compAvsC.count1} coincidencias (${compAvsC.percentage}%)`);
    console.log(`    B vs D: ${compBvsD.identical}/${compBvsD.count1} coincidencias (${compBvsD.percentage}%)`);
    console.log(`    A vs B: ${compAvsB.identical}/${compAvsB.count1} coincidencias (${compAvsB.percentage}%)`);
    console.log(`    C vs D: ${compCvsD.identical}/${compCvsD.count1} coincidencias (${compCvsD.percentage}%)\n`);

    results.push({
      base,
      exams,
      questionsA,
      questionsB,
      questionsC,
      questionsD,
      compAvsC,
      compBvsD,
      compAvsB,
      compCvsD
    });
  }

  return results;
}

// ═══════════════════════════════════════════════════════════════════════
// REPORTES
// ═══════════════════════════════════════════════════════════════════════

function formatPercentage(percentage) {
  if (percentage >= 99.5) return '100% iguales ✓';
  if (percentage >= 95) return `${percentage.toFixed(1)}% iguales ~`;
  if (percentage >= 50) return `${percentage.toFixed(1)}% parcial`;
  return 'distintos ✗';
}

function generateSummaryTable(results) {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                       TABLA RESUMEN                            ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  console.log('| Convocatoria                         | A vs C          | B vs D          | A vs B          |');
  console.log('|--------------------------------------|-----------------|-----------------|-----------------|');

  for (const r of results) {
    const title = r.base.padEnd(36).substring(0, 36);
    const vsAC = formatPercentage(r.compAvsC.percentage).padEnd(15);
    const vsBD = formatPercentage(r.compBvsD.percentage).padEnd(15);
    const vsAB = formatPercentage(r.compAvsB.percentage).padEnd(15);

    console.log(`| ${title} | ${vsAC} | ${vsBD} | ${vsAB} |`);
  }

  console.log('');
}

function generateMappings(results) {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║              CORRESPONDENCIAS DE REORDENACIÓN                  ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  for (const r of results) {
    if (r.compAvsC.percentage >= 95 && r.compAvsC.mapping.length > 0) {
      console.log(`\n📋 ${r.base} - Modelo A vs Modelo C`);
      console.log('─'.repeat(65));
      console.log('| Modelo A | Modelo C | Fragmento del enunciado');
      console.log('|----------|----------|----------------------------------------');

      const sample = r.compAvsC.mapping.slice(0, 10);
      for (const m of sample) {
        console.log(`| P${String(m.model1_q).padStart(2)} | P${String(m.model2_q).padStart(2)} | ${m.text.substring(0, 40)}`);
      }

      if (r.compAvsC.mapping.length > 10) {
        console.log(`... y ${r.compAvsC.mapping.length - 10} coincidencias más`);
      }
    }

    if (r.compBvsD.percentage >= 95 && r.compBvsD.mapping.length > 0) {
      console.log(`\n📋 ${r.base} - Modelo B vs Modelo D`);
      console.log('─'.repeat(65));
      console.log('| Modelo B | Modelo D | Fragmento del enunciado');
      console.log('|----------|----------|----------------------------------------');

      const sample = r.compBvsD.mapping.slice(0, 10);
      for (const m of sample) {
        console.log(`| P${String(m.model1_q).padStart(2)} | P${String(m.model2_q).padStart(2)} | ${m.text.substring(0, 40)}`);
      }

      if (r.compBvsD.mapping.length > 10) {
        console.log(`... y ${r.compBvsD.mapping.length - 10} coincidencias más`);
      }
    }
  }

  console.log('');
}

function generateStatistics(results) {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                    ESTADÍSTICAS GLOBALES                       ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  let totalA = 0, totalB = 0, totalC = 0, totalD = 0;
  let perfectAC = 0, perfectBD = 0;
  let hasC = 0, hasD = 0;

  for (const r of results) {
    totalA += r.questionsA.length;
    totalB += r.questionsB.length;
    totalC += r.questionsC.length;
    totalD += r.questionsD.length;

    if (r.questionsC.length > 0) hasC++;
    if (r.questionsD.length > 0) hasD++;

    if (r.compAvsC.percentage >= 99.5 && r.questionsC.length > 0) perfectAC++;
    if (r.compBvsD.percentage >= 99.5 && r.questionsD.length > 0) perfectBD++;
  }

  console.log(`Total de preguntas en Modelos A: ${totalA}`);
  console.log(`Total de preguntas en Modelos B: ${totalB}`);
  console.log(`Total de preguntas en Modelos C: ${totalC}`);
  console.log(`Total de preguntas en Modelos D: ${totalD}`);
  console.log('');
  console.log(`Convocatorias con Modelo C: ${hasC}`);
  console.log(`Convocatorias con Modelo D: ${hasD}`);
  console.log('');
  console.log(`Casos con Modelo A ≈ Modelo C (≥99.5%): ${perfectAC}/${hasC}`);
  console.log(`Casos con Modelo B ≈ Modelo D (≥99.5%): ${perfectBD}/${hasD}`);
  console.log('');
}

function generateRecommendation(results) {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                     RECOMENDACIÓN FINAL                        ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  let canDeleteC = true;
  let canDeleteD = true;
  const problematic = [];

  for (const r of results) {
    const hasC = r.questionsC.length > 0;
    const hasD = r.questionsD.length > 0;

    if (hasC && r.compAvsC.percentage < 99.5) {
      canDeleteC = false;
      problematic.push(`${r.base}: Modelo A vs C solo ${r.compAvsC.percentage}% iguales`);
    }

    if (hasD && r.compBvsD.percentage < 99.5) {
      canDeleteD = false;
      problematic.push(`${r.base}: Modelo B vs D solo ${r.compBvsD.percentage}% iguales`);
    }
  }

  if (canDeleteC && canDeleteD) {
    console.log('✅ SEGURO ELIMINAR Modelos C y D');
    console.log('');
    console.log('Todos los Modelos C son reordenaciones exactas de Modelos A');
    console.log('Todos los Modelos D son reordenaciones exactas de Modelos B');
    console.log('');
    console.log('SQL recomendado:');
    console.log('');
    console.log('  -- Obtener IDs de exámenes Modelo C');
    console.log('  SELECT id, title FROM exams');
    console.log('  WHERE region = \'Madrid\' AND title LIKE \'% - Modelo C\';');
    console.log('');
    console.log('  -- Eliminar preguntas de Modelo C');
    console.log('  DELETE FROM questions WHERE exam_id IN (');
    console.log('    SELECT id FROM exams');
    console.log('    WHERE region = \'Madrid\' AND title LIKE \'% - Modelo C\'');
    console.log('  );');
    console.log('');
    console.log('  -- Eliminar exámenes Modelo C');
    console.log('  DELETE FROM exams');
    console.log('  WHERE region = \'Madrid\' AND title LIKE \'% - Modelo C\';');
    console.log('');
    console.log('  -- Repetir para Modelo D');
    console.log('  DELETE FROM questions WHERE exam_id IN (');
    console.log('    SELECT id FROM exams');
    console.log('    WHERE region = \'Madrid\' AND title LIKE \'% - Modelo D\'');
    console.log('  );');
    console.log('');
    console.log('  DELETE FROM exams');
    console.log('  WHERE region = \'Madrid\' AND title LIKE \'% - Modelo D\';');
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
    console.log('Recomendación: Revisar manualmente los casos problemáticos');
    console.log('');
  }
}

function generateSQLExamples(results) {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                  CONSULTAS SQL UTILIZADAS                      ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  console.log('-- Listar todos los modelos de una convocatoria');
  console.log('SELECT id, title, license_type');
  console.log('FROM exams');
  console.log('WHERE region = \'Madrid\'');
  console.log('  AND title LIKE \'PER Madrid Abril 2024%\'');
  console.log('ORDER BY title;');
  console.log('');

  console.log('-- Contar preguntas por modelo');
  console.log('SELECT e.title, COUNT(q.id) as total_preguntas');
  console.log('FROM exams e');
  console.log('LEFT JOIN questions q ON e.id = q.exam_id');
  console.log('WHERE e.region = \'Madrid\' AND e.title LIKE \'PER Madrid Abril 2024%\'');
  console.log('GROUP BY e.title');
  console.log('ORDER BY e.title;');
  console.log('');

  // Ejemplo concreto
  if (results.length > 0 && results[0].compAvsC.mapping.length > 0) {
    const r = results[0];
    const m = r.compAvsC.mapping[0];
    console.log('-- Ejemplo de pregunta coincidente:');
    console.log(`-- ${r.base}`);
    console.log(`-- Modelo A Pregunta ${m.model1_q} = Modelo C Pregunta ${m.model2_q}`);
    console.log('');
  }
}

// ═══════════════════════════════════════════════════════════════════════
// EJECUCIÓN
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  try {
    const results = await audit();

    if (!results || results.length === 0) {
      console.error('❌ No se pudieron obtener resultados');
      process.exit(1);
    }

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
