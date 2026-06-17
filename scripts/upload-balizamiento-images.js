/**
 * scripts/upload-balizamiento-images.js
 *
 * Sube los SVGs de balizamiento a Supabase Storage y actualiza
 * las preguntas de Balizamiento con los image_url correspondientes.
 *
 * USO: node scripts/upload-balizamiento-images.js
 *
 * Requiere: .env con VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY
 * (o usa la service_role key para tener permisos de escritura en storage)
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, readdirSync } from 'fs';
import { join, basename } from 'path';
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
const IMAGE_DIR = join(process.cwd(), 'public', 'images', 'balizamiento');

// Mapa: nombre del archivo SVG → palabras clave para buscar en question_text
const IMAGE_KEYWORDS = {
  'lateral-babor.svg': ['babor', 'lateral roja', 'marca lateral.*roj'],
  'lateral-estribor.svg': ['estribor', 'lateral verde', 'marca lateral.*verd'],
  'cardinal-norte.svg': ['cardinal norte', 'marca norte'],
  'cardinal-sur.svg': ['cardinal sur', 'marca sur'],
  'cardinal-este.svg': ['cardinal este', 'marca este'],
  'cardinal-oeste.svg': ['cardinal oeste', 'marca oeste'],
  'peligro-aislado.svg': ['peligro aislado', 'negra.*roja.*negra'],
  'aguas-navegables.svg': ['aguas navegables', 'franjas.*rojo.*blanco'],
  'especial.svg': ['marca especial', 'señal especial', 'amarilla.*aspa'],
  'peligro-nuevo.svg': ['peligro nuevo', 'nuevo peligro'],
  'luz-babor-roja.svg': ['luz.*roja', 'luz.*babor'],
  'luz-estribor-verde.svg': ['luz.*verde', 'luz.*estribor'],
  'luz-cardinal-norte.svg': ['luz.*cardinal.*norte', 'centelleo continuo'],
  'luz-cardinal-sur.svg': ['luz.*cardinal.*sur', 'Q(6)', 'seis.*centelleo'],
  'luz-cardinal-este.svg': ['luz.*cardinal.*este', 'Q(3)', 'tres.*centelleo'],
  'luz-cardinal-oeste.svg': ['luz.*cardinal.*oeste', 'Q(9)', 'nueve.*centelleo'],
  'senaldia-fondeo.svg': ['señal.*día.*fondeo', 'buque fondeado.*señal', 'esfera negra'],
  'senaldia-navegando-motor.svg': ['velero.*motor', 'cono.*punta.*abajo', 'navegando.*motor.*vela'],
  'senaldia-remolque.svg': ['remolque.*señal', 'rombo.*remol'],
  'senaldia-restringido-maniobra.svg': ['maniobra restringida', 'esfera.*rombo.*esfera'],
  'senaldia-sin-gobierno.svg': ['sin gobierno', 'dos esferas'],
};

async function main() {
  console.log('📦 Subiendo SVGs a Supabase Storage...\n');

  // 1. Crear bucket si no existe
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.find(b => b.name === BUCKET)) {
    const { error } = await supabase.storage.createBucket(BUCKET, { public: true });
    if (error) console.warn('⚠️ Bucket:', error.message);
    else console.log(`✅ Bucket "${BUCKET}" creado`);
  }

  // 2. Subir cada SVG
  const files = readdirSync(IMAGE_DIR).filter(f => f.endsWith('.svg'));
  const uploadedUrls = {};

  for (const file of files) {
    const filePath = join(IMAGE_DIR, file);
    const content = readFileSync(filePath);

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .upload(file, content, {
        contentType: 'image/svg+xml',
        upsert: true
      });

    if (error) {
      console.error(`❌ Error subiendo ${file}:`, error.message);
      continue;
    }

    const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(file);
    uploadedUrls[file] = urlData.publicUrl;
    console.log(`  ✅ ${file} → ${urlData.publicUrl}`);
  }

  console.log(`\n📝 ${Object.keys(uploadedUrls).length} imágenes subidas.\n`);

  // 3. Actualizar preguntas de Balizamiento
  console.log('🔗 Vinculando imágenes a preguntas...\n');

  let updated = 0;

  for (const [fileName, keywords] of Object.entries(IMAGE_KEYWORDS)) {
    const url = uploadedUrls[fileName];
    if (!url) continue;

    for (const keyword of keywords) {
      const { data: questions, error } = await supabase
        .from('questions')
        .select('id, question_text')
        .is('image_url', null)
        .ilike('question_text', `%${keyword}%`)
        .limit(3);

      if (error || !questions?.length) continue;

      for (const q of questions) {
        const { error: updateErr } = await supabase
          .from('questions')
          .update({ image_url: url })
          .eq('id', q.id);

        if (!updateErr) {
          updated++;
          console.log(`  🔗 "${q.question_text.substring(0, 50)}..." → ${fileName}`);
        }
      }
    }
  }

  console.log(`\n✅ Listo: ${updated} preguntas actualizadas con imágenes.`);
  console.log('\n💡 Las imágenes también están disponibles localmente en /images/balizamiento/ para modo offline.');
}

main().catch(e => { console.error('Error:', e); process.exit(1); });
