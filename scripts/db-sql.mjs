#!/usr/bin/env node
// Ejecuta SQL contra el proyecto Supabase vía Management API.
// Uso: node scripts/db-sql.mjs "select 1"   |   echo "..." | node scripts/db-sql.mjs
import fs from 'fs';
import path from 'path';

const root = path.resolve(import.meta.dirname, '..');
const env = Object.fromEntries(
  fs.readFileSync(path.join(root, '.env'), 'utf8')
    .split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])
);

const ref = env.SUPABASE_PROJECT_REF || 'lizdcgchdwoejgvsywnn';
const token = env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error('Falta SUPABASE_ACCESS_TOKEN en .env');
  process.exit(1);
}

const sql = process.argv.slice(2).join(' ') || fs.readFileSync(0, 'utf8');
if (!sql.trim()) {
  console.error('Falta SQL');
  process.exit(1);
}

const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: sql }),
});

const text = await res.text();
if (!res.ok) {
  console.error('HTTP', res.status, text.slice(0, 2000));
  process.exit(1);
}
console.log(text);
