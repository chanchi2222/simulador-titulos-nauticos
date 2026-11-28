/**
 * scripts/scan-new-exams.js
 * Rastrea las webs oficiales de las 11 CC.AA. en busca de PDFs nuevos.
 * Usado por el GitHub Action semanal.
 *
 * Estrategia:
 * 1. Para cada comunidad, descarga su página oficial.
 * 2. Busca enlaces a PDFs que coincidan con el patrón de examen.
 * 3. Compara contra el log de PDFs ya procesados.
 * 4. Para los nuevos: descarga, procesa con Groq y sube a Supabase.
 */

import 'dotenv/config';
import https from 'https';
import http from 'http';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { extractTextFromUrl } from './pdf-extractor.js';
import { parseExamWithGroq } from './groq-parser.js';
import { uploadExamToSupabase } from './supabase-uploader.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SOURCES_FILE   = join(__dirname, 'exam-sources.json');
const LOG_FILE       = join(__dirname, 'processed-exams.json');
const CURRENT_YEAR   = new Date().getFullYear();

// ── Helpers ───────────────────────────────────────────────────────────────

function fetchPage(url) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https') ? https : http;
    const chunks = [];
    const req = protocol.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ExamBot/1.0)' },
      timeout: 15000,
    }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        return fetchPage(res.headers.location).then(resolve).catch(reject);
      }
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Timeout')); });
  });
}

function loadLog() {
  if (!existsSync(LOG_FILE)) return {};
  try { return JSON.parse(readFileSync(LOG_FILE, 'utf8')); }
  catch { return {}; }
}

function saveLog(log) {
  writeFileSync(LOG_FILE, JSON.stringify(log, null, 2));
}

/**
 * Extrae URLs de PDFs de un HTML que coincidan con el patrón de la comunidad.
 */
function extractPdfLinks(html, baseUrl, pattern) {
  const regex = /href=["']([^"']*\.pdf[^"']*?)["']/gi;
  const pdfPattern = new RegExp(pattern, 'i');
  const links = new Set();
  let match;

  while ((match = regex.exec(html)) !== null) {
    let href = match[1];

    // Resolver URLs relativas
    if (href.startsWith('/')) {
      const base = new URL(baseUrl);
      href = `${base.protocol}//${base.host}${href}`;
    } else if (!href.startsWith('http')) {
      href = new URL(href, baseUrl).href;
    }

    // Filtrar por patrón y año actual/anterior
    if (pdfPattern.test(href) || pdfPattern.test(html.slice(Math.max(0, match.index - 200), match.index))) {
      links.add(href);
    }
  }

  return [...links];
}

/**
 * Infiere el año del examen desde la URL o el nombre del PDF.
 */
function inferYear(url) {
  const match = url.match(/20(\d{2})/);
  return match ? parseInt('20' + match[1]) : CURRENT_YEAR;
}

/**
 * Infiere el mes del examen desde la URL.
 */
function inferMonth(url) {
  const months = {
    enero: 'enero', febrero: 'febrero', marzo: 'marzo', abril: 'abril',
    mayo: 'mayo', junio: 'junio', julio: 'julio', agosto: 'agosto',
    septiembre: 'septiembre', octubre: 'octubre', noviembre: 'noviembre', diciembre: 'diciembre',
    jan: 'enero', feb: 'febrero', mar: 'marzo', apr: 'abril',
    jun: 'junio', jul: 'julio', aug: 'agosto', sep: 'septiembre',
    oct: 'octubre', nov: 'noviembre', dec: 'diciembre',
  };
  const lower = url.toLowerCase();
  for (const [key, val] of Object.entries(months)) {
    if (lower.includes(key)) return val;
  }
  return null;
}

// ── Función principal ─────────────────────────────────────────────────────

