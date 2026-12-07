/**
 * Clasificador v2 — mucho más preciso.
 *
 * Una pregunta necesita material externo SOLO si no trae los datos.
 * Muchos enunciados sí los incluyen (tabla de mareas, corrección aditiva,
 * altura de la bajamar, hG y declinación de la estrella...).
 */

import { createClient } from '@supabase/supabase-js';
import { writeFileSync } from 'fs';

const sb = createClient(
  'https://lizdcgchdwoejgvsywnn.supabase.co',
  'sb_publishable_p4IjzNJ1U0sdXkCm0C78bw_3OC3LcoN',
  { auth: { persistSession: false } }
);

async function fetchAll(lic) {
  const all = [];
  let from = 0;
  while (true) {
    const { data, error } = await sb.from('questions')
      .select('id, exam_id, question_order, question_text, module, image_url')
      .eq('license_type', lic)
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    if (!data?.length) break;
    all.push(...data);
    if (data.length < 1000) break;
    from += 1000;
  }
  return all;
}

const NUM_DEC = /\d+[.,]\d+/;                 // 0,37 / 3.572
const HORA    = /\b\d{1,2}[:h]\d{2}\b/;       // 08:50 / 8h30
const GRADOS  = /\d{1,3}\s*[°º]\s*\d{1,2}/;   // 84° 55'

function classify(q) {
  const t = (q.question_text || '').replace(/\s+/g, ' ');
  const tieneNum = NUM_DEC.test(t);
  const tieneHora = HORA.test(t);
  const tieneGrados = GRADOS.test(t);

  // ── MAREAS ───────────────────────────────────────────────────────────────
  const esMarea = /\b(marea|mareas|pleamar|bajamar|sonda|anuario)\b/i.test(t);
  if (esMarea) {
    // ¿Trae tabla de mareas completa? (varias horas + varias alturas)
    // OJO: usar flag /g al contar, si no match() solo devuelve la primera.
    const horas  = (t.match(/\b\d{1,2}[:h]\d{2}\b/g) || []).length;
    const alturas = (t.match(/\b\d{1,2}[.,]\d{1,3}\b/g) || []).length;
    // tabla completa: al menos 2 horas Y al menos 3 alturas (evita confundir
    // con Sc=1,02 + sonda objetivo 4,02)
    const tablaCompleta = horas >= 2 && alturas >= 3;

    // ¿Trae los datos clave del método? (altura de la marea + corrección aditiva)
    const daAlturaMarea = /altura\s+de\s+la\s+(bajamar|pleamar|marea)/i.test(t) && tieneNum;
    const daCorreccion  = /correcci[oó]n\s+aditiva/i.test(t) && tieneNum;
    const daAmbas       = daAlturaMarea && daCorreccion;

    // ¿Da directamente la altura de la marea en ese instante?
    const daAlturaInstante = /(altura\s+de\s+la\s+marea|nivel\s+del\s+agua)\s*(=|de|es)/i.test(t) && tieneNum;

    if (tablaCompleta || daAmbas || daAlturaInstante) return null;  // respondible

    // Pide calcular sonda/hora sin datos → necesita Anuario
    if (/(calcular|hallar|determinar).{0,50}(sonda|sm\b|a\s+qu[eé]\s+hora|hora\s+oficial)/i.test(t)) {
      return 'anuario_mareas';
    }
    if (/anuario\s+de\s+mareas/i.test(t) && !tieneHora) return 'anuario_mareas';
  }

  // ── ALMANAQUE / ASTRONOMÍA ───────────────────────────────────────────────
  // PRECISIÓN sobre exhaustividad: solo marcamos cuando el enunciado PIDE
  // explícitamente un dato que vive en el Almanaque y NO lo proporciona.
  const esMagnetica = /declinaci[oó]n\s+magn[eé]tica|desv[ií]o\s+de\s+la\s+aguja/i.test(t);
  if (!esMagnetica) {
    // ¿Pide un horario (hG / hL / Aries)?
    const pideHorario = /(calcular|determinar|hallar|obtener|se\s+pide).{0,70}(horario\s+en\s+greenwich|horario\s+en\s+el\s+lugar|horario\s+de\s+aries|horario\s+del\s+astro|\bhg\b|\bh\*l\b|\bhl\b)/i.test(t)
      || /calcular\s+el\s+horario/i.test(t);

    // ¿Pide la declinación de una estrella/astro concreto?
    const pideDecAstro = /(calcular|determinar|hallar|obtener).{0,70}declinaci[oó]n.{0,50}(estrella|astro)/i.test(t)
      || /(calcular|determinar|hallar).{0,20}(horario|hG).{0,40}declinaci[oó]n/i.test(t);

    // ¿Da ya el valor del horario?
    const daHorario = /(horario|h\s*\*?\s*l|\bhg\b)\s*(=|de|es|:)?\s*\d{1,3}\s*[°º]/i.test(t);

    if ((pideHorario || pideDecAstro) && !daHorario) return 'almanaque';
  }

  // ── CARTA NÁUTICA ────────────────────────────────────────────────────────
  if (!q.image_url) {
    const citaCarta = /(sonda\s+de\s+carta|carta\s+n[aá]utica|en\s+la\s+carta|marcad[oa]\s+en\s+la\s+carta|sonda\s+en\s+la\s+carta)/i.test(t);
    if (citaCarta && /(calcular|determinar|hallar).{0,60}(situaci[oó]n|rumbo|demora|distancia)/i.test(t)) {
      return 'carta_nautica';
    }
  }

  return null;
}

const OUT = {};
const SUMMARY = {};

for (const lic of ['PNB', 'PER', 'PY', 'CY']) {
  const qs = await fetchAll(lic);
  const flagged = [];

  for (const q of qs) {
    const r = classify(q);
    if (r) flagged.push({ id: q.id, exam_id: q.exam_id, order: q.question_order, reason: r, text: (q.question_text || '').slice(0, 160) });
  }

  OUT[lic] = flagged;

  const byReason = {};
  flagged.forEach(f => { byReason[f.reason] = (byReason[f.reason] || 0) + 1; });
  SUMMARY[lic] = { total: qs.length, flagged: flagged.length, byReason };

  console.log(`\n${'='.repeat(68)}`);
  console.log(`${lic}: ${flagged.length} de ${qs.length} (${((flagged.length / qs.length) * 100).toFixed(2)}%)`);
  console.log('='.repeat(68));
  Object.entries(byReason).forEach(([r, n]) => console.log(`  ${r}: ${n}`));

  if (flagged.length) {
    console.log('\n  Ejemplos:');
    flagged.slice(0, 2).forEach(f => console.log(`   [${f.reason}] ${f.text.replace(/\s+/g, ' ')}`));
  }
}

const total = Object.values(OUT).reduce((s, a) => s + a.length, 0);
console.log(`\n${'='.repeat(68)}`);
console.log(`TOTAL REAL: ${total} preguntas necesitan material externo`);
console.log('='.repeat(68));

writeFileSync('scripts/tmp-needs-material-v2.json', JSON.stringify(OUT, null, 2));
writeFileSync('scripts/tmp-needs-summary.json', JSON.stringify(SUMMARY, null, 2));
console.log('\nGuardado en scripts/tmp-needs-material-v2.json');
