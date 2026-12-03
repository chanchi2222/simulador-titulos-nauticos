# Pipeline universal de exámenes (`examctl`)

Este es el motor pensado para **miles de exámenes de todas las comunidades**, no
para un examen concreto. La idea: una comunidad nueva se añade con configuración;
si su formato no está previsto, el pipeline cae en visión y deja el examen en
revisión en vez de fallar en silencio.

```
PDF preguntas ──► extractor (vector / OCR) ──► preguntas normalizadas
                                                   │
PDF/JPG/JSON respuestas ──► autodetección ──► tabla | subrayado | OMR | visión | manual
                                                   │
                                            validación + review.json
                                                   │
                                   exam.json + meta.json + SQL insert/update
```

## Comandos

```bash
# Un examen desde URL (descarga y procesa)
python scripts/exam-agent/examctl.py ingest \
  --questions "https://.../enunciados.pdf" \
  --answers "https://.../plantillas.pdf" \
  --region "Nacional" --year 2026 --month Noviembre --license PER \
  --test-code 04 --answer-format table

# Importar solo preguntas (respuestas pendientes)
python scripts/exam-agent/examctl.py ingest \
  --questions Q.pdf --region Asturias --year 2024 --month Mayo \
  --license PER --questions-only

# Examen con un número de preguntas distinto (p. ej. PER reducido de 18)
python scripts/exam-agent/examctl.py ingest \
  --questions reducido.pdf --region "País Vasco" --year 2026 --month Noviembre \
  --license PER --expected 18 --questions-only

# Escaneo mal segmentado (Melilla y similares)
python scripts/exam-agent/examctl.py ingest \
  --questions escaneado.pdf --region Melilla --year 2026 --month Junio \
  --license PER --ocr-psm 4 --questions-only

# Probar un examen local
python scripts/exam-agent/examctl.py ingest \
  --questions "C:\...\2026_1-C_PER_modelo_A.pdf" \
  --answers   "C:\...\2026_1-SOL_PER_modelo_A_1_OCR.pdf" \
  --region "Andalucía" --year 2026 --month Marzo --license PER --model A

# Solo detectar formato, sin escribir
python scripts/exam-agent/examctl.py detect \
  --questions Q.pdf --answers SOL.pdf --region Andalucía --license PER

# Ver cobertura de comunidades
python scripts/exam-agent/examctl.py communities

# Cola de revisión (paquetes ya generados)
python scripts/exam-agent/examctl.py reviews --dir data/imports --status review

# Validar el SQL idempotente de los paquetes ready
python scripts/exam-agent/examctl.py sqlcheck --dir data/imports

# Listar PDFs de una página oficial (si no es JS/WAF)
python scripts/exam-agent/examctl.py discover --url "https://..."

# Comprobar dependencias y permisos
python scripts/exam-agent/examctl.py doctor

# Generar manifiesto emparejando cuestionarios y plantillas de una carpeta
python scripts/exam-agent/examctl.py manifest \
  --dir examenes/andalucia --out manifest.json \
  --region Andalucía --year 2026 --month Marzo --license PER

# Importar un examen ya estructurado (sin PDF)
python scripts/exam-agent/examctl.py import-json \
  --json examen.json --region Murcia --year 2026 --month Junio \
  --license PNB --out data/imports

# Validar un manifiesto sin procesarlo
python scripts/exam-agent/examctl.py batch \
  --manifest manifest.json --out data/imports --dry-run

# Lote completo (en paralelo)
python scripts/exam-agent/examctl.py batch \
  --manifest scripts/exam-agent/manifest.example.json \
  --out data/imports --resume --workers 4

# Inyectar respuestas en un paquete (visión o JSON)
python scripts/exam-agent/examctl.py apply-answers \
  --package data/imports/<id> --answers-json answers.json

# Alias para respuestas leídas por visión
python scripts/exam-agent/examctl.py apply-vision \
  --package data/imports/<id> --answers-json vision.json
```

Salida por examen en `--out/<id>/`:

- `questions.pdf` / `answers.pdf` — descargas si se pasaron URLs
- `exam.json` — preguntas con `correct_index`
- `meta.json` — título, región, año, mes, licencia, PDF, SHA-256
- `review.json` — estado, errores, avisos, método, confianza OCR
- `<titulo>.sql` — INSERT idempotente
- `<titulo>_update.sql` — actualización conservando IDs
- `vision-tasks.json` + `vision/` — si el método es visión

