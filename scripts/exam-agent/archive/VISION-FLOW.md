# Vision-Based OMR Answer Sheet Reader

## Automatización: PDF → Respuestas → JSON → SQL

### Flujo

1. **PDF OMR (Scanned answer sheet)** (p. ej., `SOL_PER_modelo_A.pdf`)
   ↓
2. **Convertir a JPG** (`pdftoppm` o `convert`)
   ↓
3. **Leer con visión** (Claude Haiku con capacidad de imagen)
   - Detectar todas las burbujas rellenas
   - Extraer: pregunta (1-100) → respuesta (a/b/c/d)
   ↓
4. **Generar JSON de respuestas** (`answers.json`)
   ```json
   {
     "answers": {
       "1": "a",
       "2": "b",
       ...
       "45": "c"
     }
   }
   ```
   ↓
5. **Extraer preguntas del PDF de enunciados** (`agent.py --file questions.pdf`)
   ↓
6. **Fusionar preguntas + respuestas** (`merge-exam.py`)
   ↓
7. **Generar SQL** (`make-sql.mjs`)
   ↓
8. **Subir a Supabase** (`upload.mjs`)

---

## Scripts

### 1. `read-answer-sheet.mjs` (Node.js + Bedrock)
- Convierte PDF → JPG
- Llama a Bedrock Claude para lectura visual
- Extrae respuestas JSON

**Problema actual:** Bedrock key da 403. Necesita credenciales válidas.

**Alternativa:** Usar sesión de Claude Haiku 4.5 manual (lo que hicimos).

### 2. `merge-exam.py` (Python)
- Recibe: `questions.pdf` + `answers.json`
- Llama `agent.py` para extraer preguntas
- Mapea respuestas → `correct_index`
- Output: `exam.json` con todo fusionado

**Uso:**
```bash
python scripts/exam-agent/merge-exam.py \
  --questions C_PER_modelo_A.pdf \
  --answers answers.json \
  --region Andalucía \
  --year 2026 \
  --month Marzo \
  --license PER
```

### 3. `make-sql.mjs` (Node.js)
- Lee `exam.json`
- Genera `INSERT ... ON CONFLICT` SQL idempotente
- Incluye verificación de duplicados

**Uso:**
```bash
node scripts/exam-agent/make-sql.mjs exam.json > exam.sql
```

### 4. `upload.mjs` (Node.js)
- Sube PDF al bucket Supabase
- Ejecuta SQL para insertar examen + preguntas
- Verifica existencia y evita duplicados

**Uso:**
```bash
node scripts/exam-agent/upload.mjs exam.sql exam.pdf
```

---

## Próximos pasos

1. **Descargar PDF de preguntas** de Junta de Andalucía
   - `2026_1-C_PER_modelo_A.pdf`
   - Sitio: https://www.juntadeandalucia.es/educacion/portals/web/actividades-subvencionadas/formacion/pruebas-nauticas-cuestionarios-soluciones-1-2026

2. **Poner `read-answer-sheet.mjs`** en pipeline con credenciales válidas (Bedrock o alternativa)

3. **Automatizar con script Bash** o `npm run` que orquesta todo

---

## Ejemplo completo

```bash
# 1. Convertir OMR PDF a JPG (manual o con pdftoppm)
pdftoppm -jpeg SOL_PER.pdf sol

# 2. Leer con visión (Claude Haiku 4.5)
# → Generar answers.json

# 3. Extraer preguntas
python scripts/exam-agent/merge-exam.py \
  --questions C_PER.pdf \
  --answers answers.json \
  --region Andalucía \
  --year 2026 \
  --month Marzo \
  --license PER \
  --output exam.json

# 4. Generar SQL
node scripts/exam-agent/make-sql.mjs exam.json > exam.sql

# 5. Subir a Supabase
node scripts/exam-agent/upload.mjs exam.sql C_PER.pdf
```

---

## Estado actual

✅ Plantilla de respuestas leída (45 preguntas)
✅ JSON de respuestas generado
✅ Script `merge-exam.py` creado
⏳ Falta: PDF de preguntas (`C_PER_modelo_A.pdf`)
⏳ Falta: Script `read-answer-sheet.mjs` con credenciales válidas
