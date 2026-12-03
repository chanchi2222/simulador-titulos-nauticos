/**
 * scripts/supabase-uploader.js
 * Genera un archivo SQL con el formato exacto de inserts.sql
 * en lugar de llamar directamente a la API de Supabase.
 *
 * Formato de salida:
 * WITH new_exam AS (INSERT INTO exams(...) VALUES(...) RETURNING id)
 * INSERT INTO questions(exam_id, module, question_text, options, correct_index, explanation, image_url, question_order, license_type)
 * SELECT new_exam.id, * FROM (VALUES (...), (...)) AS t(...), new_exam;
 */

import { createClient } from '@supabase/supabase-js';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Faltan VITE_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * Escapa una cadena de texto para SQL (escapa comillas simples).
 */
function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

/**
 * Convierte el array de opciones [a, b, c, d] al jsonb de array que usa la BD.
 */
function optionsToJsonb(options) {
  if (!Array.isArray(options) || options.length < 4) return 'NULL';
  return `'${JSON.stringify(options).replace(/'/g, "''")}'::jsonb`;
}

/**
 * Devuelve el índice correcto (0-3) como entero SQL, o NULL.
 */
function correctIndexValue(idx) {
  if (!Number.isInteger(idx) || idx < 0 || idx > 3) return 'NULL';
  return String(idx);
}

/**
 * Genera el bloque SQL de un examen completo en el formato de inserts.sql.
 */
function generateExamSQL(examMeta, questions) {
  const { title, region, year, month, pdfUrl = '', licenseType = 'PER' } = examMeta;
  const examTitle = title || `${licenseType} - ${region} - ${month ? month + ' ' : ''}${year}`;

  const monthVal  = month  ? sqlStr(month)  : 'NULL';
  const pdfVal    = pdfUrl ? sqlStr(pdfUrl) : "''";

  // Cabecera del bloque
  const lines = [
    `-- ${'='.repeat(60)}`,
    `-- ${examTitle} - ${month || year}`,
    `-- ${'='.repeat(60)}`,
    '',
    `WITH new_exam AS (`,
    `  INSERT INTO exams (`,
    `    title,`,
    `    region,`,
    `    year,`,
    `    month,`,
    `    pdf_url,`,
    `    license_type`,
    `  )`,
    `  VALUES (`,
    `    ${sqlStr(examTitle)},`,
    `    ${sqlStr(region)},`,
    `    ${year},`,
    `    ${monthVal},`,
    `    ${pdfVal},`,
    `    '${licenseType}'::public.license_type`,
    `  )`,
    `  ON CONFLICT (title, region, year, month) DO UPDATE SET title = EXCLUDED.title`,
    `  RETURNING id`,
    `)`,
    '',
    `INSERT INTO questions (`,
    `  exam_id,`,
    `  module,`,
    `  question_text,`,
    `  options,`,
    `  correct_index,`,
    `  explanation,`,
    `  image_url,`,
    `  question_order,`,
    `  license_type`,
    `)`,
    `SELECT`,
    `  new_exam.id,`,
    `  t.module,`,
    `  t.question_text,`,
    `  t.options::jsonb,`,
    `  t.correct_index,`,
    `  t.explanation,`,
    `  t.image_url,`,
    `  t.question_order,`,
    `  t.license_type::public.license_type`,
    `FROM (VALUES`,
  ];

  // Filas de preguntas
  const rows = questions.map((q, idx) => {
    const module       = q.module ? sqlStr(q.module) : 'NULL';
    const questionText = sqlStr(q.question_text || q.question || '');
    const options      = optionsToJsonb(q.options);
    const correct      = correctIndexValue(q.correct_index);
    const explanation  = q.explanation ? sqlStr(q.explanation) : 'NULL';
    const imageUrl     = q.image_url   ? sqlStr(q.image_url)   : 'NULL';
    const order        = Number.isInteger(q.question_order) ? q.question_order : idx + 1;

    const isLast = idx === questions.length - 1;
    return `    (${module}, ${questionText}, ${options}, ${correct}, ${explanation}, ${imageUrl}, ${order}, '${licenseType}')${isLast ? '' : ','}`;
  });

  lines.push(...rows);
  lines.push(
    `  ) AS t(module, question_text, options, correct_index, explanation, image_url, question_order, license_type),`,
    `  new_exam`,
    `WHERE NOT EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = new_exam.id);`,
    '',
    '',
  );

  return lines.join('\n');
}

