/**
 * Genera explicaciones para las preguntas de un examen concreto.
 * Uso: node scripts/generate-explanations.mjs <examId> [--apply]
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error('❌ Falta OPENROUTER_API_KEY en el entorno (.env)'); process.exit(1); }
const MODEL = 'deepseek/deepseek-v4.1-flash';   // rápido y barato

const sb = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const examId = process.argv[2];
const apply = process.argv.includes('--apply');

const { data: exam } = await sb.from('exams')
  .select('id, title, license_type').eq('id', examId).single();

const { data: qs } = await sb.from('questions')
  .select('id, question_order, question_text, options, correct_index, module')
  .eq('exam_id', examId)
  .order('question_order');

console.log(`Examen: ${exam.title} (${exam.license_type})`);
console.log(`Preguntas: ${qs.length}\n`);

// Preparar lote en JSON compacto
function preparar(q, i) {
  const o = q.options || {};
  const opts = Array.isArray(o) ? o : [o.a, o.b, o.c, o.d];
  return {
    n: q.question_order,
    t: (q.question_text || '').replace(/\s+/g, ' ').substring(0, 400),
    o: opts.map(x => String(x || '').substring(0, 150)),
    r: q.correct_index,
    m: q.module,
  };
}

const lote = qs.slice(0, 15).map(preparar);

const prompt = `Eres profesor de titulaciones náuticas de recreo en España.
Para cada pregunta, escribe una explicación BREVE (1-2 frases, máximo 200 caracteres)
que justifique por qué la opción marcada es la correcta.

Estilo: directo, técnico, sin repetir el enunciado. En español.

Preguntas (JSON):
${JSON.stringify(lote)}

Responde SOLO con un array JSON:
[{"n":1,"e":"explicación"},{"n":2,"e":"explicación"}]`;

console.log('Consultando al modelo...\n');

const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${KEY}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    model: MODEL,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 3500,
    reasoning: { enabled: false },
    temperature: 0.2,
  }),
  signal: AbortSignal.timeout(180000),
});

if (!res.ok) {
  console.error('HTTP', res.status, (await res.text()).substring(0, 400));
  process.exit(1);
}

const j = await res.json();
const content = j.choices?.[0]?.message?.content || '';
console.log(`Modelo: ${j.model}`);
console.log(`Coste: $${j.usage?.cost ?? '?'} | tokens: ${j.usage?.total_tokens}`);

console.log('--- RESPUESTA CRUDA (300 chars) ---');
console.log(JSON.stringify(content.substring(0,300)));
console.log('---');
let explicaciones = [];
try {
  explicaciones = JSON.parse(content.replace(/^```json?\n?/, '').replace(/\n?```$/, '').trim());
} catch {
  const m = content.match(/\[[\s\S]*\]/);
  if (m) { try { explicaciones = JSON.parse(m[0]); } catch {} }
}

console.log(`Explicaciones recibidas: ${explicaciones.length}\n`);

explicaciones.slice(0, 4).forEach(ex => {
  const q = qs.find(x => x.question_order === ex.n);
  console.log(`P${ex.n}:`);
  console.log(`  Q: ${(q?.question_text || '').substring(0, 90)}`);
  console.log(`  ✅ ${ex.e?.substring(0, 160)}`);
  console.log('');
});

if (apply && explicaciones.length) {
  let n = 0;
  for (const ex of explicaciones) {
    const q = qs.find(x => x.question_order === ex.n);
    if (!q || !ex.e) continue;
    const { error } = await sb.from('questions')
      .update({ explanation: ex.e.trim() }).eq('id', q.id);
    if (!error) n++;
  }
  console.log(`✅ Aplicadas: ${n}`);
} else {
  console.log('(Modo prueba — añade --apply para guardar)');
}




