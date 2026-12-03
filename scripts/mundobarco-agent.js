/**
 * scripts/mundobarco-agent.js
 * Agente de importación usando mundobarco.com como fuente centralizada.
 *
 * VENTAJAS vs webs oficiales:
 *   - Todo en un sitio (11 CC.AA. + DGMM)
 *   - Pares examen/respuestas emparejados
 *   - Estructura HTML consistente
 *   - URLs de descarga simples: /examenes-pdf/descargar/{id}
 *   - Metadatos completos en el title del enlace
 *
 * FLUJO:
 *   1. Descarga página de comunidad/año
 *   2. Parsea pares examen+respuestas del HTML
 *   3. Filtra los ya importados (por año+convocatoria+licencia)
 *   4. Descarga PDFs, extrae preguntas, genera JPG de respuestas
 *   5. Sube a Supabase (Storage + BD)
 *
 * USO:
 *   node scripts/mundobarco-agent.js --region "Andalucía" --max 1
 *   node scripts/mundobarco-agent.js --region "Andalucía" --year 2026 --max 5
 *   node scripts/mundobarco-agent.js --list   # solo listar, no procesar
 */

import 'dotenv/config';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const TMP_DIR   = join(__dirname, 'tmp_mundobarco');
const STATE_FILE = join(__dirname, 'mundobarco-session.json');
const PDFTOPPM  = 'C:\\poppler\\Library\\bin\\pdftoppm.exe';

const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY ||
  'literal:OPENROUTER_API_KEY_REMOVED_FROM_HISTORY';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ── Comunidades soportadas (slug mundobarco → nombre oficial) ────────────────
const COMMUNITIES = {
  'andalucia': 'Andalucía',
  'asturias':  'Asturias',
  'baleares':  'Islas Baleares',
  'canarias':  'Islas Canarias',
  'cataluna':  'Cataluña',
  'valenciana': 'Comunidad Valenciana',
  'galicia':   'Galicia',
  'dgmm':      'DGMM',
  'murcia':    'Murcia',
  'euskadi':   'País Vasco',
  'melilla':   'Melilla',
};

const YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015];

// ── Normalización de nombres de región (evitar duplicados por tildes) ────────
const REGION_CANONICAL = {
  'Andalucia': 'Andalucía', 'Andalucía': 'Andalucía',
  'Asturias': 'Asturias',
  'Baleares': 'Islas Baleares', 'Illes Balears': 'Islas Baleares', 'Islas Baleares': 'Islas Baleares',
  'Canarias': 'Islas Canarias', 'Islas Canarias': 'Islas Canarias',
  'Cataluna': 'Cataluña', 'Cataluña': 'Cataluña',
  'Valenciana': 'Comunidad Valenciana', 'Comunitat Valenciana': 'Comunidad Valenciana', 'Comunidad Valenciana': 'Comunidad Valenciana',
  'Galicia': 'Galicia',
  'Madrid': 'Madrid', 'DGMM': 'DGMM', 'DGMM (Nacional)': 'DGMM',
  'Murcia': 'Murcia', 'Región de Murcia': 'Murcia',
  'Pais Vasco': 'País Vasco', 'País Vasco': 'País Vasco',
  'Melilla': 'Melilla',
};
function canonRegion(r) { return REGION_CANONICAL[r] || r; }

// ── Mapa convocatoria → mes (Andalucía y similares) ──────────────────────────
const CONV_TO_MONTH = {
  '1ª': 'Marzo',
  '2ª': 'Junio',
  '3ª': 'Noviembre',
  '4ª': 'Diciembre',
};

// ── Helpers ──────────────────────────────────────────────────────────────────
function getSupabase() {
  return createClient(
    process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } }
  );
}

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept': 'text/html,*/*' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return await res.text();
}

async function downloadPdf(url, destPath) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'Accept': 'application/pdf,*/*',
      'Referer': 'https://mundobarco.com/',
    },
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(destPath, buffer);
  return buffer.length;
}

