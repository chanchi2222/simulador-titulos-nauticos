/**
 * extract-missing-tests.js
 *
 * Extrae Tests 03 y 04 faltantes de los PDFs de enunciados
 *
 * ENFOQUE:
 * 1. Lee el PDF grande con todos los enunciados
 * 2. Identifica las secciones de cada test
 * 3. Extrae preguntas con Claude AI (via prompt)
 * 4. Lee hojas de respuestas para obtener correctas
 * 5. Genera JSON compatible con estructura actual
 *
 * NOTA: Este script requiere procesamiento manual por Claude Code
 * debido a la complejidad de los PDFs. Alternativamente, usar Claude API.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const MADRID_DIR = join(__dirname, '..', 'admin-scripts', 'examenes madrid', 'MADRID');
const OUTPUT_DIR = join(__dirname, '..', 'data', 'tests-faltantes');

// Crear directorio de salida
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

/**
 * Lista todos los PDFs de enunciados disponibles
 */
function findEnunciadosPDFs() {
  const pdfs = [];
  const years = fs.readdirSync(MADRID_DIR).filter(f => /^\d{4}$/.test(f));

  for (const year of years) {
    const yearDir = join(MADRID_DIR, year);
    const files = fs.readdirSync(yearDir, { recursive: true });

    for (const file of files) {
      if (file.includes('enunciados_examenes') && file.endsWith('.pdf')) {
        pdfs.push({
          year: parseInt(year),
          path: join(yearDir, file),
          relativePath: `${year}/${file}`
        });
      }
    }
  }

  return pdfs.sort((a, b) => b.year - a.year);
}

/**
 * Lista todas las hojas de respuestas de Test 03 y 04
 */
function findAnswerSheets() {
  const sheets = [];
  const years = fs.readdirSync(MADRID_DIR).filter(f => /^\d{4}$/.test(f));

  for (const year of years) {
    const yearDir = join(MADRID_DIR, year);
    const files = fs.readdirSync(yearDir, { recursive: true });

    for (const file of files) {
      if ((file.includes('test_03') || file.includes('test_04')) &&
          file.endsWith('.jpg') &&
          file.includes('patron_embarcaciones_recreo')) {

        const testNum = file.match(/test_(\d+)/)[1];
        const month = extractMonth(file);

        sheets.push({
          year: parseInt(year),
          month,
          testNum,
          license: 'PER',
          path: join(yearDir, file),
          filename: path.basename(file)
        });
      }
    }
  }

  return sheets.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return a.testNum.localeCompare(b.testNum);
  });
}

function extractMonth(filename) {
  const months = {
    'enero': 'Enero',
    'febrero': 'Febrero',
    'marzo': 'Marzo',
    'abril': 'Abril',
    'mayo': 'Mayo',
    'junio': 'Junio',
    'julio': 'Julio',
    'agosto': 'Agosto',
    'septiembre': 'Septiembre',
    'octubre': 'Octubre',
    'noviembre': 'Noviembre',
    'diciembre': 'Diciembre'
  };

  for (const [key, value] of Object.entries(months)) {
    if (filename.toLowerCase().includes(key)) {
      return value;
    }
  }

  return 'Desconocido';
}

/**
 * Genera estructura de trabajo para extracción manual
 */
