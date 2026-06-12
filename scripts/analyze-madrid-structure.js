/**
 * analyze-madrid-structure.js
 * Analiza cómo están estructurados los exámenes de Madrid
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function analyze() {
  console.log('\n📋 Analizando estructura de exámenes de Madrid...\n');

  // Obtener todos los exámenes de Madrid
  const { data: exams } = await supabase
    .from('exams')
    .select('id, title, license_type, solutions_url')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER') // Empezamos con PER
    .order('title');

  if (!exams) {
    console.log('❌ No se encontraron exámenes');
    return;
  }

  console.log(`✅ Total de exámenes PER en Madrid: ${exams.length}\n`);

  // Analizar solutions_url para ver si contiene test_01, test_02, etc.
  const withTests = exams.filter(e => {
    if (!e.solutions_url) return false;
    const urls = typeof e.solutions_url === 'string'
      ? JSON.parse(e.solutions_url)
      : e.solutions_url;
    return Array.isArray(urls) && urls.some(url =>
      url.includes('test_01') || url.includes('test_02') ||
      url.includes('test_03') || url.includes('test_04')
    );
  });

  console.log(`Exámenes con URLs de test_XX: ${withTests.length}\n`);

  // Mostrar ejemplos
  if (withTests.length > 0) {
    console.log('═══ Ejemplos de exámenes con múltiples tests ═══\n');
    for (const exam of withTests.slice(0, 3)) {
      console.log(`📝 ${exam.title}`);
      const urls = typeof exam.solutions_url === 'string'
        ? JSON.parse(exam.solutions_url)
        : exam.solutions_url;

      urls.forEach(url => {
        const match = url.match(/test_(\d+)/);
        if (match) {
          console.log(`   - Test ${match[1]}: ${url.substring(url.lastIndexOf('/') + 1)}`);
        }
      });
      console.log('');
    }
  }

  // Ahora vamos a ver la relación exam -> questions
  console.log('\n═══ Relación exams -> questions ═══\n');

  // ¿Cada exam_id tiene UN conjunto de preguntas o varios?
  for (const exam of exams.slice(0, 5)) {
    const { count } = await supabase
      .from('questions')
      .select('*', { count: 'exact', head: true })
      .eq('exam_id', exam.id);

    console.log(`${exam.title}: ${count} preguntas`);
  }

  // Verificar si existe alguna forma de diferenciar los tests en la tabla questions
  console.log('\n═══ Buscando diferenciadores en questions ═══\n');

  const sampleExam = exams[0];
  const { data: sampleQuestions } = await supabase
    .from('questions')
    .select('*')
    .eq('exam_id', sampleExam.id)
    .limit(50);

  if (sampleQuestions && sampleQuestions.length > 0) {
    const firstQ = sampleQuestions[0];
    console.log('Columnas disponibles:', Object.keys(firstQ).join(', '));

    // Ver si hay patrones en question_order
    const orders = sampleQuestions.map(q => q.question_order).sort((a, b) => a - b);
    console.log('\nPrimeros question_order:', orders.slice(0, 20));
    console.log(`Total preguntas para este exam: ${sampleQuestions.length}`);
  }

  // HIPÓTESIS: ¿Existen 4 exam_id diferentes para el mismo título pero con sufijos?
  console.log('\n═══ Buscando patrones en títulos ═══\n');

  const titles = exams.map(e => e.title);
  const baseTitles = new Map();

  for (const title of titles) {
    // Intentar extraer base sin " - Modelo X"
    const base = title.replace(/ - (Modelo|Test) [A-Z0-9]+$/i, '');
    if (!baseTitles.has(base)) {
      baseTitles.set(base, []);
    }
    baseTitles.get(base).push(title);
  }

  console.log('Títulos base con variantes:\n');
  for (const [base, variants] of baseTitles) {
    if (variants.length > 1) {
      console.log(`${base}:`);
      variants.forEach(v => console.log(`  - ${v}`));
      console.log('');
    }
  }
}

analyze().catch(console.error);
