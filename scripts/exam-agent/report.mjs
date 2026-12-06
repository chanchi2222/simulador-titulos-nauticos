#!/usr/bin/env node
/**
 * report.mjs — Informe completo de exámenes en Supabase y lo que falta.
 * Salida: docs/INFORME-EXAMENES.md
 */
import 'dotenv/config';
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from 'fs';
import path from 'path';

const audit = JSON.parse(readFileSync('data/imports/supabase-audit.json', 'utf8'));

// Paquetes locales
const localPackages = [];
if (existsSync('data/imports')) {
  for (const name of readdirSync('data/imports')) {
    const rp = path.join('data/imports', name, 'review.json');
    if (!existsSync(rp)) continue;
    const review = JSON.parse(readFileSync(rp, 'utf8'));
    const meta = JSON.parse(readFileSync(path.join('data/imports', name, 'meta.json'), 'utf8'));
    localPackages.push({
      id: name, region: meta.region, year: meta.year, month: meta.month,
      license: meta.license_type, status: review.status,
      answers: review.answers, expected: review.expected,
      errors: (review.errors || []).length, warnings: (review.warnings || []).length,
    });
  }
}

const normRegion = r => (r || 'Sin región').replace('Islas ', '').trim();

const REGIONS = [
  'Andalucía', 'Aragón', 'Asturias', 'Baleares', 'Canarias', 'Cantabria',
  'Castilla-La Mancha', 'Castilla y León', 'Cataluña', 'Ceuta',
  'Comunidad Valenciana', 'Extremadura', 'Galicia', 'La Rioja',
  'Madrid', 'Melilla', 'Murcia', 'Navarra', 'País Vasco',
];
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio',
  'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre', 'Desconocido'];
const LICENSE_EXPECTED = { PER: 45, PNB: 27, PY: 40, CY: 40 };
const MODULE_EXPECTED = 20; // Asturias PY/CY por módulos

// ¿Es un examen por módulos (solo Asturias PY/CY, 20 preguntas por módulo)?
const isModule = e =>
  /m[oó]dulo/i.test(e.title || '') && (e.license_type === 'PY' || e.license_type === 'CY');

// Preguntas esperadas para un examen
function expectedCount(e) {
  if (isModule(e)) return MODULE_EXPECTED;
  return LICENSE_EXPECTED[e.license_type] || 45;
}

// Agrupar
const byRegion = {};
for (const e of audit) {
  const r = normRegion(e.region);
  (byRegion[r] ||= []).push(e);
}

const lines = [];
const L = (s = '') => lines.push(s);

const withQ = audit.filter(e => e.q_count > 0);
const noQ = audit.filter(e => e.q_count === 0);
const emptyActive = noQ.filter(e => e.is_active);
const emptyInactive = noQ.filter(e => !e.is_active);
const activeExams = audit.filter(e => e.is_active);
const totalQ = audit.reduce((a, e) => a + e.q_count, 0);
const totalNoExpl = audit.reduce((a, e) => a + (e.q_no_explanation || 0), 0);
const totalNoAns = audit.reduce((a, e) => a + (e.q_no_answer || 0), 0);
const missingRegions = REGIONS.filter(r => !byRegion[r] || byRegion[r].length === 0);

L('# Informe de exámenes en Supabase');
L();
L(`Generado el ${new Date().toISOString().slice(0, 10)} desde la base de datos de producción.`);
L();
L('---');
L();
L('## Resumen ejecutivo');
L();
L('| Métrica | Valor |');
L('|---|---|');
L(`| Exámenes registrados | **${audit.length}** |`);
L(`| Activos (visibles en la app) | **${activeExams.length}** |`);
L(`| Con preguntas (utilizables) | **${withQ.length}** |`);
L(`| Sin preguntas | ${noQ.length} — ${emptyInactive.length} desactivados, **${emptyActive.length} activos** |`);
L(`| Total de preguntas | **${totalQ.toLocaleString('es-ES')}** |`);
L(`| Preguntas sin respuesta correcta | **${totalNoAns}** |`);
L(`| Preguntas sin explicación | **${totalNoExpl.toLocaleString('es-ES')}** |`);
L(`| Comunidades con exámenes | **${Object.keys(byRegion).length}** |`);
L(`| Comunidades sin ningún examen | **${missingRegions.length}** |`);
L();

L('## Cobertura por comunidad');
L();
L('| Comunidad | Exámenes | Activos | Con preguntas | Vacíos (activos) | Años (con preguntas) | Sin explicación |');
L('|---|---:|---:|---:|---:|---|---:|');
for (const region of REGIONS) {
  const list = byRegion[region] || [];
  if (list.length === 0) {
    L(`| ${region} | — | — | — | — | ❌ sin exámenes | — |`);
    continue;
  }
  const act = list.filter(e => e.is_active);
  const w = list.filter(e => e.q_count > 0);
  const ev = list.filter(e => e.q_count === 0 && e.is_active);
  const years = [...new Set(w.map(e => e.year))].sort();
  const yr = years.length ? (years.length === 1 ? `${years[0]}` : `${years[0]}–${years[years.length - 1]}`) : '—';
  const noExpl = list.reduce((a, e) => a + (e.q_no_explanation || 0), 0);
  const evCell = ev.length ? `⚠️ ${ev.length}` : '0';
  L(`| ${region} | ${list.length} | ${act.length} | ${w.length} | ${evCell} | ${yr} | ${noExpl || '—'} |`);
}
L();

