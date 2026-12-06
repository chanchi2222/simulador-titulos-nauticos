/**
 * scripts/exam-agent/agent.js
 * Agente autónomo de importación de exámenes náuticos.
 *
 * Usa OpenRouter (modelo auto, contexto 2M, gratis) para:
 *   - Consultar Supabase y detectar exámenes que faltan
 *   - Buscar y descargar PDFs de las webs oficiales
 *   - Extraer preguntas de los PDFs
 *   - Generar el SQL final
 *
 * El agente pide ayuda humana solo para leer las burbujas (JPG de soluciones).
 *
 * USO:
 *   node scripts/exam-agent/agent.js                        # buscar todo
 *   node scripts/exam-agent/agent.js --region "Andalucía"   # solo una CC.AA.
 *   node scripts/exam-agent/agent.js --resume               # continuar sesión anterior
 */

import 'dotenv/config';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname  = dirname(fileURLToPath(import.meta.url));
const STATE_FILE = join(__dirname, 'session.json');
const PDFTOPPM   = 'C:\\poppler\\Library\\bin\\pdftoppm.exe';

const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || '';

const MODEL = 'openrouter/auto'; // 2M contexto, visión, gratis

// ── URLs oficiales por CC.AA. ─────────────────────────────────────────────────
const SOURCES = {
  'Andalucía': {
    url: 'https://www.juntadeandalucia.es/organismos/culturapatrimoniohistoricoydeporte/areas/deporte/formacion-investigacion-innovacion/titulaciones-nauticas/paginas/cuestionarios-examenes.html',
    subpagePattern: 'pruebas-nauticas-(cuestionarios|tests)-soluciones',
    pdfPattern: '_PER_|_PNB_|_PY_|_CY_',
    excludePattern: '_SOL_',
    solPattern: '_SOL_',
    baseUrl: 'https://www.juntadeandalucia.es',
  },
  'Murcia': {
    url: 'https://www.carm.es/web/pagina?IDCONTENIDO=47&IDTIPO=140',
    pdfPattern: 'per|pnb|nautic|examen',
    baseUrl: 'https://www.carm.es',
  },
  'Galicia': {
    url: 'https://deporte.xunta.gal/gl/actividade-fisica-e-deporte/titulacions-deportivas/titulacions-nauticas-de-recreo',
    pdfPattern: 'per|pnb|nautic|exame',
    baseUrl: 'https://deporte.xunta.gal',
  },
  'Cataluña': {
    url: 'https://esport.gencat.cat/ca/arees_dactuacio/activitats_esportives_de_la_naturalesa/esports_nautics/titols_nautics_despai_de_lleure/',
    pdfPattern: 'per|pnb|nautic|examen',
    baseUrl: 'https://esport.gencat.cat',
  },
  'Comunidad Valenciana': {
    url: 'https://www.gva.es/es/inicio/procedimientos?id_proc=1413',
    pdfPattern: 'per|pnb|nautic',
    baseUrl: 'https://www.gva.es',
  },
  'Islas Canarias': {
    url: 'https://www.gobiernodecanarias.org/deportes/tema/titulaciones-deportivas/titulaciones-nautico-deportivas/',
    pdfPattern: 'per|pnb|nautic',
    baseUrl: 'https://www.gobiernodecanarias.org',
  },
  'Madrid': {
    url: 'https://www.comunidad.madrid/servicios/deporte/titulos-nauticos',
    pdfPattern: 'per|pnb|examen',
    baseUrl: 'https://www.comunidad.madrid',
  },
  'País Vasco': {
    url: 'https://www.euskadi.eus/titulos-nauticos/web01-a2kirol/es/',
    pdfPattern: 'per|pnb|examen|nautic',
    baseUrl: 'https://www.euskadi.eus',
  },
  'Islas Baleares': {
    url: 'https://www.caib.es/govern/sac/visor_proc.do?codi=1697793&lang=ca',
    pdfPattern: 'per|pnb|examen',
    baseUrl: 'https://www.caib.es',
  },
  'Cantabria': {
    url: 'https://www.cantabria.es/web/direccion-general-de-turismo/titulos-nauticos',
    pdfPattern: 'per|pnb|examen',
    baseUrl: 'https://www.cantabria.es',
  },
  'Asturias': {
    url: 'https://www.asturias.es/portal/site/webasturias/menuitem.4b158ea14f4c78f0dc54a210bb30a0a0/',
    pdfPattern: 'per|pnb|examen',
    baseUrl: 'https://www.asturias.es',
  },
};

