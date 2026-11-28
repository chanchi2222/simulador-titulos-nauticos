/**
 * scripts/supabase-uploader.js
 * Sube un examen y sus preguntas a Supabase.
 * Detecta duplicados antes de insertar (clave única: title+region+year+month).
 */

import { createClient } from '@supabase/supabase-js';

function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error(
      'Faltan variables de entorno: VITE_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY'
    );
  }

  return createClient(url, key, {
    auth: { persistSession: false }
  });
}

/**
 * Sube un examen completo a Supabase.
 * - Si ya existe (misma clave única), lo salta.
 * - Inserta el examen y luego las preguntas con el exam_id.
 *
 * @param {object} examMeta - Metadatos del examen
 * @param {Array}  questions - Array de preguntas procesadas por Groq
 * @returns {Promise<{ examId: number, questionsInserted: number, skipped: boolean }>}
 */
export async function uploadExamToSupabase(examMeta, questions) {
  const supabase = getSupabaseAdmin();

  const {
    title,
    region,
    year,
    month       = null,
    pdfUrl      = null,
    pdfUrlNav   = null,
    licenseType = 'PER',
  } = examMeta;

  // ── 1. Comprobar si ya existe (clave única: title+region+year+month) ────
  const { data: existing } = await supabase
    .from('exams')
    .select('id, title')
    .eq('title', title)
    .eq('region', region)
    .eq('year', year)
    .maybeSingle();

  if (existing) {
    console.log(`⏭️  Examen ya existe (id=${existing.id}): "${title}" — saltando.`);
    return { examId: existing.id, questionsInserted: 0, skipped: true };
  }

  // ── 2. Insertar el examen ────────────────────────────────────────────────
  console.log(`📤 Insertando examen: "${title}" (${region} ${year})`);

  const { data: exam, error: examError } = await supabase
    .from('exams')
    .insert({
      title,
      region,
      year:               Number(year),
      month:              month ? String(month) : null,
      pdf_url:            pdfUrl,
      pdf_url_navigation: pdfUrlNav,
      license_type:       licenseType,
      is_active:          true,
    })
    .select('id')
    .single();

  if (examError) throw new Error(`Error insertando examen: ${examError.message}`);
  const examId = exam.id;
  console.log(`✅ Examen creado con id=${examId}`);

  // ── 3. Insertar preguntas en lotes de 50 ────────────────────────────────
  const questionsWithExamId = questions.map(q => ({
    ...q,
    exam_id:      examId,
    license_type: licenseType,
  }));

  const BATCH_SIZE = 50;
  let inserted = 0;

  for (let i = 0; i < questionsWithExamId.length; i += BATCH_SIZE) {
    const batch = questionsWithExamId.slice(i, i + BATCH_SIZE);
    const { error: qError } = await supabase.from('questions').insert(batch);

    if (qError) {
      console.error(`❌ Error en lote ${Math.floor(i/BATCH_SIZE)+1}: ${qError.message}`);
      // Continuar con el siguiente lote
    } else {
      inserted += batch.length;
      console.log(`  ✓ Lote ${Math.floor(i/BATCH_SIZE)+1}: ${batch.length} preguntas`);
    }
  }

  console.log(`🎉 Completado: ${inserted}/${questions.length} preguntas insertadas`);
  return { examId, questionsInserted: inserted, skipped: false };
}

/**
 * Registra en un log local los exámenes ya procesados (para evitar reprocesarlos).
 * @param {string} logFile
 * @param {string} pdfUrl
 * @param {object} result
 */
export function logProcessed(logFile, pdfUrl, result) {
  import('fs').then(({ default: fs }) => {
    let log = {};
    try { log = JSON.parse(fs.readFileSync(logFile, 'utf8')); } catch {}
    log[pdfUrl] = { ...result, processedAt: new Date().toISOString() };
    fs.writeFileSync(logFile, JSON.stringify(log, null, 2));
  });
}

/**
 * Comprueba si una URL ya fue procesada.
 * @param {string} logFile
 * @param {string} pdfUrl
 * @returns {boolean}
 */
export function alreadyProcessed(logFile, pdfUrl) {
  try {
    const fs = await import('fs');
    const log = JSON.parse(fs.readFileSync(logFile, 'utf8'));
    return !!log[pdfUrl];
  } catch {
    return false;
  }
}
