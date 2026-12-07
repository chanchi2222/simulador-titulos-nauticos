/**
 * Extractos de marea v3 — infiere puerto/fecha de preguntas hermanas.
 *
 * Muchas preguntas de un mismo examen comparten puerto y fecha: una lo dice
 * y la siguiente ("en el mismo bajo...") lo omite. Agrupamos por examen.
 */

import { readFileSync, writeFileSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const sb = createClient(
  'https://lizdcgchdwoejgvsywnn.supabase.co',
  'sb_publishable_p4IjzNJ1U0sdXkCm0C78bw_3OC3LcoN',
  { auth: { persistSession: false } }
);

// ── Puertos ───────────────────────────────────────────────────────────────
const listJson = await (await fetch(
  'http://ideihm.covam.es/api-ihm/getmarea?request=getlist&format=json',
  { headers: { 'User-Agent': 'Mozilla/5.0' } },
)).json();

const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const STOP = new Set(['el','la','los','las','san','santa','puerto','punta','isla','islas',
  'cabo','ria','playa','cala','bahia','canal','mar']);

const ports = listJson.estaciones.puertos.map(p => {
  const full = norm(p.puerto);
  const first = full.split(/[\s(]/)[0];
  return { id: p.id, name: p.puerto, full, first: (first.length >= 5 && !STOP.has(first)) ? first : null };
}).sort((a, b) => b.full.length - a.full.length);

const MESES = { enero:1, febrero:2, marzo:3, abril:4, mayo:5, junio:6, julio:7,
  agosto:8, septiembre:9, setiembre:9, octubre:10, noviembre:11, diciembre:12 };

function fechaDe(texto) {
  const t = norm(texto);
  let m = t.match(/(\d{1,2})\s*(?:de\s+)?([a-z]+)\s+de\s+(\d{4})/);
  if (m && MESES[m[2]]) return { d: +m[1], mes: MESES[m[2]], y: +m[3] };
  m = t.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return { d: +m[1], mes: +m[2], y: +m[3] };
  return null;
}

function puertoDe(texto) {
  const t = norm(texto);
  for (const p of ports) if (t.includes(p.full)) return p;
  for (const p of ports) if (p.first && new RegExp(`\\b${p.first}\\b`).test(t)) return p;
  return null;
}

// ── Cargar preguntas marcadas ─────────────────────────────────────────────
const flagged = JSON.parse(readFileSync('scripts/tmp-needs-material-v2.json', 'utf8'));

async function fetchQ(lic) {
  const all = [];
  let from = 0;
  while (true) {
    const { data } = await sb.from('questions')
      .select('id, exam_id, question_order, question_text')
      .eq('license_type', lic)
      .range(from, from + 999);
    if (!data?.length) break;
    all.push(...data);
    if (data.length < 1000) break;
    from += 1000;
  }
  return all;
}

const extractos = new Map();   // `${puertoId}|${fecha}` → datos
const asignados = [];          // { id, lic, puerto, fecha }
let pre2020 = 0, sinNada = 0;

for (const lic of ['PY', 'PER']) {
  const list = (flagged[lic] || []).filter(f => f.reason === 'anuario_mareas');
  if (!list.length) continue;

  const todas = await fetchQ(lic);
  const byExam = new Map();
  todas.forEach(q => {
    if (!byExam.has(q.exam_id)) byExam.set(q.exam_id, []);
    byExam.get(q.exam_id).push(q);
  });

  for (const q of todas) {
    if (!list.some(f => f.id === q.id)) continue;

    // 1) datos propios
    let fecha = fechaDe(q.question_text || '');
    let puerto = puertoDe(q.question_text || '');

    // 2) inferir de hermanos del mismo examen
    if (!fecha || !puerto) {
      const hermanos = byExam.get(q.exam_id) || [];
      for (const h of hermanos) {
        if (h.id === q.id) continue;
        if (!fecha) { const f2 = fechaDe(h.question_text || ''); if (f2) fecha = f2; }
        if (!puerto) { const p2 = puertoDe(h.question_text || ''); if (p2) puerto = p2; }
        if (fecha && puerto) break;
      }
    }

    if (!fecha || !puerto) { sinNada++; continue; }
    if (fecha.y < 2020) { pre2020++; continue; }

    asignados.push({ id: q.id, lic, puerto: puerto.name, puertoId: puerto.id, fecha, exam: q.exam_id });
  }
}

// ── Consultar la API solo para combinaciones únicas ───────────────────────
const combinaciones = new Map();
for (const a of asignados) {
  const k = `${a.puertoId}|${a.fecha.y}${String(a.fecha.mes).padStart(2,'0')}${String(a.fecha.d).padStart(2,'0')}`;
  combinaciones.set(k, { puertoId: a.puertoId, puerto: a.puerto, dateStr: k.split('|')[1] });
}

console.log(`Combinaciones únicas puerto+fecha: ${combinaciones.size}`);

for (const [k, c] of combinaciones) {
  const url = `http://ideihm.covam.es/api-ihm/getmarea?request=gettide&id=${c.puertoId}&format=json&date=${c.dateStr}`;
  try {
    const txt = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })).text();
    if (!txt.trim().startsWith('{')) continue;
    const j = JSON.parse(txt);
    const m = j?.mareas?.datos?.marea;
    if (Array.isArray(m) && m.length) {
      extractos.set(k, {
        puerto: j.mareas.puerto, fecha: j.mareas.fecha,
        mareas: m.map(x => ({ hora: x.hora, altura: parseFloat(x.altura), tipo: x.tipo })),
      });
    }
  } catch { /* ignorar */ }
  await new Promise(r => setTimeout(r, 200));
}

// ── Emparejar ────────────────────────────────────────────────────────────
const final = [];
for (const a of asignados) {
  const k = `${a.puertoId}|${a.fecha.y}${String(a.fecha.mes).padStart(2,'0')}${String(a.fecha.d).padStart(2,'0')}`;
  const e = extractos.get(k);
  if (e) final.push({ id: a.id, lic: a.lic, ...e });
}

console.log('='.repeat(64));
console.log(`✅ Extractos asignados:   ${final.length}`);
console.log(`🚫 Anteriores a 2020:     ${pre2020}`);
console.log(`❓ Sin puerto/fecha:      ${sinNada}`);
console.log(`📊 Combinaciones con datos: ${extractos.size}`);

console.log('\n=== EJEMPLOS ===');
final.slice(0, 5).forEach(r => {
  console.log(`\n[${r.lic} id=${r.id}] ${r.puerto} · ${r.fecha}`);
  r.mareas.forEach(m => console.log(`   ${m.tipo.padEnd(8)} ${m.hora}  ${m.altura.toFixed(3)} m`));
});

writeFileSync('scripts/tmp-tides-final.json', JSON.stringify(final, null, 2));
console.log('\nGuardado scripts/tmp-tides-final.json');
