/**
 * Sube a Supabase los exámenes de Cataluña ya parseados.
 * - PDF del examen → Storage (bucket exams)
 * - examen + preguntas → base de datos
 */

import 'dotenv/config';
import { readFileSync, existsSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const YEAR = process.argv[2] || '2026';
const JSON_PATH = `scripts/tmp_vis/batch/cataluna-${YEAR}.json`;

const sb = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const data = JSON.parse(readFileSync(JSON_PATH, 'utf8'));
const validos = data.filter(r => r.ok);

console.log(`Exámenes válidos a importar: ${validos.length}\n`);

// Módulos por posición (RD 875/2014)
const TOPICS = {
  PER: [
    ['Nomenclatura náutica', 1, 4], ['Elementos de amarre y fondeo', 5, 6],
    ['Seguridad', 7, 10], ['Legislación', 11, 12], ['Balizamiento', 13, 17],
    ['Reglamento (RIPA)', 18, 27], ['Maniobra', 28, 29],
    ['Emergencias en el mar', 30, 32], ['Meteorología', 33, 36],
    ['Teoría de la navegación', 37, 41], ['Carta de navegación', 42, 45],
  ],
  PNB: [
    ['Nomenclatura náutica', 1, 4], ['Elementos de amarre y fondeo', 5, 6],
    ['Seguridad', 7, 10], ['Legislación', 11, 12], ['Balizamiento', 13, 17],
    ['Reglamento (RIPA)', 18, 27],
  ],
  PY: [
    ['Seguridad en la mar', 1, 10], ['Meteorología', 11, 20],
    ['Teoría de navegación', 21, 30], ['Navegación carta', 31, 40],
  ],
  CY: [
    ['Teoría de navegación', 1, 10], ['Cálculo de navegación', 11, 20],
    ['Meteorología', 21, 30], ['Inglés', 31, 40],
  ],
};

function moduloDe(lic, orden) {
  const found = (TOPICS[lic] || []).find(([, s, e]) => orden >= s && orden <= e);
  return found ? found[0] : 'General';
}

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function mesDe(info) {
  const t = info.toLowerCase();
  for (const m of MESES) if (t.includes(m)) return m.charAt(0).toUpperCase() + m.slice(1);
  return null;
}

/**
 * Variante del examen dentro de la convocatoria:
 *   "PER Cataluña 2026 Junio examen 1"        → " (examen 1)"
 *   "PER Cataluña 2025 Septiembre Tarragona"  → " (Tarragona)"
 *   "Capitán de Yate Cataluña 2025 Convocatoria 2025" → " (convocatoria 2025)"
 */
function varianteDe(info) {
  const t = info.toLowerCase();
  const partes = [];

  for (const ciudad of ['girona', 'tarragona', 'barcelona', 'lleida']) {
    if (t.includes(ciudad)) { partes.push(ciudad.charAt(0).toUpperCase() + ciudad.slice(1)); break; }
  }

  const mex = t.match(/examen\s+(\d)/);
  if (mex) partes.push(`examen ${mex[1]}`);

  const mconv = t.match(/convocatoria\s+(\d{4})/);
  if (mconv && !mesDe(info)) partes.push(`convocatoria ${mconv[1]}`);

  if (!partes.length) return '';
  return ` (${partes.join(', ')})`;
}

let creados = 0, saltados = 0, errores = 0;

for (const r of validos) {
  const mes = mesDe(r.info);
  const variante = varianteDe(r.info);
  const titulo = `${r.license} - Cataluña - ${mes || ''} ${YEAR}${variante}`.replace(/\s+/g, ' ').trim();

  console.log(`\n${r.info}`);
  console.log(`  Título: "${titulo}"`);

  // ¿Ya existe?
  const { data: existe } = await sb.from('exams')
    .select('id').eq('title', titulo).eq('region', 'Cataluña').maybeSingle();

  if (existe) {
    console.log(`  ⏭️  Ya existe (id=${existe.id})`);
    saltados++;
    continue;
  }

  // Subir PDF
  const pdfLocal = `scripts/tmp_vis/batch/${r.exam_id}/exam.pdf`;
  let pdfUrl = null;

  if (existsSync(pdfLocal)) {
    const buf = readFileSync(pdfLocal);
    const storagePath = `cataluna/${YEAR}/${r.exam_id}.pdf`;
    const { error: upErr } = await sb.storage.from('exams')
      .upload(storagePath, buf, { contentType: 'application/pdf', upsert: true });
    if (upErr) {
      console.log(`  ⚠️  Storage: ${upErr.message}`);
    } else {
      pdfUrl = sb.storage.from('exams').getPublicUrl(storagePath).data.publicUrl;
      console.log(`  📄 PDF subido (${Math.round(buf.length / 1024)} KB)`);
    }
  }

  // Crear examen
  const { data: exam, error: exErr } = await sb.from('exams').insert({
    title: titulo,
    region: 'Cataluña',
    year: parseInt(YEAR),
    month: mes,
    pdf_url: pdfUrl,
    license_type: r.license,
    is_active: true,
  }).select('id').single();

  if (exErr) {
    console.log(`  ❌ Error creando examen: ${exErr.message}`);
    errores++;
    continue;
  }

  // Insertar preguntas (solo las que tienen respuesta: correct_index es NOT NULL)
  const rows = [];
  let sinRespuesta = 0;

  for (const q of r.questions) {
    const letra = r.answers[String(q.question_order)];
    const idx = letra ? 'abcd'.indexOf(letra) : -1;

    if (idx < 0) {
      sinRespuesta++;
      continue;   // no se puede insertar sin respuesta correcta
    }

    rows.push({
      exam_id: exam.id,
      license_type: r.license,
      module: moduloDe(r.license, q.question_order),
      question_text: q.question_text,
      options: { a: q.options[0], b: q.options[1], c: q.options[2], d: q.options[3] },
      correct_index: idx,
      explanation: null,
      image_url: null,
      question_order: q.question_order,
    });
  }

  let insertadas = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const { error: qErr } = await sb.from('questions').insert(rows.slice(i, i + 50));
    if (!qErr) insertadas += Math.min(50, rows.length - i);
    else console.log(`  ⚠️  Error preguntas: ${qErr.message}`);
  }

  // Si no se insertó ninguna pregunta, borrar el examen huérfano
  if (insertadas === 0) {
    await sb.from('exams').delete().eq('id', exam.id);
    console.log(`  ❌ Sin preguntas válidas → examen borrado`);
    errores++;
    continue;
  }

  console.log(`  ✅ Creado id=${exam.id} con ${insertadas} preguntas` + (sinRespuesta ? ` (${sinRespuesta} omitidas sin respuesta)` : ''));
  creados++;
}

console.log(`\n${'='.repeat(60)}`);
console.log(`Creados: ${creados} · Saltados: ${saltados} · Errores: ${errores}`);