// ── Parsear página de comunidad/año → pares examen+respuestas ─────────────────
function parseExamPairs(html, community) {
  const pairs = [];
  const seen = new Map(); // key → { exam, sol }

  // Patrón: href="/examenes-pdf/descargar/{id}" ... title="{Examen|Respuestas} {info}"
  const regex = /href="\/examenes-pdf\/descargar\/(\d+)"[^>]*title="(Examen|Respuestas)\s+([^"]+)"/g;
  let m;

  while ((m = regex.exec(html)) !== null) {
    const id    = m[1];
    const kind  = m[2];   // "Examen" | "Respuestas"
    const info  = m[3];   // "PER Andalucía 2026 2ª convocatoria Modelo A"

    // Parsear info: "{TIPO} {REGION} {AÑO} {RESTO}"
    const infoMatch = info.match(/^(PER|PNB|Patrón de Yate|Capitán de Yate)\s+(.+?)\s+(\d{4})\s*(.*)$/);
    if (!infoMatch) continue;

    const [, rawType, rawRegion, yearStr, resto] = infoMatch;

    // Normalizar tipo
    let licenseType = 'PER';
    if (rawType === 'PNB') licenseType = 'PNB';
    else if (rawType === 'Patrón de Yate') licenseType = 'PY';
    else if (rawType === 'Capitán de Yate') licenseType = 'CY';

    // Extraer convocatoria y modelo del resto
    const convMatch  = resto.match(/(\d)ª\s*convocatoria/i);
    const modelMatch = resto.match(/Modelo\s+([A-Z])/i);
    const isReducido = /reducido/i.test(resto);
    const modulo     = resto.match(/módulo\s+(genérico|de navegación)/i)?.[1] || null;

    const convNum = convMatch ? convMatch[1] : null;
    const model   = modelMatch ? modelMatch[1].toUpperCase() : (isReducido ? 'Reducido' : null);

    // Clave única del examen (sin Respuestas/Examen)
    const key = `${licenseType}|${rawRegion}|${yearStr}|${convNum || ''}|${model || ''}|${modulo || ''}`;

    if (!seen.has(key)) {
      seen.set(key, {
        licenseType,
        region: canonRegion(rawRegion),
        year: parseInt(yearStr),
        convNum, model, modulo,
      });
    }

    const entry = seen.get(key);
    if (kind === 'Examen') entry.examId = id;
    else entry.solId = id;
  }

  return [...seen.values()].filter(e => e.examId);
}

// ── Extraer preguntas del PDF con OpenRouter ─────────────────────────────────
function normalizePdfText(text) {
  return text
    // Unir horas partidas: "HRB = 03\nh\n 30\nm" → "HRB = 03 h 30 m"
    .replace(/\n+\s*h\s*\n+/g, ' h ')
    .replace(/\n+\s*m\s*\n+/g, ' m ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n[ \t]*\n+/g, '\n')
    .trim();
}

async function extractQuestionsWithAI(pdfText, examMeta, expectedCount, model = 'openrouter/auto') {
  const { licenseType, region, year, convNum, model: examModel } = examMeta;
  const normalized = normalizePdfText(pdfText);

  const prompt = `Eres un experto en exámenes náuticos españoles.
Extrae TODAS las preguntas de este examen oficial ${licenseType} de ${region} ${year}${convNum ? ' ' + convNum + ' convocatoria' : ''}${examModel ? ' Modelo ' + examModel : ''}.

REGLA CRÍTICA: El examen tiene EXACTAMENTE ${expectedCount} preguntas (del 1 al ${expectedCount}). NO omitas ninguna, especialmente las últimas (carta de navegación).

REGLAS:
1. Extrae TODAS las preguntas numeradas del 1 al ${expectedCount}
2. Las opciones son siempre 4: a, b, c, d
3. correct_index siempre null (las respuestas vienen de otra fuente)
4. module debe ser UNO de: "Nomenclatura náutica" | "Elementos de amarre y fondeo" | "Seguridad" | "Legislación" | "Balizamiento" | "Reglamento (RIPA)" | "Maniobra" | "Emergencias en el mar" | "Meteorología" | "Teoría de la navegación" | "Carta de navegación"
5. Responde SOLO con un array JSON válido y completo

FORMATO:
[{"question_order":1,"question_text":"...","options":["A","B","C","D"],"correct_index":null,"module":"Balizamiento"}]

TEXTO DEL EXAMEN:
${normalized.slice(0, 60000)}

Responde SOLO con el array JSON:`;

  const models = [model, 'deepseek/deepseek-v4.1-flash', 'google/gemma-3-12b-it'];

  for (const m of models) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${OPENROUTER_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: m,
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 12000,
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(120000),
      });

      if (!res.ok) continue;
      const data = await res.json();
      const content = data.choices?.[0]?.message?.content;
      if (!content) continue;

      let questions = [];
      try {
        questions = JSON.parse(content.replace(/^```json?\n?/, '').replace(/\n?```$/, '').trim());
      } catch {
        const match = content.match(/\[[\s\S]+\]/);
        if (match) { try { questions = JSON.parse(match[0]); } catch {} }
      }

      questions = questions.filter(q => q.question_text && Array.isArray(q.options) && q.options.length === 4);

      if (questions.length >= expectedCount * 0.8) return questions;

    } catch (e) {
      console.log(`     ⚠️  ${m}: ${e.message}`);
    }
  }

  return [];
}

