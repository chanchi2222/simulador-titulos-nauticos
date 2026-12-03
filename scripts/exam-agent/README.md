# Exam Agent (prototipo)

Agente para incorporar exámenes náuticos oficiales: descarga el PDF, extrae las
preguntas, detecta la respuesta subrayada, valida y genera JSON + SQL listos
para Supabase.

> **Pipeline multi-comunidad:** para procesar exámenes de cualquier comunidad
> (tabla, subrayado, OMR o visión) usa [`examctl.py`](examctl.py). Guía completa
> en [PIPELINE.md](PIPELINE.md). `agent.py` sigue siendo el motor de un solo PDF.

## Requisitos

- Python 3.10+ con `numpy`, `Pillow` y `lxml`.
- Poppler: `pdftohtml`, `pdftoppm` en el PATH.
- Tesseract + idioma `spa` (solo para PDFs escaneados).
- Node.js (para generar el SQL con `scripts/supabase-uploader.js`).

## Uso

```bash
# PDF local
python scripts/exam-agent/agent.py --file examen.pdf \
  --region Murcia --year 2026 --month Junio --license PER

# PDF remoto
python scripts/exam-agent/agent.py --url "https://.../examen.pdf" \
  --region Murcia --year 2026 --month Junio --license PER

# Comparar con un examen ya existente en Supabase (auditoría)
python scripts/exam-agent/agent.py --file examen.pdf \
  --region Murcia --year 2026 --month Junio --license PER --db-exam-id 790

# Ver los PDFs de una página de convocatoria
python scripts/exam-agent/agent.py --discover "https://www.carm.es/web/pagina?IDCONTENIDO=75823&IDTIPO=100"

# Añadir explicaciones ya redactadas (por question_order)
python scripts/exam-agent/agent.py --file examen.pdf \
  --region Murcia --year 2026 --month Junio --license PER \
  --explanations data/tests-faltantes/2026_Junio_PER_Murcia.json
```

Salida por defecto en `scripts/exam-agent/output/`:

- `exam.json`: preguntas en el formato de la tabla `questions`.
- `meta.json`: título, región, año, mes, licencia, PDF, SHA-256.
- `report.json`: estado, incidencias, confianza y comparación con la BD.
- `*.sql`: INSERT generado con el esquema real.
- `pages/`: imágenes de las páginas si hay incidencias o con `--keep-pages`.

Con `--explanations` se copian las explicaciones del JSON indicado (por
`question_order`); sin ese parámetro se dejan a `null`.

## Cómo funciona

1. Si el PDF tiene texto vectorial, usa `pdftohtml -xml` (líneas + coordenadas).
2. Si no hay texto suficiente, renderiza a 250 dpi y aplica OCR con Tesseract.
3. Parsea preguntas (`1.-`), opciones (`a)`) y encabezados de unidad.
4. Renderiza las páginas y busca un tramo horizontal oscuro bajo cada opción
   (el subrayado oficial). Exige **exactamente una** opción subrayada.
5. Valida número de preguntas (PER 45, PNB 27, PY/CY 40), cuatro opciones,
   módulo identificado y respuestas únicas.
6. Genera el SQL y, opcionalmente, compara con la BD (`--db-exam-id`).

## Estado y seguridad

- Código de salida `0` = todo válido; `2` = revisar; `1` = error.
- **No sube nada por defecto.** `--upload` solo actúa si el estado es `ok` y
  sube primero el PDF al bucket `exams` y después inserta el examen.
- Las explicaciones se dejan a `null`; se añaden después (manual o con otro
  paso de IA) para no mezclar extracción con redacción.

## Limitaciones conocidas

- PDFs con correcciones manuales (tachados, marcas a lápiz) pueden requerir
  revisión visual.
- OCR con escaneos torcidos o de baja calidad puede fallar: el informe marca
  la confianza media y guarda las páginas para revisión.
- La detección de subrayado asume el formato habitual de la CARM (una línea
  bajo la opción correcta). Cada comunidad puede requerir un adaptador.
- El WAF de algunas webs bloquea la descarga automática; en ese caso se usa
  el lector `r.jina.ai` para descubrir enlaces, pero el PDF puede necesitar
  descarga manual (`--file`).

## Ampliar a otras comunidades

`communities.json` (v2) contiene las comunidades con su URL oficial y su
`answer_format` (`auto`, `table`, `underline`, `omr`, `vision`, `manual`).
Murcia y Andalucía están validados; el resto queda en `auto` y cae en visión si
no se reconoce el formato. Para añadir una comunidad nueva no hace falta tocar
código: añade la entrada y ejecuta `examctl.py detect` sobre un examen real.
Detalles en [PIPELINE.md](PIPELINE.md).
