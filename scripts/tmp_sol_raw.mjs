import { readFileSync } from 'fs';

const buf = readFileSync('C:/Users/chanc/Desktop/2026_3-SOL_PER_modelo_A.pdf');
const text = buf.toString('latin1');

// Buscar texto directamente en el PDF (objetos de texto BT/ET)
const btBlocks = text.match(/BT[\s\S]*?ET/g) || [];
console.log('Bloques BT/ET:', btBlocks.length);

// Buscar strings entre paréntesis (texto PDF)
const strings = text.match(/\(([^\)]{3,})\)/g) || [];
console.log('Strings PDF encontradas:', strings.length);
strings.slice(0, 50).forEach(s => console.log(s));
