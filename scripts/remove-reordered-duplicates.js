/**
 * remove-reordered-duplicates.js
 * Elimina Modelos C y D que son reordenaciones de A y B
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

dotenv.config({ path: join(__dirname, '..', '.env') });

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function remove() {
  console.log('\n🗑️  Eliminando Modelos C y D (reordenaciones de A y B)...\n');

  const { data: toDelete } = await supabase
    .from('exams')
    .select('id, title')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .or('title.like.% - Modelo C,title.like.% - Modelo D');

  if (!toDelete || toDelete.length === 0) {
    console.log('✅ No hay Modelos C o D para eliminar');
    return;
  }

  console.log(`Encontrados ${toDelete.length} exámenes a eliminar:`);
  toDelete.forEach(e => console.log(`  - ${e.title}`));

  const ids = toDelete.map(e => e.id);

  // Eliminar preguntas
  const { error: qErr } = await supabase.from('questions').delete().in('exam_id', ids);
  if (qErr) { console.error('❌', qErr.message); return; }

  // Eliminar exámenes
  const { error: eErr } = await supabase.from('exams').delete().in('id', ids);
  if (eErr) { console.error('❌', eErr.message); return; }

  console.log(`\n✅ Eliminados ${toDelete.length} exámenes y sus preguntas\n`);
}

remove().catch(console.error);
