/**
 * scripts/import-exam-auto.js
 * Importación automática de un examen náutico.
 *
 * USO:
 *   node scripts/import-exam-auto.js --exam examen.pdf --sol soluciones.pdf --region "Andalucía" --year 2026
 *   node scripts/import-exam-auto.js --exam examen.pdf --sol soluciones.pdf --region "Murcia" --year 2026 --month "Junio" --license PER
 *
 * FLUJO:
 *   1. pdftoppm convierte soluciones.pdf → JPG
 *   2. Parser extrae preguntas del examen.pdf
 *   3. Genera JSON con preguntas listas para que el agente lea las respuestas
 *   4. Con --answers "1c2d3b..." combina todo y genera el SQL final
 */

import 'dotenv/config';
import { execSync } from 'child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PDFTOPPM  = 'C:\\poppler\\Library\\bin\\pdftoppm.exe';

// ── Módulos por número de pregunta ────────────────────────────────────────────
function getModule(qNum, licenseType = 'PER') {
  if (licenseType === 'PER' || licenseType === 'PNB') {
    if (qNum <= 4)  return 'Nomenclatura náutica';
    if (qNum <= 6)  return 'Elementos de amarre y fondeo';
    if (qNum <= 10) return 'Seguridad';
    if (qNum <= 12) return 'Legislación';
    if (qNum <= 17) return 'Balizamiento';
    if (qNum <= 27) return 'Reglamento (RIPA)';
    if (qNum <= 29) return 'Maniobra';
    if (qNum <= 32) return 'Emergencias en el mar';
    if (qNum <= 36) return 'Meteorología';
    if (qNum <= 41) return 'Teoría de la navegación';
    return 'Carta de navegación';
  }
  if (licenseType === 'PY') {
    if (qNum <= 10) return 'Seguridad en la mar';
    if (qNum <= 20) return 'Meteorología';
    if (qNum <= 30) return 'Teoría de navegación';
    return 'Navegación carta';
  }
  if (licenseType === 'CY') {
    if (qNum <= 10) return 'Teoría de navegación';
    if (qNum <= 20) return 'Cálculo de navegación';
    if (qNum <= 30) return 'Meteorología';
    return 'Inglés';
  }
  return 'General';
}

// ── PASO 1: PDF soluciones → JPG ──────────────────────────────────────────────
function pdfToJpg(pdfPath, dpi = 200) {
  const tmp = join(__dirname, 'tmp_convert');
  if (!existsSync(tmp)) mkdirSync(tmp);
  const prefix = join(tmp, 'page');
  const safePdf    = pdfPath.replace(/\//g, '\\');
  const safePrefix = prefix.replace(/\//g, '\\');
  execSync(`"${PDFTOPPM}" -jpeg -r ${dpi} -f 1 -l 1 "${safePdf}" "${safePrefix}"`);
  const out = prefix + '-1.jpg';
  if (!existsSync(out)) throw new Error(`pdftoppm no generó: ${out}`);
  return out;
}

// ── PASO 2: Extraer preguntas del PDF del examen ──────────────────────────────
async function extractQuestions(examPdfPath) {
  const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js');
  const buffer = readFileSync(examPdfPath);
  const { text } = await pdfParse(buffer);

  const questions = [];
  const qPattern = /(\d+)\.\s+([\s\S]+?)(?=\n\d+\.|$)/g;
  let match;

  while ((match = qPattern.exec(text)) !== null) {
    const num = parseInt(match[1]);
    if (num < 1 || num > 100) continue;

    const block = match[2].trim();
    const optPattern = /^([abcd])\)\s+([\s\S]+?)(?=\n[abcd]\)|$)/gm;
    const options = [];
    let optMatch;

    while ((optMatch = optPattern.exec(block)) !== null) {
      options.push(optMatch[2].trim().replace(/\s+/g, ' '));
    }

    if (options.length !== 4) continue;

    const firstOpt = block.search(/\na\)/);
    const questionText = firstOpt > 0
      ? block.slice(0, firstOpt).trim().replace(/\s+/g, ' ')
      : block.split('\na)')[0].trim().replace(/\s+/g, ' ');

    if (!questionText) continue;

    questions.push({
      question_order: num,
      question_text:  questionText,
      options,
      correct_index:  null,
      module:         null,
    });
  }

  return questions;
}