L('---');
L();
L('## Detalle por comunidad');
L();

for (const region of REGIONS) {
  const list = byRegion[region] || [];
  L(`### ${region}`);
  L();
  if (list.length === 0) {
    L('**❌ Sin ningún examen en Supabase.**');
    L();
    continue;
  }

  const w = list.filter(e => e.q_count > 0);
  const v = list.filter(e => e.q_count === 0);
  L(`**${list.length} exámenes** — ${w.length} con preguntas, ${v.length} vacíos.`);
  L();

  // Por licencia
  L('| Licencia | Con preguntas | Años | Sin explicación |');
  L('|---|---:|---|---:|');
  for (const lic of ['PER', 'PNB', 'PY', 'CY']) {
    const licExams = w.filter(e => e.license_type === lic);
    if (licExams.length === 0) { L(`| ${lic} | 0 | — | — |`); continue; }
    const yrs = [...new Set(licExams.map(e => e.year))].sort();
    const ne = licExams.reduce((a, e) => a + (e.q_no_explanation || 0), 0);
    L(`| ${lic} | ${licExams.length} | ${yrs.join(', ')} | ${ne || '—'} |`);
  }
  L();

  // Exámenes con preguntas
  if (w.length > 0) {
    const grouped = {};
    for (const e of w) (grouped[e.license_type] ||= []).push(e);
    L('**Exámenes con preguntas:**');
    L();
    for (const lic of ['PER', 'PNB', 'PY', 'CY']) {
      if (!grouped[lic]) continue;
      const sorted = grouped[lic].sort((a, b) =>
        a.year - b.year || MONTHS.indexOf(a.month) - MONTHS.indexOf(b.month));
      const items = sorted.map(e => {
        const exp = expectedCount(e);
        const short = e.q_count < exp;
        const tag = short ? ` ⚠️${e.q_count}/${exp}` : '';
        const mod = isModule(e) ? '*' : '';
        return `${e.month || ''} ${e.year}${mod}${tag}`;
      });
      L(`- **${lic}** (${sorted.length}): ${items.join(' · ')}`);
    }
    L();
    if (w.some(isModule)) L('> `*` = examen por módulos (Genérico / Navegación), 20 preguntas por módulo.');
    if (w.some(e => e.q_count < expectedCount(e))) L('> `⚠️n/esperadas` = examen incompleto.');
    L();
  }

  if (v.length > 0) {
    const grouped = {};
    for (const e of v) (grouped[e.license_type] ||= []).push(e);
    L(`**Vacíos (${v.length})** — registrados sin preguntas, no utilizables:`);
    L();
    for (const lic of ['PER', 'PNB', 'PY', 'CY']) {
      if (!grouped[lic]) continue;
      const sorted = grouped[lic].sort((a, b) => a.year - b.year);
      L(`- **${lic}** (${sorted.length}): ${sorted.map(e => `${e.month || ''} ${e.year}`).join(' · ')}`);
    }
    L();
  }
}

L('---');
L();
L('## Comunidades sin ningún examen');
L();
if (missingRegions.length === 0) {
  L('Todas las comunidades tienen al menos un examen.');
} else {
  L(`**${missingRegions.length} comunidades** sin ningún examen en Supabase:`);
  L();
  for (const r of missingRegions) L(`- ❌ **${r}**`);
  L();
  L('> Sin litoral (se examinan por la convocatoria DGMM, no tienen exámenes propios):');
  L('> Aragón, Castilla-La Mancha, Castilla y León, Extremadura, La Rioja, Navarra.');
}
L();

L('---');
L();
L('## Paquetes locales: qué falta por subir');
L();
const ready = localPackages.filter(p => p.status === 'ready');
const review = localPackages.filter(p => p.status !== 'ready' && p.status !== 'failed');

function dbState(p) {
  const nr = normRegion(p.region);
  const ex = (byRegion[nr] || []).find(
    e => e.year === p.year && (e.month || '') === (p.month || '') && e.license_type === p.license
  );
  if (!ex) return { created: true, text: '🆕 No existe en BD' };
  if (ex.q_count > 0) return { created: false, text: `✅ Ya en BD (${ex.q_count} preguntas)` };
  return { created: false, text: `⚠️ En BD (ID:${ex.id}) sin preguntas` };
}

const readyNew = ready.filter(p => {
  const s = dbState(p);
  return s.created || s.text.includes('sin preguntas');
});
const readyDup = ready.filter(p => !readyNew.includes(p));

