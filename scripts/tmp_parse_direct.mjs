/**
 * Parser directo para PDFs de examen de Andalucía.
 * Extrae preguntas por regex sin necesitar IA.
 */
import { readFileSync, writeFileSync } from 'fs';

const MODULES = {
  1:  'Nomenclatura náutica',
  2:  'Nomenclatura náutica',
  3:  'Nomenclatura náutica',
  4:  'Nomenclatura náutica',
  5:  'Elementos de amarre y fondeo',
  6:  'Elementos de amarre y fondeo',
  7:  'Seguridad',
  8:  'Seguridad',
  9:  'Seguridad',
  10: 'Seguridad',
  11: 'Legislación',
  12: 'Legislación',
  13: 'Balizamiento',
  14: 'Balizamiento',
  15: 'Balizamiento',
  16: 'Balizamiento',
  17: 'Balizamiento',
  18: 'Reglamento (RIPA)',
  19: 'Reglamento (RIPA)',
  20: 'Reglamento (RIPA)',
  21: 'Reglamento (RIPA)',
  22: 'Reglamento (RIPA)',
  23: 'Reglamento (RIPA)',
  24: 'Reglamento (RIPA)',
  25: 'Reglamento (RIPA)',
  26: 'Reglamento (RIPA)',
  27: 'Reglamento (RIPA)',
  28: 'Maniobra',
  29: 'Maniobra',
  30: 'Emergencias en el mar',
  31: 'Emergencias en el mar',
  32: 'Emergencias en el mar',
  33: 'Meteorología',
  34: 'Meteorología',
  35: 'Meteorología',
  36: 'Meteorología',
  37: 'Teoría de la navegación',
  38: 'Teoría de la navegación',
  39: 'Teoría de la navegación',
  40: 'Teoría de la navegación',
  41: 'Teoría de la navegación',
  42: 'Carta de navegación',
  43: 'Carta de navegación',
  44: 'Carta de navegación',
  45: 'Carta de navegación',
};

function parseExamText(text) {
  // Limpiar el texto: quitar saltos de línea extra, normalizar espacios
  const clean = text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n');

  const questions = [];

  // Patrón: número seguido de punto, texto de pregunta, luego a) b) c) d)
  const qPattern = /(\d+)\.\s+([\s\S]+?)(?=\n\d+\.|$)/g;

  let match;
  while ((match = qPattern.exec(clean)) !== null) {
    const num = parseInt(match[1]);
    if (num < 1 || num > 45) continue;

    const block = match[2].trim();

    // Extraer opciones a) b) c) d)
    const optPattern = /^([abcd])\)\s+([\s\S]+?)(?=\n[abcd]\)|$)/gm;
    const options = [];
    let optMatch;
    while ((optMatch = optPattern.exec(block)) !== null) {
      options.push(optMatch[2].trim().replace(/\s+/g, ' '));
    }

    if (options.length !== 4) continue;

    // Extraer texto de la pregunta (todo antes de la primera opción)
    const firstOptIdx = block.search(/\na\)/);
    const questionText = firstOptIdx > 0
      ? block.slice(0, firstOptIdx).trim().replace(/\s+/g, ' ')
      : block.split('\na)')[0].trim().replace(/\s+/g, ' ');

    if (!questionText) continue;

    questions.push({
      question_order: num,
      question_text:  questionText,
      options,
      correct_index:  null, // se rellena con las soluciones
      module:         MODULES[num] || 'General',
      explanation:    null,
      image_url:      null,
      original_answer: null,
    });
  }

  return questions;
}

// Leer el texto del examen
const examText = readFileSync('./tmp_exam.txt', 'utf8');
const questions = parseExamText(examText);

console.log(`\n✅ ${questions.length} preguntas extraídas\n`);
questions.forEach(q => {
  console.log(`${q.question_order}. [${q.module}]`);
  console.log(`   ${q.question_text.slice(0, 80)}...`);
  q.options.forEach((o, i) => console.log(`   ${['a','b','c','d'][i]}) ${o.slice(0, 60)}`));
  console.log('');
});

// Guardar como JSON para el siguiente paso
writeFileSync('./tmp_questions.json', JSON.stringify(questions, null, 2), 'utf8');
console.log('💾 Guardado en tmp_questions.json');