async function main() {
  console.log('🔍 Escáner de exámenes PER — ' + new Date().toLocaleDateString('es-ES'));
  console.log('═'.repeat(60));

  const sources = JSON.parse(readFileSync(SOURCES_FILE, 'utf8')).sources;
  const log = loadLog();

  let totalNew = 0;
  let totalErrors = 0;
  const summary = [];

  for (const source of sources) {
    console.log(`\n📍 Escaneando ${source.region}...`);
    console.log(`   URL: ${source.url}`);

    try {
      // 1. Descargar la página web
      const html = await fetchPage(source.url);

      // 2. Buscar PDFs
      const pdfLinks = extractPdfLinks(html, source.url, source.pdfPattern);
      console.log(`   📄 ${pdfLinks.length} PDF(s) encontrados`);

      if (pdfLinks.length === 0) {
        summary.push({ region: source.region, status: 'sin_pdfs' });
        continue;
      }

      // 3. Procesar solo los nuevos
      for (const pdfUrl of pdfLinks) {
        if (log[pdfUrl]) {
          console.log(`   ⏭️  Ya procesado: ${pdfUrl.split('/').pop()}`);
          continue;
        }

        const year  = inferYear(pdfUrl);
        const month = inferMonth(pdfUrl);

        // Solo PDFs del año actual o anterior (evitar exámenes muy antiguos)
        if (year < CURRENT_YEAR - 2) {
          console.log(`   ⏭️  PDF antiguo (${year}), saltando.`);
          continue;
        }

        console.log(`\n   🆕 NUEVO PDF encontrado: ${pdfUrl.split('/').pop()}`);
        console.log(`      Año: ${year}${month ? ', Mes: ' + month : ''}`);

        try {
          // 4. Extraer texto
          const { text } = await extractTextFromUrl(pdfUrl);
          if (text.length < 500) {
            console.warn('      ⚠️  Poco texto extraído, puede ser un PDF escaneado');
          }

          // 5. Parsear con Groq
          const questions = await parseExamWithGroq(text, {
            region: source.region, year, month, licenseType: 'PER'
          });

          if (questions.length === 0) {
            throw new Error('Groq no extrajo preguntas');
          }

          // 6. Subir a Supabase
          const title = month
            ? `Examen PER ${source.region} ${month} ${year}`
            : `Examen PER ${source.region} ${year}`;

          const result = await uploadExamToSupabase(
            { title, region: source.region, year, month, pdfUrl, licenseType: 'PER' },
            questions
          );

          // 7. Registrar en log
          log[pdfUrl] = {
            region:     source.region,
            year,
            month,
            examId:     result.examId,
            questions:  result.questionsInserted,
            skipped:    result.skipped,
            processedAt: new Date().toISOString(),
          };
          saveLog(log);

          totalNew++;
          summary.push({
            region: source.region,
            status: result.skipped ? 'ya_existia' : 'importado',
            questions: result.questionsInserted,
            url: pdfUrl,
          });

        } catch (pdfErr) {
          console.error(`      ❌ Error procesando PDF: ${pdfErr.message}`);
          totalErrors++;
          summary.push({ region: source.region, status: 'error', error: pdfErr.message, url: pdfUrl });
        }

        // Pausa entre PDFs para no saturar las APIs
        await new Promise(r => setTimeout(r, 2000));
      }

    } catch (pageErr) {
      console.error(`   ❌ Error accediendo a ${source.region}: ${pageErr.message}`);
      totalErrors++;
      summary.push({ region: source.region, status: 'error_pagina', error: pageErr.message });
    }

    // Pausa entre comunidades
    await new Promise(r => setTimeout(r, 1000));
  }

  // ── Resumen final ─────────────────────────────────────────────────────
  console.log('\n' + '═'.repeat(60));
  console.log('📊 RESUMEN DEL ESCANEO');
  console.log('═'.repeat(60));
  console.log(`✅ Nuevos exámenes importados: ${totalNew}`);
  console.log(`❌ Errores: ${totalErrors}`);
  console.log('');
  summary.forEach(s => {
    const icon = s.status === 'importado' ? '✅' : s.status === 'error' || s.status === 'error_pagina' ? '❌' : '⏭️';
    console.log(`${icon} ${s.region}: ${s.status}${s.questions ? ` (${s.questions} preguntas)` : ''}`);
  });

  // Salir con código de error si hubo fallos (para GitHub Actions)
  if (totalErrors > 0 && totalNew === 0) process.exit(1);
}

main().catch(err => {
  console.error('Error fatal:', err);
  process.exit(1);
});
