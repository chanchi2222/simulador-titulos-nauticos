/**
 * scripts/upload-syllabus.js
 * Sube el temario (PDFs de unidades) a Supabase Storage.
 *
 * Estructura en Storage:
 *   temario/PER/ut-01.pdf
 *   temario/PNB/ut-01.pdf
 *   temario/PY/ut-01.pdf
 *   temario/CY/libro-completo.pdf
 *
 * Uso: node scripts/upload-syllabus.js
 */

import 'dotenv/config';
import { readFileSync, readdirSync } from 'fs';
import { join, basename } from 'path';
import { createClient } from '@supabase/supabase-js';

const BASE_DIR = 'C:/Users/chanc/Desktop/proyecto claude/pdf nauticos';
const BUCKET   = 'temario';

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

// ── Mapa de archivos → metadatos ─────────────────────────────────────────────
const PLAN = {
  PER: [
    { n: 1,  file: 'PDF-PER/PER  Unidad 1  Nomenclatura náutica.pdf',              title: 'Nomenclatura náutica' },
    { n: 2,  file: 'PDF-PER/PER  Unidad 2  Elementos de amarre y fondeo.pdf',       title: 'Elementos de amarre y fondeo' },
    { n: 3,  file: 'PDF-PER/PER  Unidad 3  Seguridad en el mar.pdf',                title: 'Seguridad en el mar' },
    { n: 4,  file: 'PDF-PER/PER  Unidad 4  Legislación.pdf',                        title: 'Legislación' },
    { n: 5,  file: 'PDF-PER/PER  Unidad 5  Balizamiento (Normativa IALA).pdf',      title: 'Balizamiento (Normativa IALA)' },
    { n: 6,  file: 'PDF-PER/PER  Unidad 6  RIPA.pdf',                               title: 'RIPA' },
    { n: 7,  file: 'PDF-PER/PER  Unidad 7  Maniobras y navegación.pdf',             title: 'Maniobras y navegación' },
    { n: 8,  file: 'PDF-PER/PER  Unidad 8  Emergencias en el mar.pdf',              title: 'Emergencias en el mar' },
    { n: 9,  file: 'PDF-PER/PER  Unidad 9  Meteorología.pdf',                       title: 'Meteorología' },
    { n: 10, file: 'PDF-PER/PER  Unidad 10  Teoría de la navegación.pdf',           title: 'Teoría de la navegación' },
    { n: 11, file: 'PDF-PER/PER  Unidad 11  Carta de navegación.pdf',               title: 'Carta de navegación' },
  ],
  PNB: [
    { n: 1, file: 'PDF-PNB/PNB  Unidad 1  Nomenclatura náutica.pdf',           title: 'Nomenclatura náutica' },
    { n: 2, file: 'PDF-PNB/PNB  Unidad 2  Elementos de amarre y fondeo.pdf',    title: 'Elementos de amarre y fondeo' },
    { n: 3, file: 'PDF-PNB/PNB  Unidad 3  Seguridad en el mar.pdf',             title: 'Seguridad en el mar' },
    { n: 4, file: 'PDF-PNB/PNB  Unidad 4  Legislación.pdf',                     title: 'Legislación' },
    { n: 5, file: 'PDF-PNB/PNB  Unidad 5  Balizamiento (Normativa IALA).pdf',   title: 'Balizamiento (Normativa IALA)' },
    { n: 6, file: 'PDF-PNB/PNB  Unidad 6  RIPA.pdf',                            title: 'RIPA' },
  ],
  PY: [
    { n: 1, file: 'PDF-PATRON DE YATE/Unidad 1- Seguridad en el mar.pdf',   title: 'Seguridad en el mar' },
    { n: 2, file: 'PDF-PATRON DE YATE/Unidad 2- Meteorologia.pdf',          title: 'Meteorología' },
    { n: 3, file: 'PDF-PATRON DE YATE/Unidad 3-Navegacion Teoria.pdf',      title: 'Teoría de la navegación' },
    { n: 4, file: 'PDF-PATRON DE YATE/Unidad 4-Navegacion Cartas.pdf',      title: 'Navegación por carta' },
  ],
  CY: [
    { n: 1, file: 'PDF-CAPITAN DE YATE/CAPITAN DE YATE.pdf', title: 'Temario completo Capitán de Yate' },
  ],
};

async function ensureBucket() {
  // Comprobar si el bucket existe
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw new Error(`listBuckets: ${error.message}`);

  const exists = buckets.some(b => b.name === BUCKET);
  if (exists) {
    console.log(`✅ Bucket "${BUCKET}" ya existe`);
    return;
  }

  const { error: createErr } = await supabase.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: 52428800, // 50MB
  });

  if (createErr) throw new Error(`createBucket: ${createErr.message}`);
  console.log(`✅ Bucket "${BUCKET}" creado`);
}

async function uploadFile(localPath, storagePath) {
  const buf = readFileSync(localPath);

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, buf, {
      contentType: 'application/pdf',
      upsert: true,
    });

  if (error) throw new Error(`${storagePath}: ${error.message}`);

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
  return data.publicUrl;
}

async function main() {
  console.log('═'.repeat(60));
  console.log('📚 SUBIENDO TEMARIO A SUPABASE STORAGE');
  console.log('═'.repeat(60));

  await ensureBucket();

  const manifest = []; // Para generar el SQL después

  for (const [license, units] of Object.entries(PLAN)) {
    console.log(`\n=== ${license} ===`);

    for (const unit of units) {
      const localPath = join(BASE_DIR, unit.file);
      const storagePath = `${license}/ut-${String(unit.n).padStart(2, '0')}.pdf`;

      try {
        const url = await uploadFile(localPath, storagePath);
        const sizeMB = (readFileSync(localPath).length / 1024 / 1024).toFixed(1);

        console.log(`  ✅ UT-${unit.n} ${unit.title} (${sizeMB} MB)`);

        manifest.push({
          license_type: license,
          unit_number: unit.n,
          title: unit.title,
          pdf_url: url,
        });
      } catch (e) {
        console.log(`  ❌ UT-${unit.n}: ${e.message}`);
      }
    }
  }

  // Guardar manifiesto
  const manifestPath = join('scripts', 'syllabus-manifest.json');
  const { writeFileSync } = await import('fs');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`✅ ${manifest.length} unidades subidas`);
  console.log(`💾 Manifiesto: ${manifestPath}`);
  console.log('═'.repeat(60));
}

main().catch(e => {
  console.error('Error fatal:', e.message);
  process.exit(1);
});