function generateWorkStructure() {
  console.log('\n╔═══════════════════════════════════════════════════════════════╗');
  console.log('║         GENERADOR DE ESTRUCTURA DE TRABAJO                    ║');
  console.log('╚═══════════════════════════════════════════════════════════════╝\n');

  const pdfs = findEnunciadosPDFs();
  const sheets = findAnswerSheets();

  console.log(`📂 Encontrados ${pdfs.length} PDFs de enunciados`);
  console.log(`📄 Encontradas ${sheets.length} hojas de respuestas (Test 03/04)\n`);

  // Generar archivo de trabajo
  const workPlan = {
    generated_at: new Date().toISOString(),
    total_pdfs: pdfs.length,
    total_sheets: sheets.length,
    estimated_tests: sheets.length,
    estimated_questions: sheets.length * 45,
    tasks: []
  };

  console.log('═══ TESTS A EXTRAER ═══\n');

  for (const sheet of sheets) {
    const pdfFile = pdfs.find(p => p.year === sheet.year);

    if (pdfFile) {
      const task = {
        id: `${sheet.year}-${sheet.month}-test${sheet.testNum}`,
        year: sheet.year,
        month: sheet.month,
        license: sheet.license,
        testNum: sheet.testNum,
        pdfPath: pdfFile.relativePath,
        answerSheetPath: sheet.filename,
        status: 'pending',
        examTitle: `PER Madrid ${sheet.month} ${sheet.year} - Modelo ${sheet.testNum === '03' ? 'C' : 'D'}`,
        outputPath: `${sheet.year}_${sheet.month}_test${sheet.testNum}.json`
      };

      workPlan.tasks.push(task);

      console.log(`📝 ${task.examTitle}`);
      console.log(`   PDF: ${pdfFile.relativePath}`);
      console.log(`   Respuestas: ${sheet.filename}`);
      console.log(`   Output: ${task.outputPath}\n`);
    }
  }

  // Guardar plan de trabajo
  const planPath = join(OUTPUT_DIR, 'work-plan.json');
  fs.writeFileSync(planPath, JSON.stringify(workPlan, null, 2));

  console.log(`✅ Plan de trabajo guardado en: ${planPath}\n`);

  // Generar README con instrucciones
  generateREADME(workPlan);

  return workPlan;
}

function generateREADME(workPlan) {
  const readme = `# Plan de Extracción de Tests Faltantes

**Generado:** ${new Date().toISOString()}
**Tests a extraer:** ${workPlan.estimated_tests}
**Preguntas estimadas:** ${workPlan.estimated_questions}

---

## Proceso de Extracción

### Opción A: Extracción Manual (Tú)

Para cada test en \`work-plan.json\`:

1. Abre el PDF de enunciados
2. Busca la sección "PER - Test 03" o "PER - Test 04"
3. Copia las 45 preguntas con sus opciones
4. Abre la hoja de respuestas (.jpg)
5. Anota la respuesta correcta de cada pregunta
6. Crea el JSON con este formato:

\`\`\`json
{
  "exam": {
    "title": "PER Madrid Abril 2026 - Modelo C",
    "region": "Madrid",
    "year": 2026,
    "month": "Abril",
    "license_type": "PER"
  },
  "questions": [
    {
      "question_order": 1,
      "question_text": "Pregunta aquí",
      "options": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "correct_index": 0,
      "module": "Tecnología naval",
      "license_type": "PER"
    }
  ]
}
\`\`\`

---

### Opción B: Extracción con Claude Code (Yo)

Puedes pedirme que lea los PDFs uno por uno:

\`\`\`
Lee el PDF: admin-scripts/examenes madrid/MADRID/2026/enunciados_examenes_convocatoria_abril_2026.pdf
Extrae el Test 03 de PER (45 preguntas)
Usa las respuestas de: patron_embarcaciones_recreo_madrid_abril_2026_test_03.jpg
Genera el JSON
\`\`\`

---

### Opción C: Extracción con Claude API (Automatizada)

Requiere API key y costo de ~$20-40 USD:

\`\`\`bash
npm install @anthropic-ai/sdk
node extract-with-api.js
\`\`\`

---

## Progreso

Total: ${workPlan.tasks.length} tests

${workPlan.tasks.map((t, i) => `${i + 1}. [ ] ${t.examTitle}`).join('\n')}

---

## Archivos Generados

Después de extraer, los JSON irán en:
\`data/tests-faltantes/\`

Luego usar:
\`\`\`bash
node import-missing-tests.js
\`\`\`

Para importar a Supabase.
`;

  const readmePath = join(OUTPUT_DIR, 'README.md');
  fs.writeFileSync(readmePath, readme);

  console.log(`📖 Instrucciones guardadas en: ${readmePath}\n`);
}

// Ejecutar
console.log('🚀 Generando estructura de trabajo...\n');
const plan = generateWorkStructure();

console.log('═══ RESUMEN ═══\n');
console.log(`Total de tests a extraer: ${plan.tasks.length}`);
console.log(`Preguntas estimadas: ${plan.estimated_questions}`);
console.log(`\nPróximos pasos:`);
console.log(`  1. Revisa: data/tests-faltantes/README.md`);
console.log(`  2. Elige un método de extracción (A, B o C)`);
console.log(`  3. Comienza con el primer test de prueba`);
console.log(`  4. Valida que el JSON esté correcto`);
console.log(`  5. Procesa el resto\n`);