// ── Módulos por posición oficial ─────────────────────────────────────────────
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
    if (qNum <= 4)  return 'Nomenclatura náutica';
    if (qNum <= 6)  return 'Elementos de amarre y fondeo';
    if (qNum <= 10) return 'Seguridad';
    if (qNum <= 12) return 'Legislación';
    if (qNum <= 17) return 'Balizamiento';
    return 'Reglamento (RIPA)';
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

// ── Subir PDF a Supabase Storage ────────────────────────────────────────────
async function uploadPdfToStorage(localPath, storagePath) {
  const sb = getSupabase();
  const fileBuffer = readFileSync(localPath);
  const { error } = await sb.storage.from('exams').upload(storagePath, fileBuffer, {
    contentType: 'application/pdf',
    upsert: true,
  });
  if (error) throw new Error(`Storage: ${error.message}`);
  const { data } = sb.storage.from('exams').getPublicUrl(storagePath);
  return data.publicUrl;
}

// ── Insertar en Supabase ────────────────────────────────────────────────────
async function insertExam(examMeta, questions, answers, pdfUrl, solUrl) {
  const sb = getSupabase();
  const { licenseType, region, year, convNum, model: examModel } = examMeta;

  const month = CONV_TO_MONTH[convNum] || null;
  const titleParts = [licenseType, region];
  if (convNum) titleParts.push(`${convNum} convocatoria`);
  if (examModel) titleParts.push(`Modelo ${examModel}`);
  titleParts.push(String(year));
  const fullTitle = titleParts.join(' - ');

  const { data: existing } = await sb.from('exams')
    .select('id').eq('title', fullTitle).maybeSingle();
  if (existing) return { skipped: true, examId: existing.id };

  const { data: exam, error } = await sb.from('exams').insert({
    title: fullTitle,
    region,
    year,
    month,
    pdf_url: pdfUrl,
    solutions_url: solUrl,
    license_type: licenseType,
    is_active: true,
  }).select('id').single();

  if (error) throw new Error(`Insert examen: ${error.message}`);

  const rows = questions.map(q => {
    const letter = answers?.[String(q.question_order)];
    return {
      exam_id: exam.id,
      license_type: licenseType,
      module: getModuleByPosition(q.question_order, licenseType),
      question_text: q.question_text,
      options: q.options ? { a: q.options[0], b: q.options[1], c: q.options[2], d: q.options[3] } : null,
      correct_index: letter ? ['a','b','c','d'].indexOf(letter) : null,
      explanation: null,
      image_url: null,
      question_order: q.question_order,
    };
  });

  let inserted = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const { error: e } = await sb.from('questions').insert(rows.slice(i, i + 50));
    if (!e) inserted += Math.min(50, rows.length - i);
  }

  return { skipped: false, examId: exam.id, inserted };
}

