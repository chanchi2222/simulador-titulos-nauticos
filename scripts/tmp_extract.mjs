import { extractTextFromFile } from './pdf-extractor.js';
import { writeFileSync } from 'fs';

const exam = await extractTextFromFile('C:/Users/chanc/Desktop/2026_3-C_PER_modelo_A.pdf');
const sol  = await extractTextFromFile('C:/Users/chanc/Desktop/2026_3-SOL_PER_modelo_A.pdf');

writeFileSync('./tmp_exam.txt', exam.text, 'utf8');
writeFileSync('./tmp_sol.txt',  sol.text,  'utf8');

console.log('EXAMEN:', exam.text.length, 'chars');
console.log('SOLUCIONES:', sol.text.length, 'chars');
console.log('\n--- SOLUCIONES (primeros 800 chars) ---');
console.log(sol.text.slice(0, 800));
