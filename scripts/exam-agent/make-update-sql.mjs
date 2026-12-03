#!/usr/bin/env node
/**
 * make-update-sql.mjs
 *
 * Genera un SQL que ACTUALIZA un examen ya importado:
 *  - inserta/actualiza la fila de `exams`
 *  - actualiza por `question_order` las preguntas existentes (conserva sus ids)
 *  - inserta las que falten
 *  - elimina sobrantes por encima del número de preguntas
 *
 * Uso:
 *   node make-update-sql.mjs <exam.json> <meta.json> [outFile]
 */
import fs from 'node:fs';

const [examPath, metaPath, outArg] = process.argv.slice(2);
if (!examPath || !metaPath) {
  console.error('Uso: node make-update-sql.mjs <exam.json> <meta.json> [outFile]');
  process.exit(1);
}

const questions = JSON.parse(fs.readFileSync(examPath, 'utf8'));
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

const q = (value) => (value == null ? 'NULL' : `'${String(value).replace(/'/g, "''")}'`);
const jsonb = (value) => `${q(JSON.stringify(value ?? []))}::jsonb`;
const correct = (value) =>
  Number.isInteger(value) && value >= 0 && value <= 3 ? String(value) : 'NULL';

const license = meta.license_type || 'PER';
const title = meta.title || `${license} - ${meta.region} - ${meta.month ?? ''} ${meta.year}`.trim();
const month = meta.month ? q(meta.month) : 'NULL';
const pdfUrl = meta.pdf_url ? q(meta.pdf_url) : "''";

const rows = questions.map((item, idx) => {
  const order = Number.isInteger(item.question_order) ? item.question_order : idx + 1;
  return `    (${order}, ${q(item.module)}, ${q(item.question_text || '')}, ${jsonb(item.options)}, ${correct(item.correct_index)}, ${q(item.explanation)}, ${q(item.image_url)}, '${license}')`;
});

const values = rows.join(',\n');
const outFile = outArg || 'update_exam.sql';

const sql = `-- ============================================================
-- ACTUALIZAR ${title}
-- Conserva los ids de las preguntas existentes (UPDATE por question_order)
-- ============================================================

DO $$
DECLARE
  v_exam_id bigint;
BEGIN
  INSERT INTO exams (title, region, year, month, pdf_url, license_type)
  VALUES (${q(title)}, ${q(meta.region)}, ${meta.year}, ${month}, ${pdfUrl}, '${license}'::public.license_type)
  ON CONFLICT (title, region, year, month)
  DO UPDATE SET
    pdf_url = EXCLUDED.pdf_url,
    license_type = EXCLUDED.license_type
  RETURNING id INTO v_exam_id;

  UPDATE questions AS q SET
    module = v.module,
    question_text = v.question_text,
    options = v.options,
    correct_index = v.correct_index,
    explanation = v.explanation,
    image_url = v.image_url,
    license_type = v.license_type::public.license_type
  FROM (VALUES
${values}
  ) AS v(question_order, module, question_text, options, correct_index, explanation, image_url, license_type)
  WHERE q.exam_id = v_exam_id
    AND q.question_order = v.question_order;

  INSERT INTO questions (exam_id, module, question_text, options, correct_index, explanation, image_url, question_order, license_type)
  SELECT v_exam_id, v.module, v.question_text, v.options, v.correct_index, v.explanation, v.image_url, v.question_order, v.license_type::public.license_type
  FROM (VALUES
${values}
  ) AS v(question_order, module, question_text, options, correct_index, explanation, image_url, license_type)
  WHERE NOT EXISTS (
    SELECT 1 FROM questions q
    WHERE q.exam_id = v_exam_id AND q.question_order = v.question_order
  );

  DELETE FROM questions
  WHERE exam_id = v_exam_id
    AND question_order > ${questions.length};
END $$;
`;

fs.writeFileSync(outFile, sql, 'utf8');
console.log(outFile);