// ── PASO 3: Parsear respuestas desde string "1c2d3b..." ──────────────────────
function parseAnswers(answersStr) {
  const answers = {};
  // Formato: "1c 2d 3b 4b 5a..." o "1:c 2:d..." o "c d b b a..."
  if (answersStr.includes(':')) {
    // formato "1:c 2:d 3:b"
    answersStr.match(/(\d+):([abcd])/g)?.forEach(m => {
      const [num, letter] = m.split(':');
      answers[num] = letter;
    });
  } else if (/^\s*[abcd](\s+[abcd])*\s*$/i.test(answersStr.trim())) {
    // formato "c d b b a d d d d c c c d d b d b d b c b b c b a"
    answersStr.trim().split(/\s+/).forEach((letter, idx) => {
      answers[String(idx + 1)] = letter.toLowerCase();
    });
  } else {
    // formato "1c2d3b" o "1c 2d 3b"
    answersStr.match(/(\d+)\s*([abcd])/gi)?.forEach(m => {
      const match = m.match(/(\d+)\s*([abcd])/i);
      if (match) answers[match[1]] = match[2].toLowerCase();
    });
  }
  return answers;
}

// ── PASO 4: Generar SQL ───────────────────────────────────────────────────────
function buildSQL(examMeta, questions, answers) {
  const { region, year, month, pdfUrl, licenseType } = examMeta;

  const sqlStr = val => val === null || val === undefined
    ? 'NULL'
    : `'${String(val).replace(/'/g, "''")}'`;

  const optionsToJsonb = opts => {
    if (!Array.isArray(opts) || opts.length < 4) return 'NULL';
    return `'${JSON.stringify({ a: opts[0], b: opts[1], c: opts[2], d: opts[3] }).replace(/'/g, "''")}'::jsonb`;
  };

  const lines = [
    `-- ${licenseType} - ${region}${month ? ' - ' + month : ''} ${year}`,
    `WITH new_exam AS (`,
    `  INSERT INTO exams (title, region, year, month, pdf_url, license_type)`,
    `  VALUES (${sqlStr(licenseType)}, ${sqlStr(region)}, ${year}, ${month ? sqlStr(month) : 'NULL'}, ${pdfUrl ? sqlStr(pdfUrl) : "''"}, '${licenseType}')`,
    `  RETURNING id`,
    `)`,
    `INSERT INTO questions (exam_id, module, question_text, options, indice_correcto, explanation, image_url)`,
    `SELECT new_exam.id, * FROM (VALUES`,
  ];

  questions.forEach((q, idx) => {
    const letter = answers[String(q.question_order)];
    const module = getModule(q.question_order, licenseType);
    const isLast = idx === questions.length - 1;
    lines.push(
      `  (${sqlStr(module)}, ${sqlStr(q.question_text)}, ${optionsToJsonb(q.options)}, ${letter ? `'${letter}'` : 'NULL'}, NULL, NULL)${isLast ? '' : ','}`
    );
  });

  lines.push(
    `) AS t(module, question_text, options, indice_correcto, explanation, image_url),`,
    `new_exam;`
  );

  return lines.join('\n');
}

