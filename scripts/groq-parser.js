/**
 * scripts/groq-parser.js
 * Envía el texto extraído del PDF a Groq (Llama 3) y recibe las preguntas
 * estructuradas en el formato exacto de la tabla `questions` de Supabase.
 *
 * Necesita la variable de entorno: GROQ_API_KEY
 * Obtén tu clave gratuita en: https://console.groq.com
 */

const GROQ_API_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL        = 'qwen/qwen3.8-27b';

/**
 * Divide el texto del PDF en fragmentos manejables para la IA.
 * Los PDFs de examen son cortos, pero por si acaso.
 * @param {string} text
 * @param {number} maxChars
 * @returns {string[]}
 */
function chunkText(text, maxChars = 1800) {
  if (text.length <= maxChars) return [text];
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    // Cortar en salto de línea para no partir preguntas
    let end = start + maxChars;
    if (end < text.length) {
      const lastNewline = text.lastIndexOf('\n', end);
      if (lastNewline > start) end = lastNewline;
    }
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

/**
 * Llama a la API de Groq con el texto del examen.
 * @param {string} text - Texto extraído del PDF
 * @param {object} examMeta - { region, year, month, licenseType }
 * @returns {Promise<Array>} Array de preguntas en formato Supabase
 */
export async function parseExamWithGroq(text, examMeta) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('Falta GROQ_API_KEY en las variables de entorno');

  const { region, year, month, licenseType = 'PER' } = examMeta;
  const chunks = chunkText(text);
  const allQuestions = [];

  for (let i = 0; i < chunks.length; i++) {
    if (chunks.length > 1) {
      console.log(`🤖 Procesando fragmento ${i + 1}/${chunks.length} con Groq...`);
      if (i > 0) {
        console.log('   ⏳ Esperando 65s...');
        await new Promise(r => setTimeout(r, 65000));
      }
    } else {
      console.log(`🤖 Procesando examen con Groq (Qwen 3.8-27B)...`);
    }

    const prompt = buildPrompt(chunks[i], examMeta);
    const questions = await callGroq(apiKey, prompt);
    allQuestions.push(...questions);
  }

  // Asignar question_order secuencial si no viene del modelo
  return allQuestions.map((q, idx) => ({
    ...q,
    question_order: q.question_order ?? idx + 1,
    license_type: licenseType,
  }));
}

/**
 * Construye el prompt para Groq.
 */
function buildPrompt(text, { region, year, licenseType }) {
  return `Eres un experto en exámenes náuticos españoles. Tu tarea es extraer TODAS las preguntas de este examen oficial de ${licenseType} de ${region} (${year}).

INSTRUCCIONES ESTRICTAS:
1. Extrae TODAS las preguntas, sin saltarte ninguna.
2. Las opciones siempre son 4 (a, b, c, d).
3. correct_index es 0 para 'a', 1 para 'b', 2 para 'c', 3 para 'd'.
4. module debe ser UNO de estos valores exactos según el tema de la pregunta:
   - "Nomenclatura náutica"
   - "Elementos de amarre y fondeo"
   - "Seguridad"
   - "Legislación"
   - "Balizamiento"
   - "Reglamento (RIPA)"
   - "Maniobra"
   - "Emergencias en el mar"
   - "Meteorología"
   - "Teoría de la navegación"
   - "Carta de navegación"
5. explanation debe ser una explicación breve y clara de por qué la respuesta es correcta.
6. Responde ÚNICAMENTE con un array JSON válido, sin texto adicional.

FORMATO DE CADA PREGUNTA:
{
  "question_order": 1,
  "question_text": "Texto completo de la pregunta",
  "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
  "correct_index": 0,
  "module": "Balizamiento",
  "explanation": "Explicación de por qué la respuesta A es correcta"
}

TEXTO DEL EXAMEN:
${text}

Responde SOLO con el array JSON:`;
}

/**
 * Llama a la API de Groq y parsea la respuesta.
 */
async function callGroq(apiKey, prompt) {
  const response = await fetch(GROQ_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 850,
      // Desactivar el thinking de Qwen para evitar tokens extra que truncan la respuesta
      ...(MODEL.includes('qwen') ? { reasoning_format: 'hidden' } : {}),
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error ${response.status}: ${err}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('Groq no devolvió contenido');

  // Parsear el JSON — tolerante a respuestas truncadas
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    // Intentar extraer el array aunque esté truncado:
    // buscar objetos JSON completos dentro del texto
    const objectMatches = content.match(/\{[^{}]*"question_text"[^{}]*"options"[^{}]*\}/g);
    if (objectMatches && objectMatches.length > 0) {
      try {
        parsed = objectMatches.map(s => JSON.parse(s));
        console.log(`   ⚠️  JSON truncado — recuperadas ${parsed.length} preguntas completas`);
      } catch {
        // Si falla, intentar con el array parcial
        const arrayMatch = content.match(/\[[\s\S]*/);
        if (arrayMatch) {
          const partial = arrayMatch[0].replace(/,\s*$/, '').replace(/,\s*\{[^}]*$/, '') + ']';
          try { parsed = JSON.parse(partial); } catch { parsed = []; }
        }
      }
    }
    if (!parsed || (Array.isArray(parsed) && parsed.length === 0)) {
      throw new Error(`No se pudo parsear la respuesta de Groq: ${content.slice(0, 200)}`);
    }
  }

  const questions = Array.isArray(parsed) ? parsed : (parsed.questions || parsed.preguntas || []);

  // Validar y limpiar cada pregunta
  return questions
    .filter(q => q.question_text && Array.isArray(q.options) && q.options.length === 4)
    .map(q => ({
      question_text:  String(q.question_text).trim(),
      options:        q.options.map(o => String(o).trim()),
      correct_index:  Number(q.correct_index) || 0,
      module:         String(q.module || 'General').trim(),
      explanation:    q.explanation ? String(q.explanation).trim() : null,
      question_order: q.question_order ? Number(q.question_order) : null,
      original_answer: null,
      image_url:      null,
    }));
}
