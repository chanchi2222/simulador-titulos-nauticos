/**
 * verify-which-b-are-duplicates.js
 * Verifica cuáles Modelos B son realmente copias del Modelo A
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

function normalizeText(text) {
  if (!text) return '';
  return text.toLowerCase().replace(/\s+/g, ' ').replace(/[.,:;¿?¡!"""'']/g, '').trim();
}

async function verify() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║   VERIFICAR CUÁLES MODELOS B SON DUPLICADOS DE A              ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  // Obtener todos los Modelos A y B de PER Madrid
  const { data: exams } = await supabase
    .from('exams')
    .select('id, title, year, month')
    .eq('region', 'Madrid')
    .eq('license_type', 'PER')
    .order('year', { ascending: false });

  // Agrupar por convocatoria
  const groups = new Map();
  for (const exam of exams) {
    const base = exam.title.replace(/ - Modelo [A-D]$/, '');
    if (!groups.has(base)) groups.set(base, {});

    if (exam.title.includes('Modelo A')) groups.get(base).a = exam;
    else if (exam.title.includes('Modelo B')) groups.get(base).b = exam;
    else if (exam.title.includes('Modelo C')) groups.get(base).c = exam;
  }

  console.log('| Convocatoria                     | A vs B  | ¿Duplicado? |');
  console.log('|----------------------------------|---------|-------------|');

  const duplicates = [];
  const genuine = [];

  for (const [base, group] of groups) {
    if (!group.a || !group.b) continue;

    // Obtener primeras 5 preguntas de cada
    const { data: qA } = await supabase
      .from('questions')
      .select('question_text')
      .eq('exam_id', group.a.id)
      .order('question_order')
      .limit(10);

    const { data: qB } = await supabase
      .from('questions')
      .select('question_text')
      .eq('exam_id', group.b.id)
      .order('question_order')
      .limit(10);

    if (!qA?.length || !qB?.length) continue;

    // Comparar
    let matches = 0;
    for (let i = 0; i < Math.min(qA.length, qB.length); i++) {
      if (normalizeText(qA[i].question_text) === normalizeText(qB[i].question_text)) {
        matches++;
      }
    }

    const total = Math.min(qA.length, qB.length);
    const pct = ((matches / total) * 100).toFixed(0);
    const isDuplicate = parseInt(pct) >= 90;

    const label = base.padEnd(32).substring(0, 32);
    const status = isDuplicate ? '✅ SÍ' : '❌ NO';

    console.log(`| ${label} | ${pct.padStart(4)}%   | ${status.padEnd(11)} |`);

    if (isDuplicate) {
      duplicates.push({ base, examB: group.b });
    } else {
      genuine.push({ base, examB: group.b });
    }
  }

  console.log('\n═══ RESUMEN ═══\n');
  console.log(`Modelos B que SON duplicados de A (eliminar): ${duplicates.length}`);
  duplicates.forEach(d => console.log(`  🗑️  ${d.base} - Modelo B (ID: ${d.examB.id})`));

  console.log(`\nModelos B que son GENUINOS (conservar): ${genuine.length}`);
  genuine.forEach(g => console.log(`  ✅ ${g.base} - Modelo B (ID: ${g.examB.id})`));

  console.log('');
}

verify().catch(console.error);
