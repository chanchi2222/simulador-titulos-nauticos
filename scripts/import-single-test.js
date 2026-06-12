/**
 * import-single-test.js
 * Importa un único test JSON a Supabase
 *
 * Uso: node import-single-test.js <path-to-json>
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
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function importTest(jsonPath) {
  console.log(`\n📥 Importando: ${jsonPath}\n`);

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const { exam, questions } = data;

  console.log(`  Examen: ${exam.title}`);
  console.log(`  Preguntas: ${questions.length}`);

  // 1. Crear examen
  const { data: insertedExam, error: examError } = await supabase
    .from('exams')
    .insert({
      title: exam.title,
      region: exam.region,
      year: exam.year,
      month: exam.month,
      license_type: exam.license_type,
      solutions_url: exam.solutions_url || null,
      is_active: true
    })
    .select()
    .single();

  if (examError) {
    console.error(`  ❌ Error creando examen: ${examError.message}`);
    return false;
  }

  console.log(`  ✅ Examen creado (ID: ${insertedExam.id})`);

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
    console.error(`  ❌ Error insertando preguntas: ${questionsError.message}`);
    return false;
  }

  console.log(`  ✅ ${questions.length} preguntas insertadas`);
  console.log(`\n✅ Importación completada: ${exam.title}\n`);
  return true;
}

// Argumentos
const args = process.argv.slice(2);
if (args.length === 0) {
  console.log('\nUso: node import-single-test.js <path-to-json>\n');
  console.log('Ejemplo: node import-single-test.js ../data/tests-faltantes/2026_Abril_test03.json\n');
  process.exit(0);
}

importTest(args[0]).catch(console.error);
