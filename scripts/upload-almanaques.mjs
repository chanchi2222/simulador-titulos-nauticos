/**
 * Descarga los almanaques Perseis de Google Drive y los sube a Supabase Storage.
 *
 * El Almanaque Náutico Perseis tiene licencia de Pedro Rosende que permite
 * reproducción y distribución SIEMPRE QUE NO SEA CON FINES COMERCIALES.
 * Por eso se sube a un bucket PRIVADO y no se enlaza en la app todavía.
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const BUCKET = 'nautica-documentacion';
const DIR = 'scripts/tmp_drive/almanaques';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0';

// Solo los años que necesitan los exámenes (2015-2026) + el anexo
const AÑOS = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

const FILES = JSON.parse(readFileSync('scripts/tmp-drive-files.json', 'utf8'))['Astronomía náutica'];

if (!existsSync(DIR)) mkdirSync(DIR, { recursive: true });

const sb = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

async function descargar(fileId, destino) {
  if (existsSync(destino)) return readFileSync(destino);

  const url = `https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10000) throw new Error(`archivo demasiado pequeño (${buf.length} bytes)`);
  if (buf.slice(0, 4).toString() !== '%PDF') throw new Error('no es un PDF');

  writeFileSync(destino, buf);
  return buf;
}

// ── Preparar bucket ─────────────────────────────────────────────────────
const { data: buckets } = await sb.storage.listBuckets();
if (!buckets.some(b => b.name === BUCKET)) {
  // PRIVADO: la licencia no permite uso comercial, así que no lo exponemos
  const { error } = await sb.storage.createBucket(BUCKET, { public: false, fileSizeLimit: 52428800 });
  if (error) { console.error('Error creando bucket:', error.message); process.exit(1); }
  console.log(`✅ Bucket "${BUCKET}" creado (PRIVADO)`);
} else {
  console.log(`Bucket "${BUCKET}" ya existe`);
}

// ── Descargar y subir ───────────────────────────────────────────────────
const subidos = [];

for (const año of AÑOS) {
  const f = FILES.find(x => x.name.includes(`ANP_${año}.pdf`));
  if (!f) { console.log(`  ⚠️  Sin archivo para ${año}`); continue; }

  const destino = `${DIR}/almanaque-perseis-${año}.pdf`;
  process.stdout.write(`  ${año}  `);

  try {
    const buf = await descargar(f.id, destino);
    process.stdout.write(`${Math.round(buf.length / 1024 / 1024)} MB  `);

    const path = `almanaque-perseis/almanaque-perseis-${año}.pdf`;
    const { error } = await sb.storage.from(BUCKET)
      .upload(path, buf, { contentType: 'application/pdf', upsert: true });

    if (error) { console.log(`❌ ${error.message}`); continue; }

    subidos.push({ año, path, kb: Math.round(buf.length / 1024) });
    console.log('✅');
  } catch (e) {
    console.log(`❌ ${e.message}`);
  }

  await new Promise(r => setTimeout(r, 800));
}

// ── Anexo de correcciones ───────────────────────────────────────────────
const anexo = FILES.find(x => x.name.includes('ANP_Anexo_Correcciones'));
if (anexo) {
  try {
    const buf = await descargar(anexo.id, `${DIR}/anp-anexo-correcciones.pdf`);
    const path = 'almanaque-perseis/anp-anexo-correcciones.pdf';
    const { error } = await sb.storage.from(BUCKET)
      .upload(path, buf, { contentType: 'application/pdf', upsert: true });
    if (!error) {
      subidos.push({ año: 'anexo', path, kb: Math.round(buf.length / 1024) });
      console.log(`  anexo  ${Math.round(buf.length / 1024)} KB  ✅`);
    }
  } catch (e) { console.log(`  anexo ❌ ${e.message}`); }
}

writeFileSync('scripts/tmp-almanaques-subidos.json', JSON.stringify(subidos, null, 2));

console.log(`\n${'='.repeat(60)}`);
console.log(`Subidos: ${subidos.length} archivos`);
console.log(`Total: ${Math.round(subidos.reduce((s, x) => s + x.kb, 0) / 1024)} MB`);
console.log('Guardado scripts/tmp-almanaques-subidos.json');
