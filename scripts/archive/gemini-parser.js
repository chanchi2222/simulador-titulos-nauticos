/**
 * scripts/gemini-parser.js
 * Extrae preguntas de un examen náutico usando Google Gemini Flash (GRATIS).
 *
 * Límites plan gratuito:
 *   - 1500 peticiones/día
 *   - 1.000.000 tokens/minuto
 *   - 32.768 tokens de salida por petición
 *
 * Obtén tu clave gratuita en: https://aistudio.google.com
 * Añade al .env: GEMINI_API_KEY=AIza...
 */

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent';

/**
 * Extrae preguntas de un examen usando Gemini Flash.
 * Puede procesar el examen completo en una sola petición (sin fragmentos).
 *
 * @param {string} text     - Texto extraído del PDF
 * @param {object} examMeta - { region, year, month, licenseType }
 * @returns {Promise<Array>} Array de preguntas en formato Supabase
 */
export async function parseExamWithGemini(text, examMeta) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY en las variables de entorno');

  const { region, year, month, licenseType = 'PER' } = examMeta;

  console.log(`🤖 Procesando examen con Google Gemini Flash...`);

  const prompt = buildPrompt(text, { region, year, licenseType });
  const questions = await callGemini(apiKey, prompt);

  return questions.map((q, idx) => ({
    ...q,
    question_order: q.question_order ?? idx + 1,
    license_type: licenseType,
  }));
}

function buildPrompt(text, { region, year, licenseType }) {
  return `Eres un experto en exámenes náuticos españoles. Extrae TODAS las preguntas de este examen oficial ${licenseType} de ${region} (${year}).

REGLAS ESTRICTAS:
1. Extrae TODAS las preguntas numeradas, sin saltarte ninguna.
2. Las opciones son siempre 4: a, b, c, d.
3. correct_index: 0=a, 1=b, 2=c, 3=d. Si no está clara la respuesta, usa null.
4. module debe ser UNO de estos valores exactos:
   "Nomenclatura náutica" | "Elementos de amarre y fondeo" | "Seguridad" | "Legislación" | "Balizamiento" | "Reglamento (RIPA)" | "Maniobra" | "Emergencias en el mar" | "Meteorología" | "Teoría de la navegación" | "Carta de navegación"
5. Responde ÚNICAMENTE con un array JSON válido y completo. Sin texto adicional.

FORMATO:
[
  {
    "question_order": 1,
    "question_text": "Texto completo de la pregunta",
    "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
    "correct_index": 0,
    "module": "Balizamiento",
    "explanation": "Explicación breve de por qué es correcta"
  }
]

TEXTO DEL EXAMEN:
${text}

Responde SOLO con el array JSON:`;
}

async function callGemini(apiKey, prompt) {
  const url = `${GEMINI_URL}?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 32768,
        responseMimeType: 'application/json', // Forzar respuesta JSON
      },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Gemini API error ${response.status}: ${err}`);
  }

  const data = await response.json();
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error('Gemini no devolvió contenido');

  // Parsear JSON
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    // Intentar limpiar el contenido si viene con markdown
    const clean = content.replace(/^```json\n?/,'').replace(/\n?```$/,'').trim();
    try {
      parsed = JSON.parse(clean);
    } catch {
      // Extraer objetos individuales como fallback
      const objects = content.match(/\{[^{}]*"question_text"[^{}]*\}/g);
      if (objects?.length) {
        parsed = objects.map(o => { try { return JSON.parse(o); } catch { return null; } }).filter(Boolean);
        console.log(`   ⚠️  JSON parcial — recuperadas ${parsed.length} preguntas`);
      } else {
        throw new Error(`No se pudo parsear respuesta de Gemini: ${content.slice(0,200)}`);
      }
    }
  }

  const questions = Array.isArray(parsed) ? parsed : (parsed.questions || parsed.preguntas || []);

  // Validar y limpiar
  return questions
    .filter(q => q.question_text && Array.isArray(q.options) && q.options.length === 4)
    .map(q => ({
      question_text:   String(q.question_text).trim(),
      options:         q.options.map(o => String(o).trim()),
      correct_index:   typeof q.correct_index === 'number' ? q.correct_index : null,
      module:          String(q.module || 'General').trim(),
      explanation:     q.explanation ? String(q.explanation).trim() : null,
      question_order:  q.question_order ? Number(q.question_order) : null,
      original_answer: null,
      image_url:       null,
    }));
}
