#!/usr/bin/env node
/**
 * Genera el SQL de un examen usando el generador del proyecto
 * (scripts/supabase-uploader.js), que ya respeta el esquema real:
 * options jsonb, correct_index integer, question_order, license_type enum.
 */
import fs from 'node:fs';
import { generateSQLFile } from '../supabase-uploader.js';

const [examPath, metaPath, outDir] = process.argv.slice(2);
if (!examPath || !metaPath) {
  console.error('Uso: node make-sql.mjs <exam.json> <meta.json> [outDir]');
  process.exit(1);
}

const questions = JSON.parse(fs.readFileSync(examPath, 'utf8'));
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

const file = generateSQLFile({
  title: meta.title,
  region: meta.region,
  year: meta.year,
  month: meta.month,
  pdfUrl: meta.pdf_url || '',
  licenseType: meta.license_type,
}, questions, outDir || undefined);

process.stdout.write(`${file}\n`);
