#!/usr/bin/env node
/**
 * Sube el PDF al bucket `exams` y, solo después, inserta el examen y sus
 * preguntas en Supabase. Pensado para ejecutarse únicamente cuando el
 * informe del agente está en estado "ok".
 */
import 'dotenv/config';
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { uploadExamToSupabase } from '../supabase-uploader.js';

const [examPath, metaPath, pdfPath] = process.argv.slice(2);
if (!examPath || !metaPath) {
  console.error('Uso: node upload.mjs <exam.json> <meta.json> [pdf]');
  process.exit(1);
}

const questions = JSON.parse(fs.readFileSync(examPath, 'utf8'));
const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Faltan VITE_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en .env');
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const slug = (s) => String(s || '')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

let pdfUrl = meta.pdf_url || null;
if (pdfPath && fs.existsSync(pdfPath)) {
  const storagePath = [
    meta.license_type.toLowerCase(),
    slug(meta.region),
    meta.year,
    `${slug(meta.title)}.pdf`,
  ].join('/');

  const { error } = await supabase.storage
    .from('exams')
    .upload(storagePath, fs.readFileSync(pdfPath), { contentType: 'application/pdf', upsert: true });
  if (error) {
    console.error(`Error subiendo PDF: ${error.message}`);
    process.exit(1);
  }
  pdfUrl = supabase.storage.from('exams').getPublicUrl(storagePath).data.publicUrl;
}

const result = await uploadExamToSupabase({
  title: meta.title,
  region: meta.region,
  year: meta.year,
  month: meta.month,
  pdfUrl,
  licenseType: meta.license_type,
}, questions);

process.stdout.write(`${JSON.stringify({ pdfUrl, ...result }, null, 2)}\n`);
