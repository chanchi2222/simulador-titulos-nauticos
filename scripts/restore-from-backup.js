/**
 * restore-from-backup.js
 * Restaura datos desde un archivo de backup
 *
 * Uso: node restore-from-backup.js <path-to-backup.json>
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

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Error: Variables de entorno no encontradas');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function restore(backupPath) {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║                 RESTAURACIÓN DESDE BACKUP                     ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // Verificar que el archivo existe
  if (!fs.existsSync(backupPath)) {
    console.error(`❌ Error: No se encuentra el archivo ${backupPath}`);
    process.exit(1);
  }

  // Leer backup
  console.log(`📂 Leyendo backup: ${backupPath}\n`);
  const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));

  console.log('═══ Información del Backup ═══');
  console.log(`Fecha: ${backup.timestamp}`);
  console.log(`Exámenes: ${backup.total_exams}`);
  console.log(`Preguntas: ${backup.total_questions}\n`);

  console.log('Exámenes a restaurar:');
  backup.exams.forEach(e => console.log(`  - ${e.title}`));
  console.log('');

  // Confirmar
  const args = process.argv.slice(2);
  const confirmed = args.includes('--confirm');

  if (!confirmed) {
    console.log('⚠️  MODO SIMULACIÓN');
    console.log('   Para ejecutar la restauración real, usar:');
    console.log(`   node restore-from-backup.js ${backupPath} --confirm\n`);
    console.log('✅ Simulación completada\n');
    return;
  }

  console.log('⚠️  RESTAURANDO DATOS REALES...\n');

  // 1. Restaurar exámenes
  console.log('📝 Restaurando exámenes...');

  for (const exam of backup.exams) {
    const { error } = await supabase
      .from('exams')
      .insert({
        id: exam.id,
        title: exam.title,
        region: exam.region,
        year: exam.year,
        month: exam.month,
        license_type: exam.license_type,
        pdf_url: exam.pdf_url,
        solutions_url: exam.solutions_url,
        is_active: exam.is_active,
        created_at: exam.created_at
      });

    if (error) {
      console.error(`   ❌ Error restaurando ${exam.title}:`, error.message);
    } else {
      console.log(`   ✅ ${exam.title}`);
    }
  }

  // 2. Restaurar preguntas
  console.log('\n📝 Restaurando preguntas...');

  // Insertar en lotes de 100
  const batchSize = 100;
  for (let i = 0; i < backup.questions.length; i += batchSize) {
    const batch = backup.questions.slice(i, i + batchSize);

    const { error } = await supabase
      .from('questions')
      .insert(batch);

    if (error) {
      console.error(`   ❌ Error en lote ${i / batchSize + 1}:`, error.message);
    } else {
      console.log(`   ✅ Lote ${i / batchSize + 1}/${Math.ceil(backup.questions.length / batchSize)} (${batch.length} preguntas)`);
    }
  }

  console.log('\n✅ Restauración completada\n');
}

// Validar argumentos
const args = process.argv.slice(2);
if (args.length === 0 || args[0] === '--help') {
  console.log('\nUso: node restore-from-backup.js <path-to-backup.json> [--confirm]\n');
  console.log('Opciones:');
  console.log('  --confirm    Ejecutar restauración real (sin esto, solo simula)\n');
  console.log('Ejemplos:');
  console.log('  node restore-from-backup.js ../backups/backup-1234567890.json');
  console.log('  node restore-from-backup.js ../backups/backup-1234567890.json --confirm\n');
  process.exit(0);
}

const backupPath = args[0];
restore(backupPath).catch(console.error);
