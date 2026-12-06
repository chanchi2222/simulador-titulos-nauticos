#!/usr/bin/env node
/**
 * fix-empty-sql.mjs — Genera el SQL para desactivar exámenes sin preguntas.
 */
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'fs';

const audit = JSON.parse(readFileSync('data/imports/supabase-audit.json', 'utf8'));
const empties = audit.filter(e => e.q_count === 0);

const lines = [];
const L = s => lines.push(s);

L('-- ============================================================');
L('-- Desactivar exámenes sin preguntas');
L(`-- ${empties.length} registros, todos de Canarias`);
L('-- ============================================================');
L('--');
L('-- Por qué: la app carga TODOS los exámenes con is_active = true');
L('-- (js/main.js) sin comprobar si tienen preguntas. Estos registros');
L('-- aparecen en la lista pero al abrirlos no hay nada que responder.');
L('--');
L('-- Desactivar es reversible (is_active = true para restaurar).');
L('-- ============================================================');
L();
L('-- 1. Ver el estado actual');
L('SELECT e.id, e.title, e.is_active,');
L('       (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) AS preguntas');
L('FROM exams e');
L('WHERE e.id IN (');
L(empties.map(e => `  ${e.id}`).join(',\n'));
L(')');
L('ORDER BY e.id;');
L();
L('-- 2. Desactivar los que NO tienen preguntas');
L('UPDATE exams SET is_active = false');
L('WHERE id IN (');
L(empties.map(e => `  ${e.id}`).join(',\n'));
L(')');
L('  AND NOT EXISTS (');
L('    SELECT 1 FROM questions q WHERE q.exam_id = exams.id');
L('  );');
L();
L('-- 3. Comprobar que no queda ninguno activo y vacío');
L('SELECT COUNT(*) AS activos_sin_preguntas');
L('FROM exams e');
L('WHERE e.is_active = true');
L('  AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id);');
L();
L('-- 4. (Opcional) Revertir');
L('-- UPDATE exams SET is_active = true WHERE id IN (');
L(empties.map(e => `--   ${e.id}`).join(',\n'));
L('-- );');
L();

writeFileSync('scripts/generated-sql/fix-empty-exams.sql', lines.join('\n'), 'utf8');
console.log(`SQL generado con ${empties.length} IDs: scripts/generated-sql/fix-empty-exams.sql`);
