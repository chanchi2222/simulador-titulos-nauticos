/**
 * scripts/upload-reference-tables.js
 * Sube las tablas náuticas de referencia (fijas) a Supabase Storage.
 *
 * Las 3 tablas son siempre iguales, independientes de la fecha:
 *   - Correcciones de altura (depresión, refracción, semidiámetro, paralaje)
 *   - Incrementos y correcciones (minutos/segundos para Sol, Aries, Luna, planetas)
 *   - Correcciones de la Luna (limbo inferior por HP)
 *
 * Uso: node scripts/upload-reference-tables.js
 */

import 'dotenv/config';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { createClient } from '@supabase/supabase-js';

const BUCKET   = 'tablas-nauticas';
const SRC_DIR  = 'scripts/tmp_tablas';

const TABLES = [
  {
    key: 'correcciones-altura',
    file: 'correcciones-altura.pdf',
    title: 'Correcciones de altura',
    description: 'Depresión por altura del ojo, refracción, semidiámetro y paralaje.',
    useFor: 'Corregir la altura del sextante (ai → av)',
    pages: 2,
  },
  {
    key: 'incrementos-correcciones',
    file: 'incrementos.pdf',
    title: 'Incrementos y correcciones',
    description: 'Incrementos de minutos y segundos para Sol, Aries, Luna y planetas.',
    useFor: 'Interpolar el horario en Greenwich (hG)',
    pages: 30,
  },
  {
    key: 'correcciones-luna',
    file: 'correcciones-luna.pdf',
    title: 'Correcciones de la Luna',
    description: 'Corrección del limbo inferior de la Luna según paralaje horizontal.',
    useFor: 'Corregir altura de la Luna',
    pages: 4,
  },
];

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

async function ensureBucket() {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw new Error(`listBuckets: ${error.message}`);

  if (buckets.some(b => b.name === BUCKET)) {
    console.log(`✅ Bucket "${BUCKET}" ya existe`);
    return;
  }

  const { error: e } = await supabase.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: 20971520,
  });
  if (e) throw new Error(`createBucket: ${e.message}`);
  console.log(`✅ Bucket "${BUCKET}" creado`);
}

async function main() {
  console.log('═'.repeat(60));
  console.log('📐 SUBIENDO TABLAS NÁUTICAS DE REFERENCIA');
  console.log('═'.repeat(60));

  await ensureBucket();

  const manifest = [];

  for (const t of TABLES) {
    const local = join(SRC_DIR, t.file);

    if (!existsSync(local)) {
      console.log(`  ⚠️  Falta ${t.file}`);
      continue;
    }

    const buf = readFileSync(local);
    const storagePath = `${t.key}.pdf`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, buf, { contentType: 'application/pdf', upsert: true });

    if (error) {
      console.log(`  ❌ ${t.title}: ${error.message}`);
      continue;
    }

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
    const kb = Math.round(buf.length / 1024);

    console.log(`  ✅ ${t.title} (${kb} KB, ${t.pages} págs)`);
    manifest.push({ ...t, pdf_url: data.publicUrl, sizeKB: kb });
  }

  const { writeFileSync } = await import('fs');
  writeFileSync('scripts/reference-tables-manifest.json', JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`✅ ${manifest.length} tablas subidas`);
  console.log('═'.repeat(60));
  manifest.forEach(m => console.log(`  ${m.pdf_url}`));
}

main().catch(e => { console.error('Error fatal:', e.message); process.exit(1); });
