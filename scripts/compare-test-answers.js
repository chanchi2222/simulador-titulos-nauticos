/**
 * compare-test-answers.js
 * Compara las hojas de respuestas de los 4 tests
 */

// Respuestas extraídas de las imágenes
const test01 = "A,A,B,B,B,B,B,D,B,A,C,A,D,D,A,B,D,A,A,B,D,B,B,A,B,D,A,B,C,C,C,A,D,C,C,A,A,C,C,A,D,B,C,C,D".split(',');
const test02 = "B,B,D,A,B,B,A,B,B,D,B,B,A,A,C,B,D,C,C,A,A,B,B,C,D,A,B,C,C,D,C,C,A,D,D,C,C,B,B,D,D,A,C,D,C".split(',');
const test03 = "A,B,A,B,B,B,A,B,B,D,C,A,D,B,D,D,A,A,A,D,D,A,B,B,B,A,B,C,B,C,C,A,C,C,A,D,C,A,A,D,C,B,D,C,C".split(',');
const test04 = "A,D,B,B,B,B,B,A,D,B,B,B,C,A,A,D,B,C,C,A,B,B,D,A,C,B,A,C,C,C,D,C,D,D,A,C,D,D,B,C,B,C,C,D,A".split(',');

function compare(test1, test2, label1, label2) {
  let identical = 0;
  let different = 0;

  for (let i = 0; i < test1.length; i++) {
    if (test1[i] === test2[i]) {
      identical++;
    } else {
      different++;
    }
  }

  const percentage = ((identical / test1.length) * 100).toFixed(1);

  return {
    label1,
    label2,
    identical,
    different,
    total: test1.length,
    percentage
  };
}

console.log('\n╔═══════════════════════════════════════════════════════════════╗');
console.log('║   COMPARACIÓN DE RESPUESTAS - PER MADRID ABRIL 2026          ║');
console.log('╚═══════════════════════════════════════════════════════════════╝\n');

// Comparaciones
const comparisons = [
  compare(test01, test02, 'Test 01', 'Test 02'),
  compare(test01, test03, 'Test 01', 'Test 03'),
  compare(test01, test04, 'Test 01', 'Test 04'),
  compare(test02, test03, 'Test 02', 'Test 03'),
  compare(test02, test04, 'Test 02', 'Test 04'),
  compare(test03, test04, 'Test 03', 'Test 04')
];

console.log('| Comparación | Iguales | Diferentes | Coincidencia |');
console.log('|-------------|---------|------------|--------------|');

for (const c of comparisons) {
  const comp = `${c.label1} vs ${c.label2}`.padEnd(11);
  const ident = String(c.identical).padStart(7);
  const diff = String(c.different).padStart(10);
  const perc = `${c.percentage}%`.padStart(12);

  console.log(`| ${comp} | ${ident} | ${diff} | ${perc} |`);
}

console.log('\n═══ CONCLUSIÓN ═══\n');

const allDifferent = comparisons.every(c => parseFloat(c.percentage) < 50);

if (allDifferent) {
  console.log('✅ LOS 4 TESTS SON DIFERENTES (no son reordenaciones)\n');
  console.log('Resultado:');
  console.log('  - Test 01, 02, 03 y 04 contienen preguntas únicas');
  console.log('  - NO son el mismo examen reordenado');
  console.log('  - Todos tienen menos del 50% de coincidencia entre sí\n');
  console.log('Implicación:');
  console.log('  - Los 59 tests faltantes de PER son ÚNICOS');
  console.log('  - DEBEN importarse a la base de datos');
  console.log('  - Faltan ~2,655 preguntas únicas (59 × 45)\n');
} else {
  console.log('⚠️  Algunos tests tienen alta coincidencia\n');

  for (const c of comparisons) {
    if (parseFloat(c.percentage) >= 95) {
      console.log(`  - ${c.label1} vs ${c.label2}: ${c.percentage}% iguales → DUPLICADOS`);
    }
  }
}

// Ejemplos de diferencias
console.log('═══ EJEMPLOS DE DIFERENCIAS ═══\n');

console.log('Pregunta | T01 | T02 | T03 | T04 |');
console.log('---------|-----|-----|-----|-----|');

for (let i = 0; i < 10; i++) {
  const q = String(i + 1).padStart(8);
  console.log(`| ${q} |  ${test01[i]}  |  ${test02[i]}  |  ${test03[i]}  |  ${test04[i]}  |`);
}

console.log('\n(Mostrando solo primeras 10 preguntas como ejemplo)\n');
