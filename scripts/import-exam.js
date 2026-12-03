#!/usr/bin/env node
/**
 * scripts/import-exam.js
 * Script principal para importar un examen PER desde un PDF.
 *
 * USO:
 *   node scripts/import-exam.js --url "https://..." --region "Andalucía" --year 2025
 *   node scripts/import-exam.js --file "./examen.pdf" --region "Murcia" --year 2025
 *   node scripts/import-exam.js --url "https://..." --region "Galicia" --year 2025 --month "junio" --license PER
 *
 * VARIABLES DE ENTORNO NECESARIAS (en .env):
 *   GROQ_API_KEY=gsk_...            (obtener en https://console.groq.com — GRATIS)
 *   VITE_SUPABASE_URL=https://...
 *   SUPABASE_SERVICE_ROLE_KEY=eyJ...
 */

import 'dotenv/config';
import { extractTextFromUrl, extractTextFromFile, savePdfLocally } from './pdf-extractor.js';
import { parseExamWithGroq } from './groq-parser.js';
import { parseExamWithGemini } from './gemini-parser.js';
import { uploadExamToSupabase, generateSQLFile } from './supabase-uploader.js';

// Usar Gemini si está disponible (más generoso en plan gratuito), Groq como fallback
async function parseExam(text, examMeta) {
  if (process.env.GEMINI_API_KEY) {
    console.log('   📡 Usando Google Gemini Flash (gratis, sin límites estrictos)');
    return parseExamWithGemini(text, examMeta);
  }
  console.log('   📡 Usando Groq (puede ser lento en plan gratuito)');
  return parseExamWithGroq(text, examMeta);
}

// ── Parsear argumentos de línea de comandos ───────────────────────────────
function parseArgs() {
  const args = process.argv.slice(2);
  const result = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      result[args[i].slice(2)] = args[i + 1];
      i++;
    }
  }
  return result;
}

function printUsage() {
  console.log(`
Uso:
  node scripts/import-exam.js --url "URL_DEL_PDF" --region "Comunidad" --year 2025
  node scripts/import-exam.js --file "ruta/al/examen.pdf" --region "Murcia" --year 2025

Opciones:
  --url       URL del PDF del examen (usar esto o --file)
  --file      Ruta local al PDF (usar esto o --url)
  --region    Comunidad Autónoma (obligatorio)
  --year      Año del examen (obligatorio)
  --month     Mes del examen (opcional, ej: "Marzo")
  --license   Tipo de licencia: PER, PNB, PY, CY (por defecto: PER)
  --dry-run   Solo extrae y muestra las primeras 3 preguntas, no genera nada
  --upload    Sube directamente a Supabase en lugar de generar SQL
  --save-pdf  Guarda el PDF descargado en scripts/downloaded-pdfs/
  --out       Carpeta donde guardar el SQL (por defecto: scripts/generated-sql/)

Ejemplos:
  # Generar SQL para revisar antes de ejecutar (modo por defecto):
  node scripts/import-exam.js --url "https://..." --region "Andalucía" --year 2026 --month "Marzo" --license PER

  # Subir directamente a Supabase:
  node scripts/import-exam.js --url "https://..." --region "Andalucía" --year 2026 --upload

  # Solo ver las preguntas extraídas sin generar nada:
  node scripts/import-exam.js --url "https://..." --region "Galicia" --year 2025 --dry-run
  `);
}

