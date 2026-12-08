#!/usr/bin/env node
/**
 * scripts/quality-report.mjs
 * Revisa la calidad del banco de preguntas en Supabase.
 *
 * Uso:  node scripts/quality-report.mjs [--json]
 *
 * Mira:
 *  - preguntas duplicadas (texto normalizado)
 *  - sin explicación
 *  - correct_index fuera de rango o con menos de 4 opciones
 *  - módulos que no existen en el temario de js/config.js
 *  - exámenes sin preguntas
 *
 * Solo necesita VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (.env).
 * No escribe nada: es un informe.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadEnv() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) throw new Error('Falta .env en la raíz del proyecto');
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

const env = loadEnv();
const url = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY');

const headers = { apikey: key, Authorization: `Bearer ${key}` };

async function fetchAll(table, select, pageSize = 1000) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const res = await fetch(`${url}/rest/v1/${table}?select=${select}`, {
      headers: { ...headers, Range: `${from}-${from + pageSize - 1}` }
    });
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
    const batch = await res.json();
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

const normalize = (text) => String(text || '')
  .toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

async function main() {
  console.log('Leyendo preguntas…');
  const questions = await fetchAll('questions', 'id,exam_id,question_text,options,correct_index,module,explanation,image_url,license_type');
  const exams = await fetchAll('exams', 'id,title,license_type,is_active').catch(() => []);

  console.log(`  ${questions.length} preguntas, ${exams.length} exámenes`);

  const { LICENSE_CONFIGS } = await import(pathToFileURL(path.join(root, 'js/config.js')).href);
  const knownTopics = new Set();
  for (const cfg of Object.values(LICENSE_CONFIGS || {})) {
    for (const topic of cfg.topics || []) {
      const name = typeof topic === 'string' ? topic : topic.name;
      if (name) knownTopics.add(normalize(name));
    }
  }

  const duplicates = new Map();
  const noExplanation = [];
  const noExplanationByModule = new Map();
  const badOptions = [];
  const unknownModule = [];
  const perModule = new Map();

  for (const q of questions) {
    // Duplicado = mismo texto normalizado dentro de la misma licencia.
    const norm = normalize(q.question_text);
    if (norm) {
      const key = `${q.license_type || 'PER'}|${norm}`;
      const entry = duplicates.get(key) || { ids: [], exams: new Set(), license: q.license_type || 'PER' };
      entry.ids.push(q.id);
      if (q.exam_id != null) entry.exams.add(q.exam_id);
      duplicates.set(key, entry);
    }

    if (!q.explanation || !String(q.explanation).trim()) {
      noExplanation.push(q.id);
      const mod = q.module || '(vacío)';
      noExplanationByModule.set(mod, (noExplanationByModule.get(mod) || 0) + 1);
    }

    const optionCount = Array.isArray(q.options) ? q.options.length : 0;
    if (optionCount !== 4) badOptions.push({ id: q.id, options: optionCount });
    if (typeof q.correct_index !== 'number' || q.correct_index < 0 || q.correct_index >= (optionCount || 4)) {
      badOptions.push({ id: q.id, correct_index: q.correct_index, options: optionCount });
    }

    const mod = normalize(q.module || '');
    perModule.set(q.module || '(vacío)', (perModule.get(q.module || '(vacío)') || 0) + 1);
    if (knownTopics.size && mod && !knownTopics.has(mod)) unknownModule.push({ id: q.id, module: q.module });
  }

  const dupEntries = [...duplicates.entries()].filter(([, e]) => e.ids.length > 1);
  const sameExamRepeats = dupEntries.filter(([, e]) => e.exams.size === 1).length;
  const crossExamRepeats = dupEntries.filter(([, e]) => e.exams.size > 1).length;
  const redundantCopies = dupEntries.reduce((sum, [, e]) => sum + (e.ids.length - 1), 0);

  const questionsByExam = new Map();
  for (const q of questions) {
    if (q.exam_id != null) questionsByExam.set(q.exam_id, (questionsByExam.get(q.exam_id) || 0) + 1);
  }
  const emptyExams = exams.filter(e => !questionsByExam.get(e.id)).map(e => ({ id: e.id, title: e.title }));

  const report = {
    generado: new Date().toISOString(),
    totales: { preguntas: questions.length, examenes: exams.length },
    duplicadas: dupEntries.length,
    copiasRedundantes: redundantCopies,
    repetidasMismoExamen: sameExamRepeats,
    sinExplicacion: noExplanation.length,
    opcionesIncorrectas: badOptions.length,
    moduloDesconocido: unknownModule.length,
    examenesVacios: emptyExams.length,
    detalle: {
      gruposDuplicados: dupEntries
        .sort((a, b) => b[1].ids.length - a[1].ids.length)
        .slice(0, 30)
        .map(([key, e]) => ({
          text: key.split('|')[1].slice(0, 90),
          license: e.license,
          count: e.ids.length,
          exams: e.exams.size,
          ids: e.ids.slice(0, 10)
        })),
      sinExplicacion: noExplanation.slice(0, 50),
      sinExplicacionPorModulo: [...noExplanationByModule.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)
        .map(([modulo, count]) => ({ modulo, count })),
      opcionesIncorrectas: badOptions.slice(0, 50),
      moduloDesconocido: unknownModule.slice(0, 50),
      examenesVacios: emptyExams.slice(0, 50),
      modulos: [...perModule.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)
        .map(([modulo, count]) => ({ modulo, count }))
    }
  };

  const outFile = path.join(root, 'scripts', 'quality-report.json');
  fs.writeFileSync(outFile, JSON.stringify(report, null, 2));

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('');
  console.log(`Grupos duplicados (misma licencia): ${report.duplicadas}`);
  console.log(`  · dentro del mismo examen        : ${report.repetidasMismoExamen}`);
  console.log(`  · repetidas entre exámenes       : ${crossExamRepeats}`);
  console.log(`  · copias sobrantes en total      : ${report.copiasRedundantes}`);
  console.log(`Sin explicación      : ${report.sinExplicacion}`);
  console.log(`Opciones mal formadas: ${report.opcionesIncorrectas}`);
  console.log(`Módulo fuera del temario: ${report.moduloDesconocido}`);
  console.log(`Exámenes sin preguntas  : ${report.examenesVacios}`);
  console.log('');
  console.log('Sin explicación por módulo:');
  for (const { modulo, count } of report.detalle.sinExplicacionPorModulo.slice(0, 6)) {
    console.log(`  ${String(count).padStart(5)}  ${modulo}`);
  }
  console.log('');
  console.log('Módulos más cargados:');
  for (const { modulo, count } of report.detalle.modulos.slice(0, 8)) {
    console.log(`  ${String(count).padStart(5)}  ${modulo}`);
  }
  console.log('');
  console.log(`Detalle completo en ${path.relative(root, outFile)}`);
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