L(`### Pendientes de subir (${readyNew.length})`);
L();
if (readyNew.length === 0) {
  L('Nada pendiente.');
} else {
  L('| Paquete | Comunidad | Licencia | Preguntas | Estado en BD |');
  L('|---|---|---|---:|---|');
  for (const p of readyNew) {
    L(`| \`${p.id}\` | ${p.region} | ${p.license} | ${p.answers}/${p.expected} | ${dbState(p).text} |`);
  }
}
L();

if (readyDup.length > 0) {
  L(`### Ya presentes en BD (${readyDup.length}) — no hace falta volver a subirlos`);
  L();
  for (const p of readyDup) L(`- \`${p.id}\` — ${dbState(p).text}`);
  L();
}

if (review.length > 0) {
  L(`### Incompletos (${review.length}) — no se pueden subir todavía`);
  L();
  L('| Paquete | Comunidad | Licencia | Progreso | Bloqueo |');
  L('|---|---|---|---|---|');
  for (const p of review) {
    const pct = p.expected ? Math.round(100 * (p.answers || 0) / p.expected) : 0;
    let bloqueo;
    if (p.status === 'questions') bloqueo = 'Solo preguntas, sin respuestas';
    else if ((p.answers || 0) === p.expected) bloqueo = 'Preguntas con opciones incompletas';
    else bloqueo = `Faltan ${(p.expected || 0) - (p.answers || 0)} respuestas`;
    L(`| \`${p.id}\` | ${p.region} | ${p.license} | ${p.answers || 0}/${p.expected} (${pct}%) | ${bloqueo} |`);
  }
  L();
}

L('---');
L();
L('## Limpieza aplicada: exámenes sin preguntas');
L();
if (noQ.length === 0) {
  L('Se detectaron **20 exámenes registrados sin ninguna pregunta**, todos de Canarias.');
  L('Estaban activos, así que aparecían en la app sin contenido.');
  L();
  L('**Causa:** importaciones repetidas. 18 eran duplicados exactos de otro examen');
  L('(el original sí tiene sus preguntas) y 2 eran huérfanos reales:');
  L('CY Noviembre 2024 Lanzarote, módulos Genérico y Navegación.');
  L();
  L('**Acción aplicada:** se verificó que no tenían resultados, historial ni fallos de');
  L('usuarios asociados, se guardó un backup y **se borraron los 20 registros**.');
  L();
  L('Estado actual: **0 exámenes sin preguntas**. La base quedó con 491 exámenes,');
  L('todos con contenido.');
  L();
  L('Backup: `data/backups/exams-borrados-2026-12-05.json` (reversible con INSERT).');
  L();
  L('### Corrección en el código');
  L();
  L('Además se blindó la app para que no vuelva a ocurrir:');
  L();
  L('- **`js/main.js`** — la consulta usa `questions!inner(id)`, un INNER JOIN de PostgREST');
  L('  que descarta en el servidor los exámenes sin preguntas.');
  L('- **`js/exam.js`** — al iniciar un examen distingue *"error de conexión"* de');
  L('  *"este examen todavía no tiene preguntas disponibles"*.');
} else if (emptyActive.length > 0) {
  L(`⚠️ **${emptyActive.length} exámenes activos sin preguntas** — aparecen en la app sin contenido.`);
  L();
  L('| ID | Examen |');
  L('|---:|---|');
  for (const e of emptyActive.sort((a, b) => a.id - b.id)) {
    L(`| ${e.id} | ${e.title} |`);
  }
} else {
  L(`Ningún examen activo sin preguntas. Hay ${noQ.length} vacíos pero desactivados.`);
}
L();

L('---');
L();
L('## Anomalías');
L();
const anomalies = audit.filter(e => e.q_count > 0 && e.q_count !== expectedCount(e));
if (anomalies.length === 0) {
  L('Ninguna.');
} else {
  L(`**${anomalies.length} exámenes con un número de preguntas distinto del esperado:**`);
  L();
  L('| ID | Comunidad | Licencia | Fecha | Preguntas | Esperadas |');
  L('|---:|---|---|---|---:|---:|');
  for (const e of anomalies.sort((a, b) =>
    a.region.localeCompare(b.region) || a.year - b.year || a.id - b.id)) {
    L(`| ${e.id} | ${e.region} | ${e.license_type} | ${e.month || ''} ${e.year} | **${e.q_count}** | ${expectedCount(e)} |`);
  }
  L();
  L('> Un examen incompleto puede deberse a una importación a medias o a dos modelos en un solo registro.');
}
L();

mkdirSync('docs', { recursive: true });
writeFileSync('docs/INFORME-EXAMENES.md', lines.join('\n'), 'utf8');
console.log('Informe generado: docs/INFORME-EXAMENES.md');
console.log(`Líneas: ${lines.length}`);
console.log(`Pendientes de subir: ${readyNew.length}`);
console.log(`Anomalías: ${anomalies.length}`);
