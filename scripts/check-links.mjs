#!/usr/bin/env node
/**
 * Comprueba que los enlaces a PDF/imágenes de los exámenes respondan 200.
 * Uso: node scripts/check-links.mjs [--json]
 * Genera scripts/links-report.json con el detalle de los caídos.
 */
import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const ROOT = path.resolve(import.meta.dirname, '..');
const AS_JSON = process.argv.includes('--json');
const sb = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const exams = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb.from('exams').select('id,region,license_type,year,month,pdf_url').range(from, from + 999);
  if (error) throw error;
  exams.push(...data);
  if (data.length < 1000) break;
}

function urlsOf(v) {
  if (!v) return [];
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch { return []; }
  }
  return [v];
}

async function status(u) {
  try {
    const r = await fetch(u, { method: 'HEAD', signal: AbortSignal.timeout(20000) });
    return r.status;
  } catch { return -1; }
}

const results = [];
let i = 0;
async function worker() {
  while (i < exams.length) {
    const e = exams[i++];
    const urls = urlsOf(e.pdf_url);
    results.push({
      id: e.id, region: e.region, license: e.license_type, year: e.year, month: e.month,
      nurls: urls.length, status: urls.length ? await status(urls[0]) : 0, first: urls[0] || null,
    });
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

const byRegion = {};
for (const r of results) {
  byRegion[r.region] ??= { total: 0, ok: 0, dead: 0, sin: 0, multi: 0 };
  const b = byRegion[r.region];
  b.total++;
  if (!r.first) b.sin++;
  else if (r.status === 200) b.ok++;
  else b.dead++;
  if (r.nurls > 1) b.multi++;
}

const dead = results.filter(r => r.first && r.status !== 200);
const report = { generated: new Date().toISOString(), byRegion, deadCount: dead.length, dead };
fs.writeFileSync(path.join(ROOT, 'scripts', 'links-report.json'), JSON.stringify(report, null, 2));

if (AS_JSON) console.log(JSON.stringify(report, null, 2));
else {
  for (const [r, b] of Object.entries(byRegion)) console.log(`${r.padEnd(12)} total ${String(b.total).padStart(3)} · ok ${String(b.ok).padStart(3)} · caídos ${String(b.dead).padStart(3)} · sin URL ${String(b.sin).padStart(3)}`);
  console.log(`\nEnlaces caídos: ${dead.length}`);
}