// ── Sesión ──────────────────────────────────────────────────────────────────
function loadSession() {
  if (!existsSync(STATE_FILE)) return { pending: [], processed: [], answers: {}, questions: {} };
  try { return JSON.parse(readFileSync(STATE_FILE, 'utf8')); }
  catch { return { pending: [], processed: [], answers: {}, questions: {} }; }
}
function saveSession(s) { writeFileSync(STATE_FILE, JSON.stringify(s, null, 2), 'utf8'); }

// ── Parsear respuestas de texto "1c 2d..." ──────────────────────────────────
function parseAnswers(str) {
  const answers = {};
  const matches = str.match(/(\d+)[\s:]*([abcd])/gi) || [];
  matches.forEach(m => {
    const match = m.match(/(\d+)[\s:]*([abcd])/i);
    if (match) answers[match[1]] = match[2].toLowerCase();
  });
  return answers;
}

// ── MAIN ────────────────────────────────────────────────────────────────────
export async function run(options = {}) {
  const { region, year, max = 1, listOnly = false, answersInput = {}, resume = false } = options;

  if (!existsSync(TMP_DIR)) mkdirSync(TMP_DIR, { recursive: true });

  console.log('\n' + '═'.repeat(70));
  console.log('🎯 AGENTE MUNDOBARCO — Importación de exámenes');
  console.log('═'.repeat(70));

  // 1. Determinar comunidades a escanear
  const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const slugs = region
    ? Object.entries(COMMUNITIES).filter(([slug, name]) =>
        norm(name).includes(norm(region)) || norm(slug).includes(norm(region))).map(([s]) => s)
    : Object.keys(COMMUNITIES);

  if (slugs.length === 0) {
    console.log(`❌ Comunidad no encontrada: ${region}`);
    console.log(`   Disponibles: ${Object.values(COMMUNITIES).join(', ')}`);
    return;
  }

  const years = year ? [year] : YEARS;

  // 2. Cargar exámenes existentes para deduplicar
  // IMPORTANTE: incluir inactivos para no crear duplicados de exámenes desactivados
  console.log('\n📊 Consultando Supabase...');
  const sb = getSupabase();
  const { data: existing } = await sb.from('exams')
    .select('id, title, region, year, month, license_type, is_active');
  const activeCount = existing.filter(e => e.is_active).length;
  console.log(`  ✅ ${existing.length} exámenes en BD (${activeCount} activos, ${existing.length - activeCount} inactivos)`);

  const existingKeys = new Set(existing.map(e => {
    // Normalizar mes → número de convocatoria
    const conv = Object.entries(CONV_TO_MONTH).find(([k, v]) => v === e.month)?.[0]?.replace('ª','') || '';
    // CLAVE INCLUYE REGIÓN NORMALIZADA
    return `${canonRegion(e.region)}|${e.license_type}|${e.year}|${conv}`;
  }));

  // 3. Escanear páginas y recolectar pares
  let session = resume ? loadSession() : { pending: [], processed: [], answers: {}, questions: {} };
  Object.assign(session.answers, answersInput);

  if (!resume || session.pending.length === 0) {
    console.log('\n🔍 Escaneando mundobarco.com...');
    const allPairs = [];

    for (const slug of slugs) {
      const communityName = COMMUNITIES[slug];
      for (const y of years) {
        const url = `https://mundobarco.com/examenes-pdf/${slug}/${y}`;
        try {
          console.log(`  📄 ${communityName} ${y}...`);
          const html = await fetchHtml(url);
          const pairs = parseExamPairs(html, communityName);
          console.log(`     ${pairs.length} convocatorias encontradas`);
          pairs.forEach(p => allPairs.push({ ...p, slug, communityName }));
          await new Promise(r => setTimeout(r, 300));
        } catch (e) {
          // Página no existe para ese año, es normal
        }
      }
    }

    // Deduplicar por clave lógica (region|licencia|año|convocatoria)
    console.log(`\n  🔎 allPairs recibidos: ${allPairs.length}`);
    const newPairs = allPairs.filter(p => {
      const key = `${p.region || p.communityName}|${p.licenseType}|${p.year}|${p.convNum || ''}`;
      const exists = existingKeys.has(key);
      if (!exists) console.log(`     NUEVO ${key} (exam=${p.examId})`);
      return !exists;
    });
    console.log(`  🔎 newPairs tras existingKeys: ${newPairs.length}`);

    // Deduplicar entre sí (solo modelo A, evitar B/Reducido)
    const seen = new Set();
    session.pending = newPairs.filter(p => {
      // Excluir PDFs complementarios sin número de convocatoria
      if (!p.convNum) return false;
      if (p.model && p.model !== 'A') return false;  // Solo modelo A
      const key = `${canonRegion(p.region || p.communityName)}|${p.licenseType}|${p.year}|${p.convNum || ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    saveSession(session);
  }

  console.log(`\n📋 ${session.pending.length} exámenes nuevos que importar`);

  if (listOnly) {
    session.pending.forEach(p => {
      console.log(`  ${p.licenseType.padEnd(4)} | ${p.year} ${p.convNum || ''} conv | ${p.model || ''} | ${p.region} | exam=${p.examId}${p.solId ? ' sol=' + p.solId : ''}`);
    });
    return;
  }

  if (session.pending.length === 0) {
    console.log('✅ No hay exámenes nuevos');
    return;
  }

  // 4. Procesar
  const jpgsToRead = [];
  let uploaded = 0;

  for (const item of session.pending.slice(0, max)) {
    if (session.processed.includes(item.examId)) continue;

    const label = `${item.licenseType} ${item.region} ${item.year} ${item.convNum || ''}conv ${item.model || ''}`;
    console.log(`\n🚢 ${label}`);
    console.log(`   Examen:    ${item.examId}`);
    console.log(`   Respuestas: ${item.solId || 'NO DISPONIBLE'}`);

    try {
      const expectedCount = item.licenseType === 'PER' ? 45 : item.licenseType === 'PNB' ? 27 : 40;

      // Descargar PDF del examen
      const examPath = join(TMP_DIR, `exam_${item.examId}.pdf`);
      if (!existsSync(examPath)) {
        console.log('  📥 Descargando examen...');
        const size = await downloadPdf(`https://mundobarco.com/examenes-pdf/descargar/${item.examId}`, examPath);
        console.log(`  ✅ ${(size/1024).toFixed(0)} KB`);
      }

      // Extraer preguntas
      let questions = session.questions[item.examId];
      if (!questions) {
        console.log('  🤖 Extrayendo preguntas con OpenRouter...');
        const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js');
        const { text } = await pdfParse(readFileSync(examPath));
        questions = await extractQuestionsWithAI(text, item, expectedCount);
        console.log(`  ✅ ${questions.length}/${expectedCount} preguntas`);

        if (questions.length === 0) {
          console.log('  ❌ No se pudieron extraer preguntas');
          continue;
        }
        session.questions[item.examId] = questions;
        saveSession(session);
      } else {
        console.log(`  ✅ ${questions.length} preguntas (sesión)`);
      }

      // Descargar respuestas si existen
      let hasAnswers = false;
      if (item.solId) {
        const solPath = join(TMP_DIR, `sol_${item.solId}.pdf`);
        if (!existsSync(solPath)) {
          console.log('  📥 Descargando respuestas...');
          await downloadPdf(`https://mundobarco.com/examenes-pdf/descargar/${item.solId}`, solPath);
        }

        // Verificar si el PDF de respuestas tiene texto o es imagen
        const { default: pdfParse } = await import('pdf-parse/lib/pdf-parse.js');
        const solData = await pdfParse(readFileSync(solPath));

        if (solData.text && solData.text.trim().length > 100) {
          // Tiene texto: parsear respuestas directamente
          console.log('  📝 PDF de respuestas con texto, parseando...');
          const parsed = parseAnswers(solData.text);
          if (Object.keys(parsed).length >= expectedCount * 0.5) {
            session.answers[item.examId] = Object.entries(parsed)
              .map(([k, v]) => `${k}${v}`).join(' ');
            hasAnswers = true;
            console.log(`  ✅ ${Object.keys(parsed).length} respuestas extraídas del PDF`);
          }
        } else {
          // Es imagen: generar JPG para lectura visual
          console.log('  🖼️  PDF de respuestas es imagen, generando JPG...');
          const jpgPrefix = join(TMP_DIR, `sol_${item.solId}`);
          try {
            execSync(`"${PDFTOPPM}" -jpeg -r 200 -f 1 -l 1 "${solPath.replace(/\//g,'\\')}" "${jpgPrefix.replace(/\//g,'\\')}"`, { stdio: 'pipe' });
            const jpgPath = jpgPrefix + '-1.jpg';
            if (existsSync(jpgPath)) {
              jpgsToRead.push({ jpg: jpgPath, item });
              console.log(`  📸 JPG generado: ${jpgPath}`);
            }
          } catch (e) {
            console.log(`  ⚠️  Error generando JPG: ${e.message}`);
          }
        }
      }

      // Si tenemos respuestas, subir
      if (hasAnswers) {
        console.log('  ☁️  Subiendo PDFs a Storage...');
        const safeRegion = item.region.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
        const baseName = `${item.licenseType}_${safeRegion}_${item.year}_${item.convNum || ''}conv_${item.model || ''}`;

        let storageExamUrl = null, storageSolUrl = null;
        try {
          storageExamUrl = await uploadPdfToStorage(examPath, `${safeRegion}/${baseName}_examen.pdf`);
          console.log('     ✅ PDF examen → Storage');
        } catch (e) { console.log(`     ⚠️  ${e.message}`); }

        if (item.solId) {
          try {
            storageSolUrl = await uploadPdfToStorage(join(TMP_DIR, `sol_${item.solId}.pdf`), `${safeRegion}/${baseName}_soluciones.pdf`);
            console.log('     ✅ PDF soluciones → Storage');
          } catch (e) { console.log(`     ⚠️  ${e.message}`); }
        }

        const answers = parseAnswers(session.answers[item.examId]);
        const result = await insertExam(item, questions, answers, storageExamUrl, storageSolUrl);

        if (result.skipped) {
          console.log(`  ⏭️  Ya existía (id=${result.examId})`);
        } else {
          console.log(`  ✅ Subido: id=${result.examId}, ${result.inserted} preguntas`);
          uploaded++;
        }
        session.processed.push(item.examId);
        saveSession(session);
      } else {
        console.log('  ⏳ Esperando lectura de respuestas');
      }

    } catch (e) {
      console.error(`  ❌ Error: ${e.message}`);
    }

    await new Promise(r => setTimeout(r, 1000));
  }

  // 5. Resumen
  console.log('\n' + '═'.repeat(70));
  console.log('📊 RESUMEN');
  console.log('═'.repeat(70));
  console.log(`✅ Exámenes subidos: ${uploaded}`);

  if (jpgsToRead.length > 0) {
    console.log(`\n📸 ${jpgsToRead.length} hojas de respuestas para leer:`);
    jpgsToRead.forEach(j => {
      console.log(`   → ${j.jpg}`);
      console.log(`     ${j.item.licenseType} ${j.item.region} ${j.item.year} ${j.item.convNum}conv exam=${j.item.examId}`);
    });
    console.log('\n👉 Manda los JPGs para leer las burbujas');
    console.log('   Luego: node scripts/mundobarco-agent.js --resume --answers \'{"<examId>":"1c 2d..."}\'');
  }

  return { uploaded, jpgsToRead };
}

// ── CLI ─────────────────────────────────────────────────────────────────────
const args = {};
process.argv.slice(2).forEach((a, i, arr) => {
  if (!a.startsWith('--')) return;
  const key = a.slice(2);
  const next = arr[i + 1];
  if (!next || next.startsWith('--')) { args[key] = true; return; }
  args[key] = next;
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run({
    region: args.region,
    year: args.year ? parseInt(args.year) : null,
    max: args.max ? parseInt(args.max) : 1,
    listOnly: args.list === true,
    resume: args.resume === true,
    answersInput: args.answers ? (() => {
      try { return JSON.parse(args.answers); } catch { return {}; }
    })() : {},
  }).catch(e => {
    console.error('Error fatal:', e);
    process.exit(1);
  });
}
