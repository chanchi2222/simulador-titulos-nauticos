# Scripts de importación y verificación

Inventario del utillaje que acompaña a la importación de exámenes. No forma
parte de la aplicación (no se empaqueta en `dist/`); se ejecuta a mano contra los
PDF y contra Supabase.

## Por qué no estaban en `origin/main`

La historia del repositorio se dividió en el commit `700f98b`:

- rama local: 17 commits (importador, verificación astronómica, QA, scripts).
- `origin/main`: 6 commits (visor documental y panel de administración).

Los scripts se añadieron **después** de ese punto de divergencia, por lo que
nunca existieron en `origin/main`. No los borró ningún commit: `e62a61b` solo
modifica `css/styles.css` (8 líneas) y `4fc5f62` solo `admin.html` (2 líneas).
El merge del 2026-12-10 los conserva y los deja versionados en `main`.

## Inventario

| Script | Para qué sirve | Uso | Estado |
|---|---|---|---|
| `exam_parser.py` | Parser de exámenes con la respuesta correcta marcada en rojo. Soporta los formatos A y B de las comunidades. | `python scripts/exam_parser.py ...` | Validado con PDFs de Valenciana y Andalucía |
| `import-exam-modules.py` | Importa un examen PY/CY partido en módulo genérico + navegación como **un solo examen de 40**, conservando numeración y procedencia. | `python scripts/import-exam-modules.py ...` | Clave para P2; revisar antes de unir convocatorias |
| `import-exam.js` / `import-exam-auto.js` | Importadores Node (JSON → Supabase). | `npm run import-exam` | En uso |
| `almanac-reference.py` | Extrae del Almanaque Náutico los datos de las preguntas CY: Sol (fila horaria), Aries 0h y estrellas (SHA/Dec). | `python scripts/almanac-reference.py` | Validado a 0,0′ en Aries |
| `apply-almanac-reference.py` | Sube el `reference_data` generado y desmarca las preguntas ya resolubles. Tiene `--dry-run`. | `python scripts/apply-almanac-reference.py fichero.json --dry-run` | En uso |
| `attach-almanac.py` | Adjunta la página diaria del almanaque a cada pregunta de astronomía. | `python scripts/attach-almanac.py` | En uso |
| `astro_check.py` | Recalcula los ejercicios de astronomía con el almanaque y los compara con la opción marcada en rojo. | `python scripts/astro_check.py --exam 1781` | Validado con el examen 1781 |
| `astro_solve.py` | Resuelve astronomía con el algoritmo de Meeus (sin dependencias), error < 0,01°. | `python scripts/astro_solve.py ...` | Validado |
| `nav_calc.py` | Calculadora de navegación para verificar ejercicios de carta. | `python scripts/nav_calc.py ...` | **Parcial**: loxodrómica validada; otras partes no |
| `nav_check.py` | Comprobación independiente de los ejercicios de carta del examen 1780. | `python scripts/nav_check.py` | Validado con el examen 1780 |
| `gen-explanations.py` | Genera explicaciones una pregunta por llamada (TokenRouter). | `python scripts/gen-explanations.py ...` | En uso |
| `qa-one.py` | Revisión pregunta a pregunta, resumible en JSONL; relanzable sin repetir. | `python scripts/qa-one.py ...` | En uso |
| `tide-harmonic.py` | Reconstruye constantes armónicas del IHM y extrapola mareas anteriores a 2020. | `python scripts/tide-harmonic.py ...` | **Diagnóstico**: no se usa para publicar datos |

## Reglas

- Ningún script debe escribir en producción sin `--dry-run` previo y copia de
  seguridad.
- `nav_calc.py` y `tide-harmonic.py` no están completamente validados: sus
  resultados no se publican como oficiales.
- Las credenciales se leen de `.env`; no se versionan.