## Configuración de comunidades

`communities.json` (v2) es el único sitio que hay que tocar para una comunidad
nueva:

```json
{
  "Andalucía": {
    "region": "Andalucía",
    "hub": "https://...",
    "status": "validated",
    "question_format": "vector",
    "question_columns": "auto",
    "answer_format": "omr",
    "notes": ["..."],
    "omr": {
      "dpi": 150,
      "page_width_pt": 595.2,
      "letters": ["a", "b", "c", "d"],
      "blocks": [
        { "from": 1, "to": 25, "columns": [114, 129, 144, 159],
          "y0": 493.9, "pitch": 12.03, "y_offset": 4.5 }
      ]
    },
    "vision": {
      "dpi": 300,
      "crops": [
        { "from": 1, "to": 25, "box": [80, 480, 185, 800] }
      ]
    }
  }
}
```

`answer_format` puede ser:

| Valor | Uso |
|---|---|
| `auto` | Prueba tabla → subrayado → OMR → visión |
| `table` | Plantilla de texto (`1 A`, `2 B`, …) |
| `string` | Clave en cadena (`CBDBBB…`) |
| `underline` | Respuesta subrayada en el PDF de preguntas |
| `color` | Respuesta correcta marcada en rojo (u otro color) |
| `omr` | Hoja de burbujas con coordenadas de la comunidad |
| `vision` | Recortes + prompt para un modelo con imagen |
| `manual` | Deja el examen sin respuestas para revisión |

## Orden de autodetección

1. **Tabla**: `pdftotext -layout` y pares pregunta/letra. Si no hay capa de
   texto, OCR de respaldo a 200 dpi.
2. **Cadena**: secuencias `ABCD…` con separadores (para claves de una línea).
2. **Subrayado**: detecta exactamente una opción subrayada por pregunta.
3. **OMR**: usa `communities.<region>.omr` (bloques, columnas, pitch).
4. **Visión**: genera `vision-tasks.json` y recortes JPG.
5. **Manual**: sin fuente de respuestas.

Si el formato no está en la configuración, el examen queda en `review` con las
tareas de visión preparadas. Nunca se inventan respuestas.

## Visión

`vision-tasks.json` contiene rutas de imágenes, rango de preguntas y prompt. Con
un modelo con visión (por ejemplo un subagente de Claude Sonnet 4.6 en una sesión
nueva con la política de modelos habilitada), se lee cada recorte y se devuelve:

```json
{ "answers": { "1": "c", "2": "b" }, "notes": "..." }
```

Después:

```bash
python scripts/exam-agent/examctl.py apply-vision \
  --package data/imports/<id> --answers-json vision.json
```

Recomendación para no repetir los errores de Haiku: leer **un bloque por
imagen**, dos pasadas y comparar; si no coinciden, revisar solo esas preguntas.

## Lote

`manifest.example.json`:

```json
{
  "exams": [
    {
      "id": "murcia-2026-06-per",
      "questions": "ruta/PER.pdf",
      "answers": "ruta/PER.pdf",
      "region": "Murcia",
      "year": 2026,
      "month": "Junio",
      "license": "PER",
      "model": null,
      "source_url": "https://...",
      "pdf_url": ""
    }
  ]
}
```

`batch` guarda `batch-state.json` y `batch-summary.json`. Con `--resume` salta los
exámenes que ya están en `ready`. `--workers N` procesa varios exámenes en
paralelo (por defecto 1). `--dry-run` valida campos y rutas del manifiesto sin
procesar ningún PDF.

`manifest` empareja por nombre: quita tokens como `C_`, `SOL_`, `plantilla`,
`respuestas`, `OCR` y busca la clave común. Con `--include-unpaired` añade los
cuestionarios sin plantilla, y con `--questions-only` los marca como solo
preguntas.

En administraciones que publican varios tests en un solo PDF (DGMM), añade
`"test_code": "04"` a la entrada del manifiesto; se usa tanto para recortar el
enunciado como para elegir la sección de la plantilla. Para exámenes reducidos
(por ejemplo PER de 18 preguntas) añade `"expected_questions": 18`.

## Estados

| Estado | Significado |
|---|---|
| `ready` | N preguntas, N respuestas, sin errores |
| `questions` | Preguntas completas; respuestas pendientes (sin SQL) |
| `review` | Faltan respuestas, hay avisos o método visión/manual |
| `failed` | Error estructural (preguntas, opciones, índices) |