// ── Deduplicación por clave lógica (region+año+licencia+convocatoria) ─────────
// Los meses de una misma convocatoria varían entre años (Oct 2024 vs Nov 2026).
// Agrupamos: Mar/Abr=conv1, Jun/Jul=conv2, Oct/Nov=conv3
function convNum(month) {
  const m = (month || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if (/marzo|abril|mar|abr/.test(m)) return 1;
  if (/junio|julio|jun|jul/.test(m)) return 2;
  if (/octubre|noviembre|oct|nov/.test(m)) return 3;
  return 0;
}

function getModuleByPosition(qNum, licenseType = 'PER') {
  if (licenseType === 'PER') {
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
  if (licenseType === 'PNB') {
    // PNB: 27 preguntas — igual que PER hasta la P27
    if (qNum <= 4)  return 'Nomenclatura náutica';
    if (qNum <= 6)  return 'Elementos de amarre y fondeo';
    if (qNum <= 10) return 'Seguridad';
    if (qNum <= 12) return 'Legislación';
    if (qNum <= 17) return 'Balizamiento';
    return 'Reglamento (RIPA)'; // P18-27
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


function getSupabase() {
  return createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );
}

// ── Llamada a OpenRouter ──────────────────────────────────────────────────────
async function callOpenRouter(messages, options = {}) {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://nauticarecreoespana.es',
      'X-Title': 'Náutica Recreo España - Exam Agent',
    },
    body: JSON.stringify({
      model: options.model || MODEL,
      messages,
      max_tokens: options.maxTokens || 4000,
      temperature: options.temperature ?? 0.1,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenRouter error ${response.status}: ${err}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('OpenRouter devolvió respuesta vacía');
  return content;
}

// ── Paso 1: Obtener exámenes existentes en Supabase ───────────────────────────
async function getExistingExams() {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('exams')
    .select('id, title, region, year, month, license_type')
    .eq('is_active', true);

  if (error) throw new Error(`Error Supabase: ${error.message}`);
  return data || [];
}

// ── Paso 2: Buscar PDFs nuevos en web oficial ─────────────────────────────────
async function fetchPage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NauticaBot/1.0)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return await res.text();
}

function extractPdfLinks(html, source, baseUrl) {
  const pdfPattern = new RegExp(source.pdfPattern, 'i');
  const excludePattern = source.excludePattern ? new RegExp(source.excludePattern, 'i') : null;
  const links = new Set();

  const regex = /href="([^"]+\.pdf[^"]*)"/gi;
  let match;
  const base = new URL(baseUrl);

  while ((match = regex.exec(html)) !== null) {
    let href = match[1];
    if (href.startsWith('/'))  href = `${base.protocol}//${base.host}${href}`;
    else if (!href.startsWith('http')) href = new URL(href, baseUrl).href;

    if (excludePattern && excludePattern.test(href)) continue;
    if (pdfPattern.test(href)) links.add(href);
  }

  return [...links];
}

async function findNewPdfs(region, existingExams) {
  const source = SOURCES[region];
  if (!source) return { pdfs: [], subpageUrl: null };

  console.log(`  🔍 Buscando en ${region}...`);
  let html;
  try { html = await fetchPage(source.url); }
  catch (e) { console.log(`  ⚠️  No se pudo acceder: ${e.message}`); return { pdfs: [], subpageUrl: null }; }

  let pdfLinks = [];
  let lastSubpageUrl = null;

  // Estrategia two-level (Andalucía)
  if (source.subpagePattern) {
    const subPattern = new RegExp(source.subpagePattern, 'i');
    const allLinks = [...html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
    const subpages = allLinks
      .filter(l => subPattern.test(l))
      .map(l => l.startsWith('/') ? `${new URL(source.url).protocol}//${new URL(source.url).host}${l}` : l)
      .filter(l => {
        const year = l.match(/20(\d{2})/)?.[0];
        return !year || parseInt(year) >= new Date().getFullYear() - 2;
      });

    for (const sub of [...new Set(subpages)].slice(0, 10)) {
      try {
        const subHtml = await fetchPage(sub);
        const pdfs = extractPdfLinks(subHtml, source, source.baseUrl);
        if (pdfs.length > 0) lastSubpageUrl = sub;
        pdfs.forEach(p => pdfLinks.push(p));
        await new Promise(r => setTimeout(r, 300));
      } catch {}
    }
  } else {
    pdfLinks = extractPdfLinks(html, source, source.baseUrl);
  }

  // ── Deduplicación por clave lógica (region+año+licencia+convocatoria) ──────
  // NO comparamos URLs porque los exámenes existentes están en Supabase Storage
  // con URLs distintas a las de la web oficial.
  const existingKeys = new Set(
    existingExams.map(e => {
      const l = (e.license_type || 'PER').toUpperCase();
      return `${e.year}|${convNum(e.month)}|${l}`;
    })
  );

  const newPdfs = pdfLinks
    // Excluir PDFs de soluciones (pueden llamarse _SOL_ o -SOL_)
    .filter(url => !/[-_]SOL[-_]/i.test(url))
    // Excluir documentos administrativos (anulaciones, actas, tribunales...)
    .filter(url => !/anulacion|tribunal|acta|resolucion|correccion|calificacion/i.test(url))
    // Solo modelo A (evitar B, C, Reducido)
    .filter(url => !/_modelo_[^Aa]/i.test(url) && !/_modelo_B/i.test(url) && !/_Reducido/i.test(url))
    .filter(url => {
      const year = url.match(/20(\d{2})/)?.[0];
      return !year || parseInt(year) >= new Date().getFullYear() - 2;
    })
    // Filtrar los que YA existen por clave lógica (año+convocatoria+licencia)
    .filter(url => {
      const meta = inferMeta(url, region);
      const key = `${meta.year}|${convNum(meta.month)}|${meta.licenseType.toUpperCase()}`;
      if (existingKeys.has(key)) return false;
      return true;
    });

  // Deduplicar PDFs del mismo examen
  const seenKeys = new Set();
  const uniquePdfs = newPdfs.filter(url => {
    const meta = inferMeta(url, region);
    const key = `${meta.year}|${convNum(meta.month)}|${meta.licenseType}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    return true;
  });

  console.log(`  📄 ${pdfLinks.length} PDFs encontrados, ${uniquePdfs.length} realmente nuevos`);
  return { pdfs: uniquePdfs, subpageUrl: lastSubpageUrl };
}

// ── Paso 3: Descargar PDF ─────────────────────────────────────────────────────
async function downloadPdf(url, destPath) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/pdf,*/*',
      'Referer': new URL(url).origin + '/',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(destPath, buffer);
  return buffer.length;
}

// ── Paso 4: Extraer preguntas con OpenRouter ──────────────────────────────────
// ── Normalizar texto de PDF antes de enviarlo a la IA ────────────────────────
// Las preguntas de carta de navegación tienen las horas partidas en líneas:
//   "HRB = 03\nh\n 30\nm"  ->  "HRB = 03 h 30 m"
function normalizePdfText(text) {
  return text
    // Unir "h" y "m" de horas partidas (PDF usa superíndices)
    .replace(/\n+\s*h\s*\n+/g, ' h ')
    .replace(/\n+\s*m\s*\n+/g, ' m ')
    // Colapsar espacios múltiples
    .replace(/[ \t]{2,}/g, ' ')
    // Colapsar líneas vacías con espacios
    .replace(/\n[ \t]*\n+/g, '\n')
    .trim();
}

async function extractQuestionsWithAI(pdfText, examMeta, model = MODEL) {
  const { region, licenseType, year, month } = examMeta;
  const expectedCount = licenseType === 'PER' ? 45 : licenseType === 'PNB' ? 27 : 40;

  // Normalizar texto para que las horas partidas se lean bien
  const normalizedText = normalizePdfText(pdfText);

  const prompt = `Eres un experto en exámenes náuticos españoles. 
Extrae TODAS las preguntas de este examen oficial ${licenseType} de ${region} ${month || ''} ${year}.

REGLA CRÍTICA: El examen tiene EXACTAMENTE ${expectedCount} preguntas (del 1 al ${expectedCount}). NO omitas ninguna, especialmente las últimas (carta de navegación).

REGLAS:
1. Extrae TODAS las preguntas numeradas del 1 al ${expectedCount}, sin saltarte ninguna
2. Las opciones son siempre 4: a, b, c, d
3. correct_index: 0=a, 1=b, 2=c, 3=d (pon null)
4. module debe ser UNO de: "Nomenclatura náutica" | "Elementos de amarre y fondeo" | "Seguridad" | "Legislación" | "Balizamiento" | "Reglamento (RIPA)" | "Maniobra" | "Emergencias en el mar" | "Meteorología" | "Teoría de la navegación" | "Carta de navegación"
5. Responde SOLO con un array JSON válido y completo

FORMATO DE CADA PREGUNTA:
{"question_order":1,"question_text":"texto completo","options":["A","B","C","D"],"correct_index":null,"module":"Balizamiento"}

TEXTO DEL EXAMEN:
${normalizedText.slice(0, 60000)}

Responde SOLO con el array JSON:`;

  const content = await callOpenRouter([
    { role: 'user', content: prompt }
  ], { maxTokens: 12000, model });

  // Parsear JSON
  let questions = [];
  try {
    const clean = content.replace(/^```json?\n?/, '').replace(/\n?```$/, '').trim();
    questions = JSON.parse(clean);
  } catch {
    const match = content.match(/\[[\s\S]+\]/);
    if (match) {
      try { questions = JSON.parse(match[0]); } catch {}
    }
  }

  questions = questions.filter(q => q.question_text && Array.isArray(q.options) && q.options.length === 4);

  // ── Fallback con regex para preguntas que la IA no capturó ────────────────
  const foundOrders = new Set(questions.map(q => q.question_order));
  const missing = [];
  for (let i = 1; i <= expectedCount; i++) if (!foundOrders.has(i)) missing.push(i);

  if (missing.length > 0) {
    console.log(`  ⚠️  Faltan ${missing.length} preguntas (${missing.join(', ')}), extrayendo con regex...`);
    const regexQuestions = extractQuestionsWithRegex(normalizedText, expectedCount);
    for (const rq of regexQuestions) {
      if (missing.includes(rq.question_order)) {
        questions.push(rq);
        console.log(`     ✓ Recuperada P${rq.question_order} con regex`);
      }
    }
    questions.sort((a, b) => a.question_order - b.question_order);
  }

  return questions;
}

// ── Fallback: extraer preguntas con regex (sin IA) ───────────────────────────
function extractQuestionsWithRegex(text, expectedCount = 45) {
  const questions = [];
  // Buscar cada pregunta por número: "43. <texto>" hasta el siguiente número o final
  for (let n = 1; n <= expectedCount; n++) {
    const startRe = new RegExp(`(?:^|\\n)\\s*${n}\\.\\s+`, 'g');
    const startMatch = startRe.exec(text);
    if (!startMatch) continue;

    const startPos = startMatch.index + startMatch[0].length;

    // Buscar el siguiente número de pregunta
    const nextRe = /(?:^|\n)\s*(\d+)\.\s+/g;
    nextRe.lastIndex = startPos;
    let endPos = text.length;
    let m;
    while ((m = nextRe.exec(text)) !== null) {
      const nextNum = parseInt(m[1]);
      if (nextNum === n + 1) { endPos = m.index; break; }
    }

    const block = text.slice(startPos, endPos).trim();
    if (!block) continue;

    // Extraer las 4 opciones
    const optRe = /(?:^|\n)\s*([abcd])\)\s*([\s\S]*?)(?=(?:\n\s*[abcd]\))|$)/g;
    const options = [];
    let om;
    while ((om = optRe.exec(block)) !== null) {
      options.push(om[2].trim().replace(/\s+/g, ' '));
    }
    if (options.length !== 4) continue;

    // Texto de la pregunta = todo antes de la primera opción
    const firstOptIdx = block.search(/(?:^|\n)\s*a\)/);
    const questionText = firstOptIdx > 0
      ? block.slice(0, firstOptIdx).trim().replace(/\s+/g, ' ')
      : block.split(/\n\s*a\)/)[0].trim().replace(/\s+/g, ' ');

    if (!questionText) continue;

    questions.push({
      question_order: n,
      question_text: questionText,
      options,
      correct_index: null,
      module: null,
    });
  }

  return questions;
}

// ── Paso 5: Convertir PDF de soluciones a JPG ─────────────────────────────────
function solPdfToJpg(pdfPath, outPath) {
  const safePdf = pdfPath.replace(/\//g, '\\');
  const safeOut = outPath.replace(/\//g, '\\').replace(/\.jpg$/, '');
  execSync(`"${PDFTOPPM}" -jpeg -r 200 -f 1 -l 1 "${safePdf}" "${safeOut}"`);
  const jpg = outPath.replace(/\.jpg$/, '') + '-1.jpg';
  if (!existsSync(jpg)) throw new Error('pdftoppm no generó el JPG');
  return jpg;
}

// ── Paso 6: Inferir metadatos desde la URL ────────────────────────────────────
// Mapa convocatoria número → mes para Andalucía (3 conv/año)
const ANDALUCIA_CONV = { '1': 'Marzo', '2': 'Junio', '3': 'Noviembre' };

function inferMeta(url, region) {
  const yearMatch = url.match(/20(\d{2})/);
  const year = yearMatch ? parseInt('20' + yearMatch[1]) : new Date().getFullYear();

  // Detectar mes por nombre en la URL
  const meses = {
    enero:'Enero', febrero:'Febrero', marzo:'Marzo', abril:'Abril',
    mayo:'Mayo', junio:'Junio', julio:'Julio', agosto:'Agosto',
    septiembre:'Septiembre', octubre:'Octubre', noviembre:'Noviembre', diciembre:'Diciembre'
  };
  let month = null;
  for (const [name, cap] of Object.entries(meses)) {
    if (url.toLowerCase().includes(name)) { month = cap; break; }
  }

  // Patrón Andalucía: 2026_3-C → convocatoria 3 → mes real
  if (!month) {
    const convMatch = url.match(/(\d{4})_(\d+)-C_/i);
    if (convMatch) {
      const convNum = convMatch[2];
      month = ANDALUCIA_CONV[convNum] || `Convocatoria ${convNum}`;
    }
  }

  let licenseType = 'PER';
  if (/_PNB_/i.test(url))                        licenseType = 'PNB';
  else if (/_PY_/i.test(url))                    licenseType = 'PY';
  else if (/_CY_/i.test(url))                    licenseType = 'CY';
  else if (/[_-]pnb[_-]/i.test(url))             licenseType = 'PNB';
  else if (/patron.*yate|[_-]py[_-]/i.test(url)) licenseType = 'PY';
  else if (/capitan|[_-]cy[_-]/i.test(url))      licenseType = 'CY';

  return { region, year, month, licenseType };
}

// ── Paso 7: Subir a Supabase ──────────────────────────────────────────────────
// ── Subir PDF al Storage de Supabase ─────────────────────────────────────────
async function uploadPdfToStorage(localPath, storagePath) {
  const sb = getSupabase();
  const fileBuffer = readFileSync(localPath);

  const { error } = await sb.storage
    .from('exams')
    .upload(storagePath, fileBuffer, {
      contentType: 'application/pdf',
      upsert: true,
    });

  if (error) throw new Error(`Storage error: ${error.message}`);

  const { data } = sb.storage.from('exams').getPublicUrl(storagePath);
  return data.publicUrl;
}

async function uploadExam(examMeta, questions, answers) {
  const sb = getSupabase();
  const { region, year, month, licenseType, pdfUrl, solPdfUrl } = examMeta;

  // Título completo con año igual que los exámenes ya existentes
  const fullTitle = `${licenseType} - ${region} - ${month ? month + ' ' + year : year}`;

  // Comprobar si ya existe
  const { data: existing } = await sb.from('exams')
    .select('id').eq('title', fullTitle).eq('region', region).eq('year', year)
    .maybeSingle();
  if (existing) return { skipped: true, examId: existing.id };

  const { data: exam, error } = await sb.from('exams').insert({
    title: fullTitle, region, year: Number(year),
    month: month || null,
    pdf_url:       pdfUrl     || null,   // PDF del examen (preguntas)
    solutions_url: solPdfUrl  || null,   // PDF de soluciones (plantilla respuestas)
    license_type: licenseType, is_active: true,
  }).select('id').single();

  if (error) throw new Error(`Error examen: ${error.message}`);

  const rows = questions.map(q => {
    const letter = answers?.[String(q.question_order)];
    const opts = q.options;
    return {
      exam_id: exam.id, license_type: licenseType,
      // Módulo siempre por posición oficial (más fiable que lo que devuelve la IA)
      module: getModuleByPosition(q.question_order, licenseType),
      question_text: q.question_text,
      options: opts ? { a: opts[0], b: opts[1], c: opts[2], d: opts[3] } : null,
      correct_index: letter ? ['a','b','c','d'].indexOf(letter) : (q.correct_index ?? null),
      explanation: null, image_url: null,
      question_order: q.question_order,
    };
  });

  let inserted = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const { error: qErr } = await sb.from('questions').insert(rows.slice(i, i + 50));
    if (!qErr) inserted += Math.min(50, rows.length - i);
  }

  return { skipped: false, examId: exam.id, inserted };
}

// ── Gestión de sesión (para continuar si se interrumpe) ───────────────────────
function loadSession() {
  if (!existsSync(STATE_FILE)) return { processed: [], pending: [], answers: {} };
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); } catch { return { processed: [], pending: [], answers: {} }; }
}

function saveSession(session) {
  writeFileSync(STATE_FILE, JSON.stringify(session, null, 2), 'utf8');
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
export async function runAgent(options = {}) {
  const { regionFilter, resume = false, answersInput = {}, max = Infinity } = options;
  const tmpDir = join(__dirname, '..', 'tmp_agent');
  if (!existsSync(tmpDir)) mkdirSync(tmpDir, { recursive: true });

  console.log('\n' + '═'.repeat(60));
  console.log('🤖 AGENTE DE IMPORTACIÓN DE EXÁMENES');
  console.log('═'.repeat(60));

  // 1. Cargar/iniciar sesión
  let session = resume ? loadSession() : { processed: [], pending: [], answers: {}, jpgsToRead: [] };
  Object.assign(session.answers, answersInput);

  // 2. Obtener exámenes existentes
  console.log('\n📊 Consultando Supabase...');
  const existing = await getExistingExams();
  console.log(`  ✅ ${existing.length} exámenes ya en la BD`);

  // 3. Buscar PDFs nuevos en las webs oficiales
  // Normalizar nombre de región (sin tildes ni mayúsculas)
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const regions = regionFilter
    ? Object.keys(SOURCES).filter(r => normalize(r).includes(normalize(regionFilter)))
    : Object.keys(SOURCES);

  console.log(`  🗺️  Regiones: ${regions.join(', ')}`);
  const newPdfs = []; // { url, region, solUrl? }

  if (!resume || session.pending.length === 0) {
    for (const region of regions) {
      const { pdfs, subpageUrl } = await findNewPdfs(region, existing);
      pdfs.forEach(url => {
        const meta = inferMeta(url, region);
        // URL del PDF de soluciones (mismo nombre con SOL en vez de C)
        const solUrl = url.replace(/_C_/g, '_SOL_').replace(/-C_/g, '-SOL_');
        // URL de la página web oficial (para el botón "Ver PDF oficial")
        const pageUrl = subpageUrl || SOURCES[region]?.url || null;
        newPdfs.push({ url, solUrl: solUrl !== url ? solUrl : null, pageUrl, ...meta });
      });
      await new Promise(r => setTimeout(r, 500));
    }
    session.pending = newPdfs;
    saveSession(session);
  }

  console.log(`\n📋 ${session.pending.length} exámenes nuevos encontrados`);

  if (session.pending.length === 0) {
    console.log('✅ No hay exámenes nuevos. ¡Todo al día!');
    return { done: true, uploaded: 0 };
  }

  // 4. Procesar cada examen pendiente
  const jpgsToRead = [];
  let uploaded = 0;

  for (const item of session.pending.slice(0, max)) {
    if (session.processed.includes(item.url)) continue;

    console.log(`\n🚢 ${item.licenseType} - ${item.region} ${item.month || ''} ${item.year}`);
    console.log(`   ${item.url}`);

    try {
      // Usar preguntas ya extraídas si existen en sesión
      let questions = session.questions?.[item.url];
      let examFilePath = null;

      if (!questions) {
        // Descargar PDF del examen
        examFilePath = join(tmpDir, `exam_${Date.now()}.pdf`);
        console.log('  📥 Descargando examen...');
        const size = await downloadPdf(item.url, examFilePath);
        console.log(`  ✅ ${(size/1024).toFixed(0)} KB`);

        // Extraer texto del PDF
        const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js');
        const { text } = await pdfParse(readFileSync(examFilePath));

        // Extraer preguntas con OpenRouter — hasta 3 intentos con modelos distintos
        const models = ['openrouter/auto', 'deepseek/deepseek-v4.1-flash', 'google/gemma-3-12b-it'];
        console.log('  🤖 Extrayendo preguntas con OpenRouter...');
        for (const model of models) {
          try {
            questions = await extractQuestionsWithAI(text, item, model);
            if (questions.length > 0) break;
            console.log(`  ⚠️  ${model}: 0 preguntas, reintentando...`);
          } catch(e) {
            console.log(`  ⚠️  ${model}: ${e.message}, reintentando...`);
          }
        }
        console.log(`  ✅ ${questions.length} preguntas extraídas`);

        // Guardar preguntas en sesión para no re-extraer
        if (!session.questions) session.questions = {};
        session.questions[item.url] = questions;
        saveSession(session);
      } else {
        console.log(`  ✅ ${questions.length} preguntas (cargadas de sesión)`);
      }

      if (questions.length === 0) {
        console.log('  ⚠️  Sin preguntas, saltando...');
        continue;
      }

      // Buscar/descargar soluciones si existen
      let answers = null;
      if (session.answers[item.url]) {
        answers = parseAnswers(session.answers[item.url]);
        console.log(`  ✅ Respuestas disponibles: ${Object.keys(answers).length}`);
      } else if (item.solUrl) {
        try {
          const solFile = join(tmpDir, `sol_${Date.now()}.pdf`);
          await downloadPdf(item.solUrl, solFile);
          const jpgOut = join(tmpDir, `sol_${Date.now()}.jpg`);
          const jpgPath = solPdfToJpg(solFile, jpgOut);
          jpgsToRead.push({ jpg: jpgPath, url: item.url, meta: item });
          console.log(`  📸 JPG de soluciones generado: ${jpgPath}`);
          console.log(`  ⏳ Esperando lectura de burbujas...`);
        } catch (e) {
          console.log(`  ⚠️  Sin soluciones: ${e.message}`);
        }
      }

      // Si tenemos respuestas, subir. Si no, guardar para después
      if (answers || !item.solUrl) {

        // Subir PDFs al Storage de Supabase
        let storagePdfUrl  = item.url;
        let storageSolUrl  = item.solUrl;
        const safeRegion   = item.region.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
        const baseName     = `${item.licenseType}_${safeRegion}_${item.month || item.year}_${item.year}`;

        // Subir PDF del examen al Storage (reusar archivo ya descargado)
        try {
          if (!examFilePath) {
            examFilePath = join(tmpDir, `exam_storage_${Date.now()}.pdf`);
            await downloadPdf(item.url, examFilePath);
          }
          storagePdfUrl = await uploadPdfToStorage(examFilePath, `${safeRegion}/${baseName}_examen.pdf`);
          console.log(`  ☁️  PDF examen → Storage OK`);
        } catch(e) {
          console.log(`  ⚠️  PDF examen no subido al Storage: ${e.message}`);
        }

        if (item.solUrl) {
          try {
            const solFile2 = join(tmpDir, `sol_upload_${Date.now()}.pdf`);
            await downloadPdf(item.solUrl, solFile2);
            storageSolUrl = await uploadPdfToStorage(solFile2, `${safeRegion}/${baseName}_soluciones.pdf`);
            console.log(`  ☁️  PDF soluciones → Storage OK`);
          } catch(e) {
            console.log(`  ⚠️  PDF soluciones no subido al Storage: ${e.message}`);
          }
        }

        const result = await uploadExam(
          { ...item, pdfUrl: storagePdfUrl, solPdfUrl: storageSolUrl },
          questions,
          answers
        );
        if (result.skipped) {
          console.log(`  ⏭️  Ya existía (id=${result.examId})`);
        } else {
          console.log(`  ✅ Subido: id=${result.examId}, ${result.inserted} preguntas`);
          uploaded++;
        }
        session.processed.push(item.url);
        saveSession(session);
      } else {
        // Guardar preguntas extraídas para cuando lleguen las respuestas
        const qFile = join(tmpDir, `questions_${Date.now()}.json`);
        writeFileSync(qFile, JSON.stringify({ item, questions }), 'utf8');
        console.log(`  💾 Preguntas guardadas, esperando respuestas`);
      }

    } catch (err) {
      console.error(`  ❌ Error: ${err.message}`);
    }

    await new Promise(r => setTimeout(r, 1000));
  }

  // 5. Informe final
  console.log('\n' + '═'.repeat(60));
  console.log('📊 RESUMEN');
  console.log('═'.repeat(60));
  console.log(`✅ Exámenes subidos: ${uploaded}`);

  if (jpgsToRead.length > 0) {
    console.log(`\n📸 ${jpgsToRead.length} hojas de soluciones esperando lectura:`);
    jpgsToRead.forEach(j => {
      console.log(`  → ${j.jpg}`);
      console.log(`    Para: ${j.meta.licenseType} ${j.meta.region} ${j.meta.month || ''} ${j.meta.year}`);
    });
    console.log('\n👉 Manda los JPGs al agente para que lea las burbujas.');
    console.log('   Luego ejecuta con --resume y --answers para completar.');
  }

  return { done: jpgsToRead.length === 0, uploaded, jpgsToRead };
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function parseAnswers(str) {
  const answers = {};
  str.match(/(\d+)\s*:?\s*([abcd])/gi)?.forEach(m => {
    const match = m.match(/(\d+)\s*:?\s*([abcd])/i);
    if (match) answers[match[1]] = match[2].toLowerCase();
  });
  if (Object.keys(answers).length === 0) {
    str.trim().split(/\s+/).forEach((letter, idx) => {
      if (/^[abcd]$/i.test(letter)) answers[String(idx + 1)] = letter.toLowerCase();
    });
  }
  return answers;
}

// ── CLI ───────────────────────────────────────────────────────────────────────
const args = {};
process.argv.slice(2).forEach((a, i, arr) => {
  if (!a.startsWith('--')) return;
  const key = a.slice(2);
  const next = arr[i + 1];
  args[key] = (!next || next.startsWith('--')) ? true : next;
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runAgent({
    regionFilter: args.region,
    resume: !!args.resume,
    max: args.max ? parseInt(args.max) : Infinity,
    answersInput: args.answers ? (() => {
      try { return JSON.parse(args.answers); } catch { return {}; }
    })() : {},
  }).catch(err => {
    console.error('Error fatal:', err);
    process.exit(1);
  });
}
