#!/usr/bin/env node
/**
 * analyze-gaps.mjs - Genera informe de gaps entre Supabase y paquetes locales
 */
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'fs';
import { readdirSync, existsSync } from 'fs';
import path from 'path';

// Leer auditoría de Supabase
const audit = JSON.parse(readFileSync('data/imports/supabase-audit.json', 'utf8'));

// Leer paquetes locales en data/imports
const importsDir = 'data/imports';
const localPackages = [];
for (const name of readdirSync(importsDir)) {
  const reviewPath = path.join(importsDir, name, 'review.json');
  if (!existsSync(reviewPath)) continue;
  const review = JSON.parse(readFileSync(reviewPath, 'utf8'));
  const meta = JSON.parse(readFileSync(path.join(importsDir, name, 'meta.json'), 'utf8'));
  localPackages.push({ id: name, ...meta, status: review.status, answers: review.answers, expected: review.expected });
}

// Resumen de lo que hay en Supabase por región/tipo
const inDB = new Map(); // key: "region|year|month|license"
for (const e of audit) {
  const key = `${e.region}|${e.year}|${e.month || ''}|${e.license_type}`;
  inDB.set(key, { ...e });
}

console.log('='.repeat(70));
console.log('INFORME DE GAPS: SUPABASE vs PAQUETES LOCALES');
console.log('='.repeat(70));

// 1. Lo que está en DB con preguntas
console.log('\n✅ EN SUPABASE CON PREGUNTAS (listos para usar en la app):');
const withQuestions = audit.filter(e => e.q_count > 0).sort((a, b) => a.region.localeCompare(b.region));
const byRegionDB = {};
for (const e of withQuestions) {
  if (!byRegionDB[e.region]) byRegionDB[e.region] = [];
  byRegionDB[e.region].push(e);
}
for (const [region, list] of Object.entries(byRegionDB).sort()) {
  console.log(`\n  📍 ${region} (${list.length} exámenes con preguntas)`);
  for (const e of list) {
    console.log(`     ID:${e.id} ${e.license_type} ${e.month || ''} ${e.year} → ${e.q_count} preguntas`);
  }
}

// 2. En DB sin preguntas
const noQuestions = audit.filter(e => e.q_count === 0);
console.log(`\n\n⚠️  EN SUPABASE SIN PREGUNTAS (${noQuestions.length} exámenes vacíos):`);
const byRegionEmpty = {};
for (const e of noQuestions) {
  if (!byRegionEmpty[e.region]) byRegionEmpty[e.region] = 0;
  byRegionEmpty[e.region]++;
}
for (const [r, n] of Object.entries(byRegionEmpty).sort()) {
  console.log(`   ${r}: ${n} exámenes sin preguntas`);
}

// 3. Paquetes locales listos (ready) no subidos
console.log('\n\n📦 PAQUETES LOCALES READY (candidatos a subir):');
const readyLocal = localPackages.filter(p => p.status === 'ready');
for (const p of readyLocal) {
  const key = `${p.region}|${p.year}|${p.month || ''}|${p.license_type}`;
  const inSupabase = inDB.has(key);
  const dbEntry = inDB.get(key);
  const hasQ = dbEntry && dbEntry.q_count > 0;
  const statusIcon = hasQ ? '✅ ya tiene preguntas en BD' : (inSupabase ? '⚠️  está en BD pero sin preguntas' : '🆕 NO está en BD');
  console.log(`   ${p.region} ${p.license_type} ${p.month || ''} ${p.year} → ${p.answers}/${p.expected} resp. | ${statusIcon}`);
}

// 4. Paquetes locales en review (pendientes)
console.log('\n\n🔍 PAQUETES LOCALES EN REVIEW (incompletos):');
const reviewLocal = localPackages.filter(p => p.status !== 'ready' && p.status !== 'failed');
for (const p of reviewLocal) {
  const pct = p.expected ? Math.round(100 * (p.answers || 0) / p.expected) : 0;
  console.log(`   ${p.id}: ${p.status} ${p.answers || 0}/${p.expected} (${pct}%)`);
}

// 5. Regiones sin ningún examen en DB
const regionsInDB = [...new Set(audit.map(e => e.region))];
const regionsAll = ['Andalucía', 'Aragón', 'Asturias', 'Islas Baleares', 'Islas Canarias', 'Cantabria',
  'Castilla-La Mancha', 'Castilla y León', 'Cataluña', 'Ceuta', 'Comunidad Valenciana',
  'Extremadura', 'Galicia', 'La Rioja', 'Madrid', 'Melilla', 'Murcia', 'Navarra', 'País Vasco'];
const missing = regionsAll.filter(r => !regionsInDB.includes(r));
console.log(`\n\n❌ REGIONES SIN NINGÚN EXAMEN EN SUPABASE: ${missing.length}`);
for (const r of missing) console.log(`   - ${r}`);

// 6. Resumen ejecutivo
console.log('\n' + '='.repeat(70));
console.log('RESUMEN');
console.log('='.repeat(70));
console.log(`Total exámenes en BD:     ${audit.length}`);
console.log(`Con preguntas:            ${withQuestions.length}`);
console.log(`Sin preguntas:            ${noQuestions.length}`);
console.log(`Regiones con datos:       ${regionsInDB.length}`);
console.log(`Regiones sin datos:       ${missing.length} (${missing.join(', ')})`);
console.log(`Paquetes locales ready:   ${readyLocal.length}`);
console.log(`Paquetes locales review:  ${reviewLocal.length}`);

const toUpload = readyLocal.filter(p => {
  const key = `${p.region}|${p.year}|${p.month || ''}|${p.license_type}`;
  const e = inDB.get(key);
  return !e || e.q_count === 0;
});
console.log(`\nCandidatos a subir ahora: ${toUpload.length}`);
for (const p of toUpload) {
  console.log(`  ➤ ${p.id}`);
}
