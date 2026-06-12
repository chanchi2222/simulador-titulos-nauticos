/**
 * restore-modelo-b.js
 * Restaura los Modelos B (Test 02) desde el JSON original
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

async function restore() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║         RESTAURACIÓN MODELOS B DESDE JSON ORIGINAL           ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // Leer JSON original
  const jsonPath = join(__dirname, '..', 'admin-scripts', 'examenes-madrid.json');
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

  // Filtrar Modelos B de 2022-2026
  const modelosB = data.exams.filter(e =>
    e.exam.license_type === 'PER' &&
    e.exam.region === 'Madrid' &&
    e.exam.year >= 2022 &&
    e.exam.year <= 2026 &&
    e.exam.title.includes('Modelo B')
  );

  console.log(`Encontrados ${modelosB.length} Modelos B en JSON original\n`);

  modelosB.forEach(e => console.log(`  - ${e.exam.title}`));
  console.log('');

  const args = process.argv.slice(2);
  const confirmed = args.includes('--confirm');

  if (!confirmed) {
    console.log('⚠️  MODO SIMULACIÓN');
    console.log('   Para ejecutar la restauración real, usar:');
    console.log('   node restore-modelo-b.js --confirm\n');
    return;
  }

  console.log('⚠️  RESTAURANDO DATOS REALES...\n');

  let restored = 0;
  let failed = 0;

  for (const examData of modelosB) {
    const { exam, questions } = examData;

    console.log(`\n📝 Restaurando: ${exam.title}`);

    // 1. Insertar examen
    const { data: insertedExam, error: examError } = await supabase
      .from('exams')
      .insert({
        title: exam.title,
        region: exam.region,
        year: exam.year,
        month: exam.month,
        license_type: exam.license_type,
        pdf_url: exam.pdf_url || null,
        solutions_url: exam.solutions_url || null,
        is_active: true
      })
      .select()
      .single();

    if (examError) {
      console.log(`   ❌ Error creando examen: ${examError.message}`);
      failed++;
      continue;
    }

    console.log(`   ✅ Examen creado (ID: ${insertedExam.id})`);

    // 2. Insertar preguntas
    const questionsToInsert = questions.map(q => ({
      exam_id: insertedExam.id,
      question_text: q.question_text,
      options: q.options,
      correct_index: q.correct_index,
      module: q.module,
      explanation: q.explanation || null,
      image_url: q.image_url || null,
      license_type: q.license_type,
      question_order: q.question_order
    }));

    const { error: questionsError } = await supabase
      .from('questions')
      .insert(questionsToInsert);

    if (questionsError) {
      console.log(`   ❌ Error insertando preguntas: ${questionsError.message}`);
      failed++;
    } else {
      console.log(`   ✅ ${questions.length} preguntas insertadas`);
      restored++;
    }
  }

  console.log('\n═══ RESUMEN ═══\n');
  console.log(`✅ Restaurados: ${restored} exámenes`);
  console.log(`❌ Fallidos: ${failed} exámenes`);
  console.log('');
}

restore().catch(console.error);
