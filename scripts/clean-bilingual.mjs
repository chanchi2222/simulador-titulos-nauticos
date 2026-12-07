/**
 * Limpia el texto bilingüe residual en las preguntas de Cataluña.
 * Ejemplos que corrige:
 *   "Per a bloquejar el barbotí./ Para bloquear el barbotén."
 *      → "Para bloquear el barbotén."
 *   "Error de paral·laxi./ Error de paralaje."
 *      → "Error de paralaje."
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const DRY = !process.argv.includes('--apply');

const sb = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

// Separador bilingüe: barra precedida opcionalmente de . ? ! y seguida de
// espacio y mayúscula o "¿"
const BILINGUE = /(?:\s*[.?!]\s*)?\/\s+(?=[A-ZÁÉÍÓÚÑ¿])/;

/**
 * Si el texto es bilingüe "català / castellano", devuelve el castellano.
 * Si no, devuelve null (no hay nada que cambiar).
 */
function extraerCastellano(s) {
  if (!s) return null;
  const partes = s.split(BILINGUE).map(x => x.trim()).filter(Boolean);
  if (partes.length < 2) return null;

  const ultimo = partes[partes.length - 1];
  if (ultimo.length < 3) return null;

  // Si queda alguna barra interna sospechosa, no tocar
  if (/\/\s+[A-ZÁÉÍÓÚÑ¿]/.test(ultimo)) return null;

  return ultimo.replace(/\.$/, '').trim();
}

// ── Recorrer preguntas de Cataluña ──────────────────────────────────────
const { data: exams } = await sb.from('exams')
  .select('id').eq('region', 'Cataluña').eq('is_active', true);

const examIds = exams.map(e => e.id);
console.log(`Exámenes: ${examIds.length}${DRY ? '  (MODO PRUEBA)' : '  (APLICANDO)'}\n`);

let revisadas = 0, cambios = 0, ejemplos = [];

for (const examId of examIds) {
  const { data: qs } = await sb.from('questions')
    .select('id, question_text, options, explanation')
    .eq('exam_id', examId);

  for (const q of qs || []) {
    revisadas++;
    const nuevo = {};
    let tocada = false;

    // Texto de la pregunta
    const t = extraerCastellano(q.question_text || '');
    if (t && t !== q.question_text) { nuevo.question_text = t; tocada = true; }

    // Opciones
    const o = q.options || {};
    const ops = {};
    let opTocada = false;
    for (const k of ['a', 'b', 'c', 'd']) {
      const orig = String(o[k] || '');
      const limpio = extraerCastellano(orig);
      if (limpio && limpio !== orig) { ops[k] = limpio; opTocada = true; }
      else ops[k] = orig;
    }
    if (opTocada) { nuevo.options = ops; tocada = true; }

    if (!tocada) continue;
    cambios++;

    if (ejemplos.length < 5) {
      ejemplos.push({
        antes: (q.question_text || '').substring(0, 80),
        opAntes: String(o.b || o.a || '').substring(0, 90),
        opDespues: String(ops.b || ops.a || '').substring(0, 90),
      });
    }

    if (!DRY) {
      await sb.from('questions').update(nuevo).eq('id', q.id);
    }
  }
}

console.log(`Preguntas revisadas: ${revisadas}`);
console.log(`Con cambios: ${cambios}`);

if (ejemplos.length) {
  console.log('\n=== EJEMPLOS ===');
  ejemplos.forEach(e => {
    console.log(`  ANTES:   ${e.opAntes}`);
    console.log(`  DESPUÉS: ${e.opDespues}\n`);
  });
}