// ── Función principal ─────────────────────────────────────────────────────
async function main() {
  const args = parseArgs();

  if (!args.url && !args.file) {
    console.error('❌ Debes proporcionar --url o --file');
    printUsage();
    process.exit(1);
  }
  if (!args.region) {
    console.error('❌ Debes proporcionar --region');
    printUsage();
    process.exit(1);
  }
  if (!args.year) {
    console.error('❌ Debes proporcionar --year');
    printUsage();
    process.exit(1);
  }

  const region      = args.region;
  const year        = parseInt(args.year);
  const monthArg    = args.month || null;
  const month       = monthArg ? monthArg.charAt(0).toUpperCase() + monthArg.slice(1) : null;
  const licenseType = (args.license || 'PER').toUpperCase();
  const isDryRun    = '--dry-run' in args || args['dry-run'] === 'true';
  const doUpload    = '--upload'  in args || args['upload']  === 'true';
  const savePdf     = '--save-pdf' in args || args['save-pdf'] === 'true';
  const outputDir   = args.out || null;

  const title = `${licenseType} - ${region} - ${month ? month + ' ' : ''}${year}`;

  console.log('\n' + '═'.repeat(60));
  console.log(`🚢 Importador de Exámenes PER — ${title}`);
  console.log('═'.repeat(60));
  if (isDryRun) console.log('⚠️  MODO DRY-RUN: No se subirá nada a Supabase\n');

  try {
    // ── PASO 1: Extraer texto del PDF ──────────────────────────────────────
    console.log('\n📋 PASO 1: Extrayendo texto del PDF...');
    let extracted;
    if (args.url) {
      extracted = await extractTextFromUrl(args.url);
      if (savePdf) {
        const filename = `${licenseType}_${region.replace(/\s/g,'_')}_${year}${month ? '_'+month : ''}.pdf`;
        savePdfLocally(extracted.buffer, filename);
      }
    } else {
      extracted = await extractTextFromFile(args.file);
    }

    if (!extracted.text || extracted.text.length < 100) {
      throw new Error('El PDF no contiene suficiente texto. ¿Es un PDF escaneado (imagen)?');
    }

    // ── PASO 2: Parsear con Groq ───────────────────────────────────────────
    console.log('\n🤖 PASO 2: Extrayendo preguntas con Groq (Llama 3)...');
    const questions = await parseExam(extracted.text, {
      region, year, month, licenseType
    });

    if (questions.length === 0) {
      throw new Error('Groq no pudo extraer ninguna pregunta del PDF. Revisa el formato.');
    }

    console.log(`\n✅ ${questions.length} preguntas extraídas:`);
    // Mostrar resumen por módulo
    const byModule = {};
    questions.forEach(q => {
      byModule[q.module] = (byModule[q.module] || 0) + 1;
    });
    Object.entries(byModule).sort((a,b) => b[1]-a[1]).forEach(([mod, count]) => {
      console.log(`   • ${mod}: ${count} preguntas`);
    });

    // Validar que tiene el número correcto para un examen PER (45 preguntas)
    const expectedCount = licenseType === 'PER' ? 45 : licenseType === 'PNB' ? 27 : 40;
    if (questions.length !== expectedCount) {
      console.warn(`\n⚠️  AVISO: Se esperaban ${expectedCount} preguntas para ${licenseType} pero se extrajeron ${questions.length}.`);
      console.warn('   Revisa manualmente antes de subir. Continúa con --dry-run primero.');
    }

    // ── DRY-RUN: Mostrar preview y salir ──────────────────────────────────
    if (isDryRun) {
      console.log('\n📋 PREVIEW (primeras 3 preguntas):');
      questions.slice(0, 3).forEach((q, i) => {
        console.log(`\n  ${i+1}. ${q.question_text}`);
        q.options.forEach((opt, j) => {
          const letter = ['a','b','c','d'][j];
          const mark = j === q.correct_index ? '✓' : ' ';
          console.log(`     ${mark} ${letter}) ${opt}`);
        });
        if (q.explanation) console.log(`     💡 ${q.explanation}`);
      });
      console.log('\n✅ Dry-run completado. Quita --dry-run para generar el SQL.');
      return;
    }

    // ── PASO 3: Generar SQL o subir a Supabase ─────────────────────────────
    if (doUpload) {
      console.log('\n📤 PASO 3: Subiendo directamente a Supabase...');
      const result = await uploadExamToSupabase(
        { title, region, year, month, pdfUrl: args.url || null, licenseType },
        questions
      );
      if (result.skipped) {
        console.log('\n⏭️  Examen ya existía en Supabase.');
      } else {
        console.log(`\n🎉 Subido correctamente (exam_id=${result.examId}, ${result.questionsInserted} preguntas)`);
      }
    } else {
      console.log('\n💾 PASO 3: Generando archivo SQL...');
      const sqlPath = generateSQLFile(
        { title, region, year, month, pdfUrl: args.url || null, licenseType },
        questions,
        outputDir
      );
      console.log(`\n🎉 SQL generado: ${sqlPath}`);
      console.log('   👉 Revísalo y ejecútalo en el SQL Editor de Supabase.');
    }

  } catch (err) {
    console.error(`\n❌ ERROR: ${err.message}`);
    if (process.env.DEBUG) console.error(err.stack);
    process.exit(1);
  }
}

main();
