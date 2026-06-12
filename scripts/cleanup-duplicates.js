/**
 * cleanup-duplicates.js
 *
 * Limpia duplicados de la base de datos de exámenes PER Madrid:
 * 1. Hace backup de los datos que se van a eliminar
 * 2. Elimina los 14 Modelos C confirmados como duplicados
 * 3. Opcionalmente elimina Modelos B duplicados de 2022-2026
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Cargar .env desde el directorio raíz
dotenv.config({ path: join(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Error: Variables de entorno no encontradas');
  console.error('   VITE_SUPABASE_URL:', SUPABASE_URL ? '✓' : '✗');
  console.error('   SUPABASE_KEY:', SUPABASE_KEY ? '✓' : '✗');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Lista de Modelos C confirmados como duplicados (87.5% de coincidencia)
const MODELOS_C_DUPLICADOS = [
  'PER Madrid Julio 2021 - Modelo C',
  'PER Madrid Octubre 2021 - Modelo C',
  'PER Madrid Diciembre 2019 - Modelo C',
  'PER Madrid Junio 2019 - Modelo C',
  'PER Madrid Abril 2018 - Modelo C',
  'PER Madrid Diciembre 2018 - Modelo C',
  'PER Madrid Octubre 2018 - Modelo C',
  'PER Madrid Diciembre 2017 - Modelo C',
  'PER Madrid Junio 2017 - Modelo C',
  'PER Madrid Marzo 2017 - Modelo C',
  'PER Madrid Octubre 2017 - Modelo C',
  'PER Madrid Abril 2016 - Modelo C',
  'PER Madrid Junio 2016 - Modelo C',
  'PER Madrid Noviembre 2016 - Modelo C'
];

// Lista de Modelos B duplicados de A (2022-2026)
const MODELOS_B_DUPLICADOS = [
  'PER Madrid Abril 2026 - Modelo B',
  'PER Madrid Junio 2025 - Modelo B',
  'PER Madrid Noviembre 2025 - Modelo B',
  'PER Madrid Abril 2025 - Modelo B',
  'PER Madrid Junio 2024 - Modelo B',
  'PER Madrid Noviembre 2024 - Modelo B',
  'PER Madrid Abril 2024 - Modelo B',
  'PER Madrid Junio 2023 - Modelo B',
  'PER Madrid Noviembre 2023 - Modelo B',
  'PER Madrid Abril 2023 - Modelo B',
  'PER Madrid Diciembre 2022 - Modelo B',
  'PER Madrid Junio 2022 - Modelo B',
  'PER Madrid Abril 2022 - Modelo B'
];

// ═══════════════════════════════════════════════════════════════════════
// BACKUP
// ═══════════════════════════════════════════════════════════════════════

async function backupData(examTitles) {
  console.log('\n📦 Creando backup de datos a eliminar...\n');

  // Obtener IDs de exámenes
  const { data: exams, error: examsError } = await supabase
    .from('exams')
    .select('id, title')
    .in('title', examTitles);

  if (examsError) {
    console.error('❌ Error obteniendo exámenes:', examsError);
    return null;
  }

  console.log(`✅ Encontrados ${exams.length} exámenes a respaldar`);

  const examIds = exams.map(e => e.id);

  // Obtener todas las preguntas
  const { data: questions, error: questionsError } = await supabase
    .from('questions')
    .select('*')
    .in('exam_id', examIds);

  if (questionsError) {
    console.error('❌ Error obteniendo preguntas:', questionsError);
    return null;
  }

  console.log(`✅ Encontradas ${questions.length} preguntas a respaldar`);

  const backup = {
    timestamp: new Date().toISOString(),
    exams,
    questions,
    total_exams: exams.length,
    total_questions: questions.length
  };

  // Guardar backup
  const backupPath = `../backups/backup-${Date.now()}.json`;
  fs.mkdirSync('../backups', { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2));

  console.log(`✅ Backup guardado en: ${backupPath}\n`);

  return { exams, questions };
}

// ═══════════════════════════════════════════════════════════════════════
// ELIMINACIÓN
// ═══════════════════════════════════════════════════════════════════════

async function deleteExams(examTitles, dryRun = true) {
  console.log(`\n🗑️  ${dryRun ? 'SIMULACIÓN' : 'ELIMINANDO'} exámenes duplicados...\n`);

  // Obtener IDs
  const { data: exams, error: examsError } = await supabase
    .from('exams')
    .select('id, title')
    .in('title', examTitles);

  if (examsError) {
    console.error('❌ Error obteniendo exámenes:', examsError);
    return false;
  }

  console.log(`Exámenes encontrados: ${exams.length}\n`);

  if (exams.length === 0) {
    console.log('⚠️  No se encontraron exámenes para eliminar');
    return true;
  }

  const examIds = exams.map(e => e.id);

  // Contar preguntas
  const { count: questionCount } = await supabase
    .from('questions')
    .select('*', { count: 'exact', head: true })
    .in('exam_id', examIds);

  console.log('═══ Resumen de eliminación ═══');
  console.log(`  Exámenes a eliminar: ${exams.length}`);
  console.log(`  Preguntas a eliminar: ${questionCount}`);
  console.log('');

  exams.forEach(e => console.log(`  - ${e.title}`));
  console.log('');

  if (dryRun) {
    console.log('✅ Simulación completada (no se eliminó nada)\n');
    return true;
  }

  // ELIMINACIÓN REAL
  console.log('⚠️  ELIMINANDO DATOS REALES...\n');

  // 1. Eliminar preguntas
  const { error: deleteQuestionsError } = await supabase
    .from('questions')
    .delete()
    .in('exam_id', examIds);

  if (deleteQuestionsError) {
    console.error('❌ Error eliminando preguntas:', deleteQuestionsError);
    return false;
  }

  console.log(`✅ Eliminadas ${questionCount} preguntas`);

  // 2. Eliminar exámenes
  const { error: deleteExamsError } = await supabase
    .from('exams')
    .delete()
    .in('id', examIds);

  if (deleteExamsError) {
    console.error('❌ Error eliminando exámenes:', deleteExamsError);
    return false;
  }

  console.log(`✅ Eliminados ${exams.length} exámenes\n`);

  return true;
}

// ═══════════════════════════════════════════════════════════════════════
// CORRECCIÓN DE CASOS PROBLEMÁTICOS
// ═══════════════════════════════════════════════════════════════════════

async function fixProblematicCases(dryRun = true) {
  console.log(`\n🔧 ${dryRun ? 'SIMULACIÓN' : 'CORRIGIENDO'} casos problemáticos...\n`);

  const problematicCases = [
    {
      oldTitle: 'PER Madrid Abril 2021 - Modelo C',
      newTitle: 'PER Madrid Abril 2021 - Modelo A',
      reason: 'Falta Modelo A, renombrar C → A'
    },
    {
      oldTitle: 'PER Madrid Junio 2018 - Modelo C',
      newTitle: 'PER Madrid Junio 2018 - Modelo A',
      reason: 'Falta Modelo A, renombrar C → A'
    }
  ];

  for (const { oldTitle, newTitle, reason } of problematicCases) {
    console.log(`📝 ${oldTitle}`);
    console.log(`   → ${newTitle}`);
    console.log(`   Razón: ${reason}`);

    const { data: exam } = await supabase
      .from('exams')
      .select('id')
      .eq('title', oldTitle)
      .single();

    if (!exam) {
      console.log('   ⚠️  No encontrado\n');
      continue;
    }

    if (!dryRun) {
      const { error } = await supabase
        .from('exams')
        .update({ title: newTitle })
        .eq('id', exam.id);

      if (error) {
        console.log(`   ❌ Error: ${error.message}\n`);
      } else {
        console.log('   ✅ Renombrado\n');
      }
    } else {
      console.log('   ✅ Simulación OK\n');
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════
// MENÚ PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════

async function main() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║        LIMPIEZA DE DUPLICADOS - EXÁMENES PER MADRID          ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  const args = process.argv.slice(2);
  const dryRun = !args.includes('--execute');
  const includeModeloB = args.includes('--include-modelo-b');

  if (dryRun) {
    console.log('🔍 MODO SIMULACIÓN (no se modificará la BD)');
    console.log('   Para ejecutar de verdad, usar: node cleanup-duplicates.js --execute\n');
  } else {
    console.log('⚠️  MODO EJECUCIÓN REAL (se modificará la BD)\n');
  }

  // 1. Backup de Modelos C
  console.log('═══ PASO 1: Backup de Modelos C ═══');
  const backupC = await backupData(MODELOS_C_DUPLICADOS);
  if (!backupC) {
    console.error('❌ Fallo en backup, abortando');
    process.exit(1);
  }

  // 2. Eliminar Modelos C
  console.log('\n═══ PASO 2: Eliminar Modelos C duplicados ═══');
  const successC = await deleteExams(MODELOS_C_DUPLICADOS, dryRun);
  if (!successC) {
    console.error('❌ Fallo en eliminación de Modelos C');
    process.exit(1);
  }

  // 3. Corregir casos problemáticos
  console.log('═══ PASO 3: Corregir casos problemáticos ═══');
  await fixProblematicCases(dryRun);

  // 4. Opcional: Modelos B (2022-2026)
  if (includeModeloB) {
    console.log('\n═══ PASO 4: Backup de Modelos B (2022-2026) ═══');
    const backupB = await backupData(MODELOS_B_DUPLICADOS);
    if (!backupB) {
      console.error('❌ Fallo en backup de Modelos B, abortando');
      process.exit(1);
    }

    console.log('═══ PASO 5: Eliminar Modelos B duplicados ═══');
    const successB = await deleteExams(MODELOS_B_DUPLICADOS, dryRun);
    if (!successB) {
      console.error('❌ Fallo en eliminación de Modelos B');
      process.exit(1);
    }
  } else {
    console.log('\n📝 NOTA: Para eliminar también Modelos B (2022-2026), usar:');
    console.log('   node cleanup-duplicates.js --execute --include-modelo-b\n');
  }

  // Resumen final
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                      RESUMEN FINAL                            ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  if (dryRun) {
    console.log('✅ Simulación completada exitosamente');
    console.log('');
    console.log('Acciones que se realizarían con --execute:');
    console.log('  - Eliminar 14 Modelos C duplicados (~630 preguntas)');
    console.log('  - Renombrar 2 Modelos C problemáticos → Modelo A');
    if (includeModeloB) {
      console.log('  - Eliminar 13 Modelos B duplicados (~585 preguntas)');
    }
  } else {
    console.log('✅ Limpieza completada exitosamente');
    console.log('');
    console.log('Acciones realizadas:');
    console.log('  ✅ Eliminados 14 Modelos C duplicados (~630 preguntas)');
    console.log('  ✅ Renombrados 2 Modelos C problemáticos → Modelo A');
    if (includeModeloB) {
      console.log('  ✅ Eliminados 13 Modelos B duplicados (~585 preguntas)');
    }
    console.log('');
    console.log('Backups guardados en: ../backups/');
  }

  console.log('');
}

main().catch(console.error);
