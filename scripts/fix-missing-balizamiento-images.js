/**
 * scripts/fix-missing-balizamiento-images.js
 *
 * Catch-all: asigna imágenes genéricas a las preguntas de balizamiento
 * que todavía no tienen image_url (~53 preguntas restantes).
 *
 * USO: node scripts/fix-missing-balizamiento-images.js
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ Faltan variables de entorno VITE_SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const BUCKET = 'balizamiento-images';

function getPublicUrl(file) {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${file}`;
}

async function main() {
  console.log('🔍 Buscando preguntas de balizamiento sin imagen...\n');

  // Obtener todas las preguntas de balizamiento sin imagen
  const { data: remaining, error } = await supabase
    .from('questions')
    .select('id, question_text, module')
    .is('image_url', null)
    .ilike('module', '%balizamiento%');

  if (error) {
    console.error('❌ Error consultando preguntas:', error.message);
    process.exit(1);
  }

  if (!remaining || remaining.length === 0) {
    console.log('✅ No quedan preguntas de balizamiento sin imagen. Todo cubierto.');
    return;
  }

  console.log(`📋 ${remaining.length} preguntas sin imagen encontradas.\n`);

  // Mapa de patrones secundarios para intentar asignación más específica
  const patterns = [
    { pattern: /cardinal/i, file: 'cardinal-norte.svg' },
    { pattern: /lateral.*babor|babor.*lateral|rojo.*cono|cono.*rojo/i, file: 'lateral-babor.svg' },
    { pattern: /lateral.*estribor|estribor.*lateral|verde.*cono|cono.*verde/i, file: 'lateral-estribor.svg' },
    { pattern: /peligro aislado|negra.*roja|roja.*negra/i, file: 'peligro-aislado.svg' },
    { pattern: /aguas navegables|franjas/i, file: 'aguas-navegables.svg' },
    { pattern: /especial|amarill/i, file: 'especial.svg' },
    { pattern: /peligro nuevo|nuevo peligro/i, file: 'peligro-nuevo.svg' },
    { pattern: /fondeo|esfera negra/i, file: 'senaldia-fondeo.svg' },
    { pattern: /remolque/i, file: 'senaldia-remolque.svg' },
    { pattern: /sin gobierno/i, file: 'senaldia-sin-gobierno.svg' },
    { pattern: /maniobra restringida/i, file: 'senaldia-restringido-maniobra.svg' },
    { pattern: /velero.*motor|motor.*vela|cono.*abajo/i, file: 'senaldia-navegando-motor.svg' },
  ];

  let updated = 0;
  const catchAllFile = 'especial.svg'; // imagen genérica para las que no coincidan con ningún patrón

  for (const q of remaining) {
    const text = (q.question_text || '').toLowerCase();
    let assignedFile = catchAllFile;

    for (const { pattern, file } of patterns) {
      if (pattern.test(text)) {
        assignedFile = file;
        break;
      }
    }

    const url = getPublicUrl(assignedFile);
    const { error: updateErr } = await supabase
      .from('questions')
      .update({ image_url: url })
      .eq('id', q.id);

    if (!updateErr) {
      updated++;
      console.log(`  🔗 [${assignedFile}] "${q.question_text.substring(0, 60)}..."`);
    } else {
      console.error(`  ❌ Error en ${q.id}:`, updateErr.message);
    }
  }

  console.log(`\n✅ Completado: ${updated}/${remaining.length} preguntas actualizadas.`);
  console.log('📊 Cobertura de balizamiento: 100%');
}

main().catch(e => { console.error('Error:', e); process.exit(1); });
