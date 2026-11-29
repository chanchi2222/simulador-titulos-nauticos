/**
 * scripts/scan-new-exams.js
 * Rastrea las webs oficiales de las 11 CC.AA. en busca de PDFs nuevos.
 * Soporta dos estrategias:
 *   - single-level: los PDFs están directamente en la página principal
 *   - two-level: la página principal lista subpáginas, cada una con sus PDFs (ej: Andalucía)
 */

import 'dotenv/config';
import https from 'https';
import http from 'http';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { extractTextFromUrl } from './pdf-extractor.js';
import { parseExamWithGroq } from './groq-parser.js';
import { parseExamWithGemini } from './gemini-parser.js';
import { uploadExamToSupabase, generateSQLFile } from './supabase-uploader.js';

function parseExam(text, examMeta) {
  if (process.env.GEMINI_API_KEY) return parseExamWithGemini(text, examMeta);
  return parseExamWithGroq(text, examMeta);
}

const __dirname    = dirname(fileURLToPath(import.meta.url));
const SOURCES_FILE = join(__dirname, 'exam-sources.json');
const LOG_FILE     = join(__dirname, 'processed-exams.json');
const SQL_OUT_DIR  = join(__dirname, 'generated-sql');
const CURRENT_YEAR = new Date().getFullYear();

// Modo: 'sql' genera archivos SQL, 'upload' sube directamente a Supabase
const MODE = process.env.IMPORT_MODE || 'sql';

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
 * Extrae URLs de PDFs de un HTML que coincidan con el patrón dado.
 */
function extractPdfLinks(html, pageUrl, pattern) {
  const regex = /href="([^"]+\.pdf[^"]*)"/gi;
  const pdfPattern = new RegExp(pattern, 'i');
  const links = new Set();
  let match;
  const base = new URL(pageUrl);

  while ((match = regex.exec(html)) !== null) {
    let href = match[1];
    // Resolver URLs relativas
    if (href.startsWith('/')) {
      href = `${base.protocol}//${base.host}${href}`;
    } else if (!href.startsWith('http')) {
      href = new URL(href, pageUrl).href;
    }
    // Excluir PDFs de soluciones (SOL_) y certificados
    if (href.includes('SOL_') || href.includes('Certificado')) continue;
    // Filtrar por patrón
    if (pdfPattern.test(href)) links.add(href);
  }
  return [...links];
}

/**
 * Estrategia two-level: la página principal tiene enlaces a subpáginas,
 * cada subpágina tiene los PDFs. Usado por Andalucía.
 */
async function extractPdfLinksFromSubpages(html, source) {
  const base = new URL(source.url);
  const subpagePattern = new RegExp(source.subpagePattern, 'i');
  const allLinks = new Set();

  // Encontrar subpáginas
  const linkRegex = /href="([^"]+)"/gi;
  const subpages = new Set();
  let m;
  while ((m = linkRegex.exec(html)) !== null) {
    let href = m[1];
    if (href.startsWith('/')) href = `${base.protocol}//${base.host}${href}`;
    if (subpagePattern.test(href)) subpages.add(href);
  }

  console.log(`   📑 ${subpages.size} subpáginas de convocatorias encontradas`);

  // Solo las de los últimos 2 años para no procesar todo el histórico
  const recentSubpages = [...subpages].filter(url => {
    const yearMatch = url.match(/(\d{4})/);
    const year = yearMatch ? parseInt(yearMatch[1]) : 0;
    return year >= CURRENT_YEAR - 2;
  });

  console.log(`   📑 ${recentSubpages.length} subpáginas recientes (${CURRENT_YEAR-2}-${CURRENT_YEAR})`);

  for (const subUrl of recentSubpages) {
    try {
      const subHtml = await fetchPage(subUrl);
      const pdfs = extractPdfLinks(subHtml, subUrl, source.pdfPattern);
      pdfs.forEach(p => allLinks.add(p));
      await new Promise(r => setTimeout(r, 500)); // pausa entre peticiones
    } catch (e) {
      console.warn(`   ⚠️ No se pudo acceder a subpágina: ${subUrl}`);
    }
  }

  return [...allLinks];
}


/**
 * Infiere el año del examen desde la URL o el nombre del PDF.
 */
function inferYear(url) {
  const match = url.match(/20(\d{2})/);
  return match ? parseInt('20' + match[1]) : CURRENT_YEAR;
}

/**
 * Infiere la convocatoria (mes o número) desde la URL.
 */
