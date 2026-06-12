/**
 * inspect-schema.js
 * Inspecciona la estructura real de la base de datos
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function inspect() {
  console.log('\n📋 Inspeccionando estructura de exámenes y preguntas...\n');

  // 1. Ver un examen de Madrid
  const { data: exams, error: examsError } = await supabase
    .from('exams')
    .select('*')
    .eq('region', 'Madrid')
    .limit(5);

  if (!examsError && exams?.length) {
    console.log('═══ Ejemplo de EXAMS (Madrid) ═══');
    console.log(JSON.stringify(exams[0], null, 2));
    console.log('\nTotal exámenes Madrid:', exams.length);
  }

  // 2. Ver preguntas asociadas al primer examen
  if (exams?.length) {
    const examId = exams[0].id;
    const examTitle = exams[0].title;

    const { data: questions, error: questionsError } = await supabase
      .from('questions')
      .select('*')
      .eq('exam_id', examId)
      .limit(5);

    if (!questionsError && questions?.length) {
      console.log(`\n═══ Ejemplo de QUESTIONS (${examTitle}) ═══`);
      console.log(JSON.stringify(questions[0], null, 2));
      console.log('\nTotal preguntas:', questions.length);

      // Mostrar valores únicos de question_order
      const orders = questions.map(q => q.question_order);
      console.log('\nValores de question_order:', orders);
    }

    // 3. Contar preguntas por exam_id
    const { data: allQuestions } = await supabase
      .from('questions')
      .select('question_order')
      .eq('exam_id', examId);

    if (allQuestions) {
      const uniqueOrders = new Set(allQuestions.map(q => q.question_order));
      console.log('\nÚnicos question_order para este examen:', Array.from(uniqueOrders).sort());
    }
  }

  // 4. Ver cómo se nombran los exámenes en Madrid
  console.log('\n═══ Títulos de exámenes en Madrid ═══');
  const { data: allMadrid } = await supabase
    .from('exams')
    .select('title, license_type')
    .eq('region', 'Madrid')
    .order('title')
    .limit(20);

  if (allMadrid) {
    allMadrid.forEach(e => console.log(`${e.license_type}: ${e.title}`));
  }
}

inspect().catch(console.error);
