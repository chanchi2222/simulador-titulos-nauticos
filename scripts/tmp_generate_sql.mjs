/**
 * Genera el SQL final en el formato exacto de inserts.sql
 */
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const questions = JSON.parse(readFileSync(join(__dirname, 'tmp_questions_final.json'), 'utf8'));

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function optionsToJsonb(options) {
  if (!Array.isArray(options) || options.length < 4) return 'NULL';
  const obj = { a: options[0], b: options[1], c: options[2], d: options[3] };
  return `'${JSON.stringify(obj).replace(/'/g, "''")}'::jsonb`;
}

function correctToLetter(idx) {
  if (idx === null || idx === undefined) return 'NULL';
  const l = ['a','b','c','d'][idx];
  return l ? `'${l}'` : 'NULL';
}

const lines = [
  `-- ============================================================`,
  `-- PER - Noviembre 2026 - Modelo A`,
  `-- Examen: 2026_3-C_PER_modelo_A.pdf`,
  `-- Convocatoria: 3ª - 14 de noviembre de 2026`,
  `-- ============================================================`,
  ``,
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
  `    'PER',`,
  `    'Andalucía',`,
  `    2026,`,
  `    'Noviembre',`,
  `    'https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/11/2026_3-C_PER_modelo_A.pdf',`,
  `    'PER'`,
  `  )`,
  `  RETURNING id`,
  `)`,
  ``,
  `INSERT INTO questions (`,
  `  exam_id,`,
  `  module,`,
  `  question_text,`,
  `  options,`,
  `  indice_correcto,`,
  `  explanation,`,
  `  image_url`,
  `)`,
  `SELECT`,
  `  new_exam.id,`,
  `  * FROM (VALUES`,
];

questions.forEach((q, idx) => {
  const isLast = idx === questions.length - 1;
  const module      = sqlStr(q.module);
  const questionText= sqlStr(q.question_text);
  const options     = optionsToJsonb(q.options);
  const correct     = correctToLetter(q.correct_index);
  const explanation = sqlStr(q.explanation);
  const imageUrl    = 'NULL';
  lines.push(`    (${module}, ${questionText}, ${options}, ${correct}, ${explanation}, ${imageUrl})${isLast ? '' : ','}`);
});

lines.push(
  `  ) AS t(module, question_text, options, indice_correcto, explanation, image_url),`,
  `  new_exam;`,
);

const sql = lines.join('\n');

const outDir = join(__dirname, 'generated-sql');
import { mkdirSync, existsSync } from 'fs';
if (!existsSync(outDir)) mkdirSync(outDir);

const outPath = join(outDir, 'PER_Andalucia_Noviembre_2026.sql');
writeFileSync(outPath, sql, 'utf8');

console.log(`\n✅ SQL generado: ${outPath}`);
console.log(`   ${questions.length} preguntas | ${questions.filter(q=>q.correct_index!==null).length} con respuesta`);
console.log(`\nPrimeras 3 líneas del SQL:`);
console.log(lines.slice(0, 5).join('\n'));