El SQL solo se genera cuando el estado es `ready`; en `review` se genera el JSON
y las tareas de visión, pero no un SQL con respuestas nulas.

Flujo para una comunidad sin plantilla: `--questions-only` → estado `questions`
→ `apply-answers` con el JSON de respuestas → estado `ready` y SQL.

## Validado con

| Formato | Examen | Resultado |
|---|---|---|
| Vector + OMR 4 bloques | Andalucía PER Marzo 2026 A | 45/45 |
| OCR + subrayado | Murcia PER Marzo 2026 escaneado | 45/45 |
| Vector + subrayado | Murcia PER Junio 2026 | 45/45 |
| Vector + subrayado | Murcia PNB Junio 2026 | 27/27 |
| Vector **2 columnas** + tabla | Sintético PER | 45/45 |
| Vector multi-test + tabla por sección | DGMM PER Nov 2026 (test 04) | 45/45 |
| Vector multi-test + tabla por sección | DGMM PNB Nov 2026 (test 02) | 27/27 |
| Clave en cadena (sintética) | PER 45 | 45/45 |
| Tabla escaneada + OCR | PER 45 | 44/45 (revisión) |
| Manifiesto automático + batch | Andalucía PER Marzo 2026 | 45/45 |
| SQL idempotente (insert + update) | 28 SQL generados | 28/28 |

## Añadir una comunidad

1. Añade la entrada en `communities.json` con `hub`, `status: "pending"` y
   `answer_format: "auto"`.
2. Prueba con un examen real:
   `examctl.py detect --questions Q.pdf --answers SOL.pdf --region <región>`.
3. Si detecta tabla/subrayado, ya está.
4. Si es OMR, añade el bloque `omr` (coordenadas) o usa visión.
5. Si es un formato nuevo, crea un adaptador en `examlib.py` y selecciónalo con
   `answer_format`.

## Estado de cobertura

- **20 comunidades/administraciones registradas.**
- **Validadas:** Andalucía (OMR 4 bloques), Murcia (subrayado vector/OCR) y
  DGMM Nacional (tabla por sección + `--test-code`).
- **Visión:** Cataluña y Galicia (preguntas vectoriales/OCR; hojas OMR no
  estándar).
- **En revisión:** Canarias (subrayado parcial: 40/45 PER y 25/27 PNB) y
  Melilla (OCR 44/45; falta Q11 y respuestas por visión).
- **Solo preguntas:** Asturias, Baleares, Comunidad Valenciana y País Vasco
  (cuestionarios completos, sin plantilla). País Vasco usa `--expected 18`
  porque es un examen PER reducido.
- **DGMM:** Madrid, Aragón, Castilla-La Mancha, Castilla y León, Extremadura,
  La Rioja y Navarra. Sin litoral, se examinan por la convocatoria nacional;
  se procesan con el registro `DGMM (Nacional)` y `--test-code`.
- **Pendientes:** Cantabria y Ceuta.

`status` de comunidad puede ser `validated`, `vision` o `pending`.

## Importar JSON

Cuando una comunidad no publica PDF pero sí un JSON estructurado, `import-json`
acepta:

```json
{
  "exam": { "title": "...", "region": "...", "year": 2026, "month": "Junio", "license_type": "PNB" },
  "questions": [
    { "question_order": 1, "question_text": "...", "options": ["a","b","c","d"], "correct_index": 0 }
  ]
}
```

También acepta un array de preguntas y metadatos por parámetros. Valida, escribe
`exam.json`/`meta.json`/`review.json` y genera el SQL si queda `ready`.

## Pruebas

```bash
npm run test:exam
```

Cubre: tabla y rechazo de filas OMR, claves en cadena, parser de texto OCR,
normalización de numeración, validación (`review` vs `failed`) y emparejamiento
de manifiestos.

## Limitaciones

- PDFs a dos columnas: el modo vectorial los detecta y reordena
  automáticamente; en OCR a dos columnas el texto puede mezclarse y requerir
  revisión.
- `discover` no ejecuta JavaScript: en portales que cargan las convocatorias
  con JS solo verá los PDFs enlazados en el HTML inicial (o ninguno).
- OMR necesita configuración por hoja; para hojas nuevas, visión + dos pasadas.
- Los WAF (CARM/Radware) pueden bloquear la descarga; usa espejo o descarga
  manual.
- No sube nada a Supabase: solo genera JSON + SQL para revisar.
