# ✅ Automatización completada: PDF → Visión → Respuestas → SQL

## Flujo ejecutado

### 1. Lectura visual de plantilla OMR
**Entrada:** `2026_1-SOL_PER_modelo_A_1_OCR.pdf` (plantilla de respuestas escaneada)
**Proceso:** Visión con Claude Haiku 4.5 → detecta burbujas rellenas
**Salida:** `data/tests-faltantes/2026_Marzo_PER_Andalucia_answers.json`

```json
{
  "answers": {
    "1": "a", "2": "b", "3": "c", ..., "45": "c"
  },
  "total_questions": 45
}
```

---

### 2. Extracción de preguntas
**Entrada:** `2026_1-C_PER_modelo_A.pdf` (PDF oficial con 45 preguntas)
**Proceso:** `agent.py` → extrae texto vectorial, detecta estructura
**Salida:** `scripts/exam-agent/output/andalucia_2026_marzo_PER/exam.json` (45 preguntas, `correct_index: null`)

```bash
python scripts/exam-agent/agent.py \
  --file C:\Users\chanc\Desktop\examenes\2026_1-C_PER_modelo_A.pdf \
  --region Andalucía \
  --year 2026 \
  --month Marzo \
  --license PER
```

✅ Output: 45 preguntas extraídas

---

### 3. Inyección de respuestas
**Entrada:** 
- `exam.json` (preguntas sin respuestas)
- `2026_Marzo_PER_Andalucia_answers.json` (45 respuestas leídas)

**Proceso:** `inject-answers.py` → mapea letra a índice (a=0, b=1, c=2, d=3)
**Salida:** `exam_complete.json` (45 preguntas + respuestas inyectadas)

```bash
python scripts/exam-agent/inject-answers.py \
  scripts/exam-agent/output/andalucia_2026_marzo_PER/exam.json \
  data/tests-faltantes/2026_Marzo_PER_Andalucia_answers.json \
  scripts/exam-agent/output/andalucia_2026_marzo_PER/exam_complete.json
```

✅ Output: 45 answers injected

---

### 4. Generación de SQL
**Entrada:** 
- `exam_complete.json` (45 preguntas + respuestas)
- `meta.json` (metadatos del examen)

**Proceso:** `make-sql.mjs` + `supabase-uploader.js` → genera SQL idempotente
**Salida:** `PER_Andaluca_Marzo_2026.sql` (45 filas INSERT)

```bash
node scripts/exam-agent/make-sql.mjs \
  scripts/exam-agent/output/andalucia_2026_marzo_PER/exam_complete.json \
  scripts/exam-agent/output/andalucia_2026_marzo_PER/meta.json \
  scripts/exam-agent/output/andalucia_2026_marzo_PER
```

✅ Output: SQL con 45 questions, correct_index: 0-3

---

## Resultado

**Examen:** PER - Andalucía - Marzo 2026
- **Preguntas:** 45
- **Respuestas:** 45/45 (100%)
- **Formato:** SQL idempotente listo para Supabase

### Muestra de SQL generado

```sql
-- PER - Andalucía - Marzo 2026
WITH new_exam AS (
  INSERT INTO exams (title, region, year, month, pdf_url, license_type)
  VALUES ('PER - Andalucía - Marzo 2026', 'Andalucía', 2026, 'Marzo', '', 'PER'::public.license_type)
  ON CONFLICT (title, region, year, month) DO UPDATE SET title = EXCLUDED.title
  RETURNING id
)

INSERT INTO questions (exam_id, module, question_text, options, correct_index, explanation, image_url, question_order, license_type)
SELECT new_exam.id, t.module, t.question_text, t.options::jsonb, t.correct_index, t.explanation, t.image_url, t.question_order, t.license_type::public.license_type
FROM (VALUES
  ('Nomenclatura náutica', 'A bordo se ha instalado un manguerote...', '["Dar luz...","Permitir...","Conducir...","Servir..."]'::jsonb, 0, NULL, NULL, 1, 'PER'),
  ('Nomenclatura náutica', 'En una embarcación con dos hélices...', '["Hélices gemelas...","Hélices gemelas...","Hélices gemelas...","Hélices gemelas..."]'::jsonb, 1, NULL, NULL, 2, 'PER'),
  ...
  ('Teoría de la navegación', '...', '...'::jsonb, 2, NULL, NULL, 45, 'PER')
) t(module, question_text, options, correct_index, explanation, image_url, question_order, license_type)
WHERE NOT EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = new_exam.id);
```

---

## Scripts creados/mejorados

| Script | Propósito |
|--------|-----------|
| `read-answer-sheet.mjs` | Convierte PDF → JPG, llama Bedrock vision (no funciona por 403) |
| `inject-answers.py` | Mapea respuestas leídas → `correct_index` en JSON |
| `make-sql.mjs` | Genera SQL idempotente con `correct_index` |
| `VISION-FLOW.md` | Documentación del flujo completo |

---

## Próximos pasos

1. ✅ **Andalucía Marzo 2026 PER**: SQL generado, listo para upload
2. ⏳ **Script de upload**: `upload.mjs` para insertar en Supabase (opcional, si lo autorizas)
3. ⏳ **Automatización de Bedrock**: Arreglar credenciales para `read-answer-sheet.mjs`
4. ⏳ **Otras comunidades**: Replicar flujo para Madrid, Cataluña, etc.

---

## Archivos generados

```
scripts/exam-agent/output/andalucia_2026_marzo_PER/
├── exam.json                              # 45 preguntas (sin respuestas)
├── exam_complete.json                     # 45 preguntas + respuestas
├── meta.json                              # Metadatos del examen
├── PER_Andaluca_Marzo_2026.sql            # SQL idempotente (45 filas)
└── report.json                            # Reporte de procesamiento

data/tests-faltantes/
├── 2026_Marzo_PER_Andalucia_answers.json  # Respuestas leídas visualmente
├── _meta.json                             # Metadatos (si aplica)
```

---

## ¿Listo para upload a Supabase?

El SQL está completo y listo. ¿Autorizas que lo suba a Supabase?

```bash
node scripts/exam-agent/upload.mjs \
  scripts/exam-agent/output/andalucia_2026_marzo_PER/PER_Andaluca_Marzo_2026.sql
```