// ── PASO 5: Subir directamente a Supabase ─────────────────────────────────────
async function uploadToSupabase(examMeta, questions, answers) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Faltan variables de entorno de Supabase en .env');

  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { region, year, month, pdfUrl, licenseType } = examMeta;

  // Insertar examen
  const { data: exam, error: examErr } = await sb
    .from('exams')
    .insert({
      title:        licenseType,
      region,
      year:         Number(year),
      month:        month || null,
      pdf_url:      pdfUrl || null,
      license_type: licenseType,
      is_active:    true,
    })
    .select('id')
    .single();

  if (examErr) throw new Error(`Error insertando examen: ${examErr.message}`);
  const examId = exam.id;

  // Insertar preguntas en lotes de 50
  const rows = questions.map(q => {
    const letter = answers[String(q.question_order)];
    const opts   = q.options;
    return {
      exam_id:        examId,
      license_type:   licenseType,
      module:         getModule(q.question_order, licenseType),
      question_text:  q.question_text,
      options:        opts ? { a: opts[0], b: opts[1], c: opts[2], d: opts[3] } : null,
      correct_index:  letter ? ['a','b','c','d'].indexOf(letter) : null,
      explanation:    null,
      image_url:      null,
      question_order: q.question_order,
    };
  });

  let inserted = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const { error } = await sb.from('questions').insert(rows.slice(i, i + 50));
    if (error) console.error(`  ⚠️  Lote ${Math.floor(i/50)+1}: ${error.message}`);
    else inserted += Math.min(50, rows.length - i);
  }

  return { examId, inserted };
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
async function main() {
  const args = {};
  // Flags booleanos sin valor
  const flags = new Set(['upload']);
  process.argv.slice(2).forEach((a, i, arr) => {
    if (!a.startsWith('--')) return;
    const key = a.slice(2);
    if (flags.has(key)) { args[key] = true; return; }
    args[key] = arr[i + 1];
  });

  if (!args.exam) {
    console.log(`
Uso:
  # Paso 1: extraer preguntas y convertir soluciones a JPG
  node scripts/import-exam-auto.js --exam examen.pdf --sol soluciones.pdf --region "Andalucía" --year 2026 --month "Marzo" --license PER

  # Paso 2: una vez que el agente lee las respuestas, generar y subir el SQL
  node scripts/import-exam-auto.js --exam examen.pdf --region "Andalucía" --year 2026 --month "Marzo" --license PER --answers "1c 2d 3b 4b 5a..." --upload
    `);
    process.exit(1);
  }

  const region      = args.region || 'España';
  const year        = parseInt(args.year || new Date().getFullYear());
  const month       = args.month || null;
  const licenseType = (args.license || 'PER').toUpperCase();
  const pdfUrl      = args.url || null;
  const doUpload = args.upload === true;
  const numQ        = licenseType === 'PER' ? 45 : licenseType === 'PNB' ? 27 : 40;

  const outDir  = join(__dirname, 'generated-sql');
  if (!existsSync(outDir)) mkdirSync(outDir);
  const safeReg = region.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const baseName = `${licenseType}_${safeReg}${month ? '_' + month : ''}_${year}`;

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`🚢 ${licenseType} - ${region} ${month || ''} ${year}`);
  console.log('═'.repeat(60));

  // ── MODO A: solo preparar (extraer preguntas + convertir sol a JPG) ─────────
  if (!args.answers) {
    console.log('\n📋 PASO 1: Extrayendo preguntas del examen...');
    const questions = await extractQuestions(args.exam);
    console.log(`  ✅ ${questions.length} preguntas extraídas`);

    // Guardar preguntas
    const qPath = join(outDir, baseName + '_questions.json');
    writeFileSync(qPath, JSON.stringify(questions, null, 2), 'utf8');

    // Convertir soluciones a JPG si se proporcionó
    if (args.sol) {
      console.log('\n🖼️  PASO 2: Convirtiendo PDF de soluciones a JPG...');
      try {
        const jpgPath = pdfToJpg(args.sol);
        // Copiar a carpeta accesible
        const destJpg = join(outDir, baseName + '_sol.jpg');
        const { copyFileSync } = await import('fs');
        copyFileSync(jpgPath, destJpg);
        console.log(`  ✅ JPG guardado: ${destJpg}`);
        console.log(`\n👉 Manda el archivo al agente:`);
        console.log(`   ${destJpg}`);
      } catch(e) {
        console.error(`  ❌ Error convirtiendo PDF: ${e.message}`);
      }
    }

    console.log(`\n📋 Preguntas guardadas en: ${qPath}`);
    console.log(`\n📌 Cuando tengas las respuestas ejecuta:`);
    console.log(`   node scripts/import-exam-auto.js --exam "${args.exam}" --region "${region}" --year ${year}${month ? ` --month "${month}"` : ''} --license ${licenseType} --answers "1c 2d 3b..." --upload`);
    return;
  }

  // ── MODO B: combinar preguntas + respuestas → SQL + subir ──────────────────
  console.log('\n📋 Extrayendo preguntas...');
  const questions = await extractQuestions(args.exam);
  console.log(`  ✅ ${questions.length} preguntas`);

  console.log('\n🔑 Parseando respuestas...');
  const answers = parseAnswers(args.answers);
  const withAns = Object.keys(answers).length;
  console.log(`  ✅ ${withAns} respuestas`);

  // Mostrar resumen
  const ansStr = Array.from({ length: numQ }, (_, i) => `${i+1}:${answers[String(i+1)] || '?'}`).join(' ');
  console.log(`  ${ansStr}`);

  if (doUpload) {
    console.log('\n📤 Subiendo a Supabase...');
    const { examId, inserted } = await uploadToSupabase(
      { region, year, month, pdfUrl, licenseType },
      questions, answers
    );
    console.log(`  ✅ Examen id=${examId}, ${inserted}/${questions.length} preguntas`);
  } else {
    console.log('\n💾 Generando SQL...');
    const sql = buildSQL({ region, year, month, pdfUrl, licenseType }, questions, answers);
    const sqlPath = join(outDir, baseName + '.sql');
    writeFileSync(sqlPath, sql, 'utf8');
    console.log(`  ✅ SQL guardado: ${sqlPath}`);
    console.log(`\n👉 Pégalo en: https://supabase.com/dashboard/project/lizdcgchdwoejgvsywnn/sql`);
  }

  console.log('\n🎉 COMPLETADO');
}

main().catch(err => {
  console.error(`\n❌ ERROR: ${err.message}`);
  process.exit(1);
});
