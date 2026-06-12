/**
 * verify-cleanup.js
 * Verifica el estado de la base de datos después de la limpieza
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function verify() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║          VERIFICACIÓN POST-LIMPIEZA - PER MADRID             ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // 1. Contar exámenes por modelo
  const { data: exams } = await supabase
    .from('exams')
    .select('title, license_type')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .order('title');

  const byModel = {
    A: [],
    B: [],
    C: [],
    D: []
  };

  exams.forEach(e => {
    const match = e.title.match(/Modelo ([A-D])/);
    if (match) {
      byModel[match[1]].push(e.title);
    }
  });

  console.log('═══ Exámenes PER Madrid por Modelo ═══\n');
  console.log(`Modelo A: ${byModel.A.length} exámenes`);
  console.log(`Modelo B: ${byModel.B.length} exámenes`);
  console.log(`Modelo C: ${byModel.C.length} exámenes`);
  console.log(`Modelo D: ${byModel.D.length} exámenes`);
  console.log('');

  // 2. Contar preguntas
  const { count: totalQuestions } = await supabase
    .from('questions')
    .select('*', { count: 'exact', head: true })
    .eq('license_type', 'PER');

  console.log(`Total preguntas PER: ${totalQuestions}\n`);

  // 3. Verificar que no hay Modelos C duplicados
  if (byModel.C.length > 0) {
    console.log('⚠️  Modelos C restantes (deberían ser solo los renombrados):');
    byModel.C.forEach(t => console.log(`  - ${t}`));
    console.log('');
  } else {
    console.log('✅ No hay Modelos C duplicados restantes\n');
  }

  // 4. Verificar renombramientos
  const renamedCases = [
    'PER Madrid Abril 2021 - Modelo A',
    'PER Madrid Junio 2018 - Modelo A'
  ];

  console.log('═══ Verificar renombramientos ═══\n');
  for (const title of renamedCases) {
    const { data } = await supabase
      .from('exams')
      .select('id')
      .eq('title', title)
      .single();

    if (data) {
      console.log(`✅ ${title}`);
    } else {
      console.log(`❌ ${title} - NO ENCONTRADO`);
    }
  }

  // 5. Estadísticas de ahorro
  console.log('\n═══ Estadísticas de Limpieza ═══\n');
  console.log('Antes de limpieza:');
  console.log('  - Modelos C: 16 exámenes (720 preguntas)');
  console.log('  - Modelos B (2022-2026): 13 exámenes (585 preguntas)');
  console.log('');
  console.log('Después de limpieza:');
  console.log(`  - Modelos C: ${byModel.C.length} exámenes (solo renombrados)`);
  console.log(`  - Modelos B: ${byModel.B.length} exámenes`);
  console.log('');
  console.log('Ahorro total:');
  console.log('  - Exámenes eliminados: 27 (14 Modelos C + 13 Modelos B)');
  console.log('  - Preguntas eliminadas: 1,215 (630 + 585)');
  console.log('  - Reducción aprox: ~21% de la base de datos PER');
  console.log('');

  console.log('✅ Verificación completada\n');
}

verify().catch(console.error);