function inferMonth(url) {
  // Patrón Andalucía: 2026_3-C → convocatoria 3
  const convMatch = url.match(/_(\d+)-C_/);
  if (convMatch) return `convocatoria-${convMatch[1]}`;

  const months = {
    enero:'enero', febrero:'febrero', marzo:'marzo', abril:'abril',
    mayo:'mayo', junio:'junio', julio:'julio', agosto:'agosto',
    septiembre:'septiembre', octubre:'octubre', noviembre:'noviembre', diciembre:'diciembre',
    jan:'enero', feb:'febrero', mar:'marzo', jun:'junio',
    jul:'julio', sep:'septiembre', oct:'octubre', nov:'noviembre', dec:'diciembre',
  };
  const lower = url.toLowerCase();
  for (const [key, val] of Object.entries(months)) {
    if (lower.includes(key)) return val;
  }
  return null;
}

/**
 * Detecta el tipo de licencia desde la URL del PDF.
 */
function inferLicenseType(url) {
  if (/_PNB_/.test(url)) return 'PNB';
  if (/_PER_/.test(url)) return 'PER';
  if (/_PY_/.test(url))  return 'PY';
  if (/_CY_/.test(url))  return 'CY';
  return 'PER'; // fallback
}

// ── Función principal ─────────────────────────────────────────────────────

async function main() {
  console.log('🔍 Escáner de exámenes náuticos — ' + new Date().toLocaleDateString('es-ES'));
  console.log('═'.repeat(60));

  const sources = JSON.parse(readFileSync(SOURCES_FILE, 'utf8')).sources;
  const log = loadLog();

  let totalNew = 0;
  let totalErrors = 0;
  const summary = [];

  for (const source of sources) {
    console.log(`\n📍 Escaneando ${source.region}...`);

    try {
      // 1. Descargar la página principal
      const html = await fetchPage(source.url);

      // 2. Buscar PDFs según la estrategia de cada comunidad
      let pdfLinks = [];
      if (source.strategy === 'two-level') {
        pdfLinks = await extractPdfLinksFromSubpages(html, source);
      } else {
        pdfLinks = extractPdfLinks(html, source.url, source.pdfPattern);
      }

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

        const year        = inferYear(pdfUrl);
        const month       = inferMonth(pdfUrl);
        const licenseType = inferLicenseType(pdfUrl);

        // Solo PDFs del año actual o dos anteriores
        if (year < CURRENT_YEAR - 2) {
          console.log(`   ⏭️  PDF antiguo (${year}), saltando.`);
          continue;
        }

        console.log(`\n   🆕 NUEVO: ${pdfUrl.split('/').pop()} (${licenseType} ${year})`);

        try {
          // 4. Extraer texto del PDF
          const { text } = await extractTextFromUrl(pdfUrl);
          if (text.length < 300) {
            throw new Error('Poco texto extraído — PDF puede ser una imagen escaneada');
          }

          // 5. Parsear con Groq
          const questions = await parseExam(text, {
            region: source.region, year, month, licenseType
          });

          if (questions.length === 0) {
            throw new Error('Groq no extrajo preguntas del PDF');
          }

          // 6. Generar SQL o subir a Supabase
          const title = licenseType; // igual que inserts.sql: title = 'PER', 'PNB'...

          let result;
          if (MODE === 'upload') {
            result = await uploadExamToSupabase(
              { title, region: source.region, year, month, pdfUrl, licenseType },
              questions
            );
          } else {
            const sqlPath = generateSQLFile(
              { title, region: source.region, year, month, pdfUrl, licenseType },
              questions,
              SQL_OUT_DIR
            );
            result = { examId: null, questionsInserted: questions.length, skipped: false };
            console.log(`      💾 SQL → ${sqlPath}`);
          }

          // 7. Registrar en log para no reprocesar
          log[pdfUrl] = {
            region:      source.region,
            licenseType,
            year,
            month,
            examId:      result.examId,
            questions:   result.questionsInserted,
            skipped:     result.skipped,
            processedAt: new Date().toISOString(),
          };
          saveLog(log);

          totalNew++;
          summary.push({
            region: source.region,
            status: result.skipped ? 'ya_existia' : 'importado',
            questions: result.questionsInserted,
            licenseType,
            url: pdfUrl,
          });

        } catch (pdfErr) {
          console.error(`      ❌ Error: ${pdfErr.message}`);
          totalErrors++;
          summary.push({ region: source.region, status: 'error', error: pdfErr.message });
        }

        // Pausa para no saturar las APIs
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
  console.log('📊 RESUMEN');
  console.log('═'.repeat(60));
  console.log(`✅ Nuevos exámenes importados: ${totalNew}`);
  console.log(`❌ Errores: ${totalErrors}`);
  summary.forEach(s => {
    const icon = s.status === 'importado' ? '✅' : s.status.includes('error') ? '❌' : '⏭️';
    const info = s.questions ? ` (${s.questions} preguntas)` : s.error ? `: ${s.error}` : '';
    console.log(`${icon} ${s.region}${s.licenseType ? ' '+s.licenseType : ''}: ${s.status}${info}`);
  });

  if (totalErrors > 0 && totalNew === 0) process.exit(1);
}

main().catch(err => {
  console.error('Error fatal:', err);
  process.exit(1);
});
