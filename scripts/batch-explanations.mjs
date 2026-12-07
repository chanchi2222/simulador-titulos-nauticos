/**
 * Genera explicaciones para TODOS los exámenes de una región.
 * Uso: node scripts/batch-explanations.mjs [region]
 *
 * Modelo: deepseek-v4.1-flash con razonamiento DESACTIVADO
 * (si se deja activado consume todos los tokens y devuelve vacío).
 */

import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error('❌ Falta OPENROUTER_API_KEY en el entorno (.env)'); process.exit(1); }
// Primero el modelo de pago (barato y fiable). Si no hay crédito (HTTP 402),
// cae a modelos gratuitos (50 peticiones/día).
const MODELOS = [
  'deepseek/deepseek-v4.1-flash',
  'google/gemma-3-12b-it',
  'mistralai/mistral-small-3.2-24b-instruct',
];
const REGION = process.argv[2] || 'Cataluña';
const LOTE = 15;

const sb = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const { data: exams } = await sb.from('exams')
  .select('id, title').eq('region', REGION).eq('is_active', true).order('id');

console.log(`Región: ${REGION} · ${exams.length} exámenes\n`);

let totalOk = 0, totalFail = 0, coste = 0;

for (const exam of exams) {
  const { data: qs } = await sb.from('questions')
    .select('id, question_order, question_text, options, correct_index, module')
    .eq('exam_id', exam.id)
    .is('explanation', null)
    .order('question_order');

  if (!qs?.length) {
    console.log(`⏭️  ${exam.title} — ya tiene todas las explicaciones`);
    continue;
  }

  process.stdout.write(`${exam.title.substring(0, 45).padEnd(46)} ${String(qs.length).padStart(3)}Q `);

  let ok = 0;

  for (let i = 0; i < qs.length; i += LOTE) {
    const trozo = qs.slice(i, i + LOTE);

    const payload = trozo.map(q => {
      const o = q.options || {};
      const opts = Array.isArray(o) ? o : [o.a, o.b, o.c, o.d];
      return {
        n: q.question_order,
        t: (q.question_text || '').replace(/\s+/g, ' ').substring(0, 350),
        o: opts.map(x => String(x || '').substring(0, 120)),
        r: q.correct_index,
      };
    });

    const prompt = `Eres profesor de titulaciones náuticas de recreo en España.
Para cada pregunta escribe una explicación BREVE (1-2 frases, máximo 180 caracteres)
que justifique por qué la opción marcada (índice r: 0=a, 1=b, 2=c, 3=d) es la correcta.
Directo, técnico, en español. No repitas el enunciado.

Preguntas:
${JSON.stringify(payload)}

Responde SOLO con un array JSON: [{"n":1,"e":"..."}]`;

    try {
      let j = null;

      // Probar modelos en orden hasta que uno responda
      for (const modelo of MODELOS) {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: modelo,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 3500,
            temperature: 0.2,
            reasoning: { enabled: false },
          }),
          signal: AbortSignal.timeout(180000),
        });

        if (res.status === 402) continue;          // sin crédito → siguiente modelo
        if (!res.ok) continue;

        const candidato = await res.json();
        const cont = candidato.choices?.[0]?.message?.content || '';
        if (cont.trim().length > 5) { j = candidato; break; }
      }

      if (!j) { process.stdout.write(' [sin modelo] '); continue; }
      coste += j.usage?.cost || 0;

      const content = j.choices?.[0]?.message?.content || '';
      let expl = [];
      try { expl = JSON.parse(content.replace(/^```json?\n?/, '').replace(/\n?```$/, '').trim()); }
      catch { const m = content.match(/\[[\s\S]*\]/); if (m) { try { expl = JSON.parse(m[0]); } catch {} } }

      for (const ex of expl) {
        const q = trozo.find(x => x.question_order === ex.n);
        if (!q || !ex.e || ex.e.trim().length < 10) continue;
        const { error } = await sb.from('questions')
          .update({ explanation: ex.e.trim().substring(0, 400) }).eq('id', q.id);
        if (!error) ok++;
      }
    } catch (e) {
      console.log(`\n   error: ${e.message}`);
    }

    await new Promise(r => setTimeout(r, 400));
  }

  totalOk += ok;
  totalFail += (qs.length - ok);
  console.log(`→ ${ok}/${qs.length}`);
}

console.log(`\n${'='.repeat(60)}`);
console.log(`Explicaciones generadas: ${totalOk}`);
console.log(`Sin generar: ${totalFail}`);
console.log(`Coste total: $${coste.toFixed(4)}`);

