/**
 * Aplica en la base de datos:
 *   1. reference_data  → extractos de marea oficiales (preguntas resueltas)
 *   2. needs_material  → marca las que siguen sin poder resolverse
 */

import 'dotenv/config';
import { readFileSync } from 'fs';

// Token de gestión de Supabase (Management API). Se lee del entorno:
//   SUPABASE_ACCESS_TOKEN=sbp_xxx node scripts/apply-reference-data.mjs
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error('❌ Falta SUPABASE_ACCESS_TOKEN en el entorno (.env)');
  process.exit(1);
}
const ref = process.env.SUPABASE_PROJECT_REF || 'lizdcgchdwoejgvsywnn';

async function sql(query, label) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) { console.error(`❌ ${label}:`, text.substring(0, 800)); process.exit(1); }
  console.log(`✅ ${label}`);
  return text;
}

const esc = s => String(s).replace(/'/g, "''");

// ── 1. Extractos de marea resueltos ──────────────────────────────────────
const extractos = JSON.parse(readFileSync('scripts/tmp-tides-final.json', 'utf8'));
console.log(`Extractos a aplicar: ${extractos.length}`);

if (extractos.length) {
  // Agrupar por (puerto|fecha) para no repetir el JSON en cada UPDATE
  const porClave = new Map();
  for (const e of extractos) {
    const k = `${e.puerto}|${e.fecha}`;
    if (!porClave.has(k)) {
      porClave.set(k, {
        payload: {
          type: 'tide_table',
          source: 'Instituto Hidrográfico de la Marina',
          source_url: 'https://armada.defensa.gob.es/ihm/',
          port: e.puerto,
          date: e.fecha,
          tides: e.mareas,
        },
        ids: [],
      });
    }
    porClave.get(k).ids.push(e.id);
  }

  let stmts = 0;
  for (const [, v] of porClave) {
    const json = esc(JSON.stringify(v.payload));
    const ids = v.ids.join(',');
    await sql(
      `UPDATE public.questions
       SET reference_data = '${json}'::jsonb,
           needs_material = NULL
       WHERE id IN (${ids});`,
      `${v.payload.port} ${v.payload.date} → ${v.ids.length} preguntas`
    );
    stmts++;
  }
  console.log(`\nGrupos aplicados: ${stmts}`);
}

// ── 2. Marcar las que siguen sin material ───────────────────────────────
const flagged = JSON.parse(readFileSync('scripts/tmp-needs-material-v2.json', 'utf8'));
const resueltas = new Set(extractos.map(e => e.id));

let marcadas = 0;
for (const [lic, list] of Object.entries(flagged)) {
  const pendientes = list.filter(f => !resueltas.has(f.id));
  if (!pendientes.length) continue;

  // Agrupar por razón
  const porRazon = new Map();
  pendientes.forEach(f => {
    if (!porRazon.has(f.reason)) porRazon.set(f.reason, []);
    porRazon.get(f.reason).push(f.id);
  });

  for (const [reason, ids] of porRazon) {
    // Chunks de 200 para no hacer consultas gigantes
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200).join(',');
      await sql(
        `UPDATE public.questions SET needs_material = '${esc(reason)}' WHERE id IN (${chunk});`,
        `${lic} · ${reason} · ${Math.min(200, ids.length - i)} preguntas`
      );
      marcadas += Math.min(200, ids.length - i);
    }
  }
}

console.log(`\n✅ Total marcadas con needs_material: ${marcadas}`);

// ── 3. Verificación final ───────────────────────────────────────────────
const resumen = await sql(`
  SELECT license_type,
         count(*) FILTER (WHERE reference_data IS NOT NULL) AS con_datos,
         count(*) FILTER (WHERE needs_material IS NOT NULL) AS marcadas,
         count(*) AS total
  FROM public.questions
  GROUP BY license_type
  ORDER BY license_type;
`, 'Resumen por titulación');
console.log(resumen);
