/**
 * analyze-json-structure.js
 * Analiza el archivo JSON original para entender la estructura de tests
 */

import fs from 'fs';

const jsonPath = '../admin-scripts/examenes-madrid.json';

console.log('📋 Analizando estructura del JSON original...\n');

const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

console.log('═══ Metadata ═══');
console.log(JSON.stringify(data.metadata, null, 2));
console.log('');

// Analizar primeros 10 exámenes
console.log('═══ Primeros 10 exámenes (PER) ═══\n');

const perExams = data.exams.filter(e =>
  e.exam.license_type === 'PER' &&
  e.exam.title.includes('Modelo')
).slice(0, 10);

for (const examData of perExams) {
  const { title, solutions_url } = examData.exam;

  console.log(`📝 ${title}`);
  console.log(`   Total preguntas: ${examData.questions.length}`);

  // Analizar solutions_url
  let urls = [];
  try {
    urls = typeof solutions_url === 'string'
      ? (solutions_url.startsWith('[') ? JSON.parse(solutions_url) : [solutions_url])
      : solutions_url;
  } catch (e) {
    urls = [solutions_url];
  }

  if (urls && urls.length > 0) {
    console.log(`   URLs de soluciones:`);
    urls.forEach(url => {
      const match = url.match(/test_(\d+)/);
      if (match) {
        console.log(`     - Test ${match[1]}`);
      }
    });
  }

  console.log('');
}

// Buscar si hay algún examen con test_04
console.log('\n═══ Buscando exámenes con test_04 ═══\n');

const withTest04 = data.exams.filter(e => {
  const urls = typeof e.exam.solutions_url === 'string'
    ? e.exam.solutions_url
    : JSON.stringify(e.exam.solutions_url);
  return urls.includes('test_04');
});

console.log(`Total exámenes con test_04 en URL: ${withTest04.length}\n`);

if (withTest04.length > 0) {
  withTest04.slice(0, 5).forEach(e => {
    console.log(`- ${e.exam.title} (${e.exam.license_type})`);
  });
}

// Analizar correspondencia entre título y URL
console.log('\n═══ Correspondencia Título vs URL ═══\n');

const correspondences = data.exams
  .filter(e => e.exam.license_type === 'PER')
  .slice(0, 20)
  .map(e => {
    const { title, solutions_url } = e.exam;

    // Extraer modelo del título
    const modeloMatch = title.match(/Modelo ([A-D])/);
    const modelo = modeloMatch ? modeloMatch[1] : '?';

    // Extraer test de URL
    const urls = typeof solutions_url === 'string'
      ? solutions_url
      : JSON.stringify(solutions_url);
    const testMatch = urls.match(/test_(\d+)/);
    const test = testMatch ? testMatch[1] : '?';

    return { title, modelo, test };
  });

console.log('| Título | Modelo | Test URL |');
console.log('|--------|--------|----------|');
correspondences.forEach(({ title, modelo, test }) => {
  const shortTitle = title.substring(0, 40).padEnd(40);
  console.log(`| ${shortTitle} | ${modelo.padStart(6)} | ${test.padStart(8)} |`);
});

// Estadísticas de mapeo
console.log('\n═══ Estadísticas de Mapeo ═══\n');

const mappings = {
  'A-01': 0, 'A-02': 0, 'A-03': 0, 'A-04': 0,
  'B-01': 0, 'B-02': 0, 'B-03': 0, 'B-04': 0,
  'C-01': 0, 'C-02': 0, 'C-03': 0, 'C-04': 0,
  'D-01': 0, 'D-02': 0, 'D-03': 0, 'D-04': 0
};

data.exams.forEach(e => {
  const { title, solutions_url } = e.exam;

  const modeloMatch = title.match(/Modelo ([A-D])/);
  const modelo = modeloMatch ? modeloMatch[1] : null;

  const urls = typeof solutions_url === 'string'
    ? solutions_url
    : JSON.stringify(solutions_url);
  const testMatch = urls.match(/test_(\d+)/);
  const test = testMatch ? testMatch[1] : null;

  if (modelo && test) {
    const key = `${modelo}-${test.padStart(2, '0')}`;
    if (mappings[key] !== undefined) {
      mappings[key]++;
    }
  }
});

console.log('Correspondencias encontradas:');
console.log('');
Object.entries(mappings).forEach(([key, count]) => {
  if (count > 0) {
    console.log(`  ${key}: ${count} exámenes`);
  }
});

console.log('\n✅ Análisis completado');