/**
 * Sube un examen directamente a Supabase (modo API).
 * Usado cuando se quiere insertar directamente sin generar SQL.
 */
export async function uploadExamToSupabase(examMeta, questions) {
  const supabase = getSupabaseAdmin();
  const { title, region, year, month = null, pdfUrl = null, pdfUrlNav = null, licenseType = 'PER' } = examMeta;
  const examTitle = title || `${licenseType} - ${region} - ${month ? month + ' ' : ''}${year}`;

  // Comprobar si ya existe (el índice único es title + region + year + month)
  let existingQuery = supabase
    .from('exams')
    .select('id, title')
    .eq('title', examTitle)
    .eq('region', region)
    .eq('year', year);
  existingQuery = month ? existingQuery.eq('month', month) : existingQuery.is('month', null);
  const { data: existing } = await existingQuery.maybeSingle();

  if (existing) {
    console.log(`⏭️  Ya existe (id=${existing.id}): "${examTitle}" — saltando.`);
    return { examId: existing.id, questionsInserted: 0, skipped: true };
  }

  const { data: exam, error: examError } = await supabase
    .from('exams')
    .insert({
      title:              examTitle,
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

  // Convertir preguntas al formato de la BD
  const questionsDB = questions.map(q => ({
    exam_id:       examId,
    license_type:  licenseType,
    module:        q.module || null,
    question_text: q.question_text || q.question,
    options:       q.options,
    correct_index: q.correct_index ?? null,
    explanation:   q.explanation   || null,
    image_url:     q.image_url     || null,
    question_order: q.question_order ?? null,
  }));

  const BATCH = 50;
  let inserted = 0;
  for (let i = 0; i < questionsDB.length; i += BATCH) {
    const { error } = await supabase.from('questions').insert(questionsDB.slice(i, i + BATCH));
    if (error) console.error(`❌ Lote ${Math.floor(i/BATCH)+1}: ${error.message}`);
    else inserted += Math.min(BATCH, questionsDB.length - i);
  }

  console.log(`🎉 ${inserted}/${questions.length} preguntas insertadas`);
  return { examId, questionsInserted: inserted, skipped: false };
}

/**
 * Genera un archivo SQL con el formato exacto de inserts.sql.
 * Este es el modo principal — genera SQL para revisar antes de ejecutar.
 *
 * @param {object} examMeta  - Metadatos del examen
 * @param {Array}  questions - Preguntas procesadas por Groq
 * @param {string} outputDir - Directorio donde guardar el SQL (por defecto: scripts/generated-sql/)
 * @returns {string} Ruta del archivo generado
 */
export function generateSQLFile(examMeta, questions, outputDir = null) {
  const dir = outputDir || join(__dirname, 'generated-sql');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const { region, year, month, licenseType = 'PER' } = examMeta;
  const safeRegion = region.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const safeMonth  = month ? `_${month}` : '';
  const filename   = `${licenseType}_${safeRegion}${safeMonth}_${year}.sql`;
  const filepath   = join(dir, filename);

  const sql = generateExamSQL(examMeta, questions);
  writeFileSync(filepath, sql, 'utf8');

  console.log(`💾 SQL generado: ${filepath}`);
  return filepath;
}

/**
 * Registra en un log local los exámenes ya procesados.
 */
export function logProcessed(logFile, pdfUrl, result) {
  let log = {};
  try { log = JSON.parse(readFileSync(logFile, 'utf8')); } catch {}
  log[pdfUrl] = { ...result, processedAt: new Date().toISOString() };
  writeFileSync(logFile, JSON.stringify(log, null, 2));
}

/**
 * Comprueba si una URL ya fue procesada.
 */
export function alreadyProcessed(logFile, pdfUrl) {
  try {
    if (!existsSync(logFile)) return false;
    const log = JSON.parse(readFileSync(logFile, 'utf8'));
    return !!log[pdfUrl];
  } catch {
    return false;
  }
}
