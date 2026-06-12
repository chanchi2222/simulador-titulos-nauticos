/**
 * fix-modelo-b.js
 * Elimina los Modelos B incorrectos (que son copias de Modelo A)
 * para reimportarlos luego con las preguntas correctas del Test 02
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

async function fix() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║   ELIMINACIÓN DE MODELOS B INCORRECTOS (copias de A)         ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // 1. Buscar todos los Modelos B de PER Madrid
  const { data: modelosB, error } = await supabase
    .from('exams')
    .select('id, title, year, month')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .like('title', '% - Modelo B')
    .order('year', { ascending: false });

  if (error) {
    console.error('❌ Error:', error.message);
    return;
  }

  console.log(`Encontrados ${modelosB.length} Modelos B a eliminar:\n`);
  modelosB.forEach(e => console.log(`  - ${e.title} (ID: ${e.id})`));

  const args = process.argv.slice(2);
  const execute = args.includes('--execute');

  if (!execute) {
    console.log('\n⚠️  MODO SIMULACIÓN');
    console.log('   Para ejecutar: node fix-modelo-b.js --execute\n');
    return;
  }

  // 2. Backup
  console.log('\n📦 Creando backup...');
  const examIds = modelosB.map(e => e.id);

  const { data: questions } = await supabase
    .from('questions')
    .select('*')
    .in('exam_id', examIds);

  const backup = {
    timestamp: new Date().toISOString(),
    reason: 'Modelos B incorrectos - copias de Modelo A en vez de Test 02 real',
    exams: modelosB,
    questions: questions || [],
    total_exams: modelosB.length,
    total_questions: questions?.length || 0
  };

  fs.mkdirSync(join(__dirname, '..', 'backups'), { recursive: true });
  const backupPath = join(__dirname, '..', 'backups', `backup-modeloB-wrong-${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2));
  console.log(`✅ Backup guardado: ${backupPath}`);

  // 3. Eliminar preguntas
  console.log('\n🗑️  Eliminando preguntas...');
  const { error: delQErr } = await supabase
    .from('questions')
    .delete()
    .in('exam_id', examIds);

  if (delQErr) {
    console.error('❌ Error eliminando preguntas:', delQErr.message);
    return;
  }
  console.log(`✅ Eliminadas ${questions?.length || 0} preguntas`);

  // 4. Eliminar exámenes
  console.log('🗑️  Eliminando exámenes...');
  const { error: delExErr } = await supabase
    .from('exams')
    .delete()
    .in('id', examIds);

  if (delExErr) {
    console.error('❌ Error eliminando exámenes:', delExErr.message);
    return;
  }
  console.log(`✅ Eliminados ${modelosB.length} exámenes\n`);

  console.log('═══ RESUMEN ═══\n');
  console.log(`✅ Eliminados ${modelosB.length} Modelos B incorrectos`);
  console.log(`✅ Eliminadas ${questions?.length || 0} preguntas duplicadas`);
  console.log(`✅ Backup guardado para rollback`);
  console.log('\nPróximo paso: reimportar con las preguntas correctas del Test 02\n');
}

fix().catch(console.error);
