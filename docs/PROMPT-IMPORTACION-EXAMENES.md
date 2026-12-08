# PROMPT MAESTRO — Recopilación e importación de exámenes náuticos

Copia y pega este prompt completo al iniciar una sesión de trabajo sobre
recopilación de exámenes para Náutica Recreo España.

---

## 0. CONTEXTO DEL PROYECTO

Trabajas sobre **Náutica Recreo España** (`nauticarecreoespana.es`), una
plataforma de preparación de titulaciones náuticas de recreo españolas.

**Stack:**
- Frontend: JavaScript vanilla + Vite + Tailwind
- Backend: Supabase (Postgres + Storage + Edge Functions)
- Proyecto Supabase: `lizdcgchdwoejgvsywnn`
- Repo: `chanchi2222/simulador-titulos-nauticos`
- Directorio de trabajo: `C:\Users\chanc\Desktop\proyecto claude\titulos de patrones pro`

**Titulaciones y estructura oficial (RD 875/2014):**

| Titulación | Preguntas | Distribución por posición |
|---|---|---|
| **PER** | 45 | 1-4 Nomenclatura · 5-6 Amarre y fondeo · 7-10 Seguridad · 11-12 Legislación · 13-17 Balizamiento · 18-27 Reglamento (RIPA) · 28-29 Maniobra · 30-32 Emergencias · 33-36 Meteorología · 37-41 Teoría de la navegación · 42-45 Carta de navegación |
| **PNB** | 27 | 1-4 Nomenclatura · 5-6 Amarre y fondeo · 7-10 Seguridad · 11-12 Legislación · 13-17 Balizamiento · 18-27 Reglamento (RIPA) |
| **PY** | 40 | 1-10 Seguridad en la mar · 11-20 Meteorología · 21-30 Teoría de navegación · 31-40 Navegación carta |
| **CY** | 40 | 1-10 Teoría de navegación · 11-20 Cálculo de navegación · 21-30 Meteorología · 31-40 Inglés |

**Regla de oro del módulo:** el módulo se asigna **por la posición** de la
pregunta en el examen, nunca por lo que "parezca" el contenido. Los nombres
deben coincidir EXACTAMENTE con los de `js/config.js`.

---

## 1. OBJETIVO

Importar exámenes oficiales históricos a Supabase de forma que cada examen
quede **perfecto y verificado**, con:

1. **Examen**: título, región, año, mes, titulación, PDF en Storage
2. **Preguntas**: texto completo, 4 opciones (a/b/c/d), respuesta correcta
3. **Explicaciones**: una por pregunta, justificando la opción correcta
4. **Material de referencia** para PY y CY (lo que se necesita para resolver)
5. **Verificación automática** que demuestre que todo está correcto

**Criterio de "perfecto":**
- Todas las preguntas esperadas presentes (45/27/40/40)
- 100% con 4 opciones no vacías
- 100% con respuesta correcta válida (índice 0-3)
- 100% con módulo asignado
- 100% con explicación
- PDF accesible públicamente
- Orden de preguntas consecutivo 1..N
- Sin texto bilingüe mezclado, sin marcas de agua, sin pies de página

---

## 2. ESQUEMA DE DATOS

### Tabla `exams`

```sql
id              bigserial PK
title           text        -- "PER - Andalucía - Marzo 2026 (Modelo A)"
region          text        -- "Cataluña", "Andalucía", "Murcia", "Madrid"...
year            integer
month           text        -- "Marzo", "Junio", "Noviembre" (NUNCA null)
license_type    enum        -- PER | PNB | PY | CY
pdf_url         text        -- URL pública de Supabase Storage
solutions_url   text        -- opcional
pdf_url_navigation text     -- opcional (módulo de navegación)
is_active       boolean default true
position_offset integer default 0   -- 20 en exámenes partidos («Módulo Navegación» de PY/CY)
module_source   text default 'position' -- 'position' | 'content' (etiqueta revisada a mano)
```

**Storage:** bucket `exams` (público). Ruta recomendada:
`{region_slug}/{year}/{exam_id}.pdf`

### Tabla `questions`

```sql
id              bigserial PK
exam_id         bigint FK → exams.id
license_type    enum
module          text        -- nombre EXACTO de config.js
question_text   text        -- enunciado limpio
options         jsonb       -- ["opción a","opción b","opción c","opción d"]  (array de 4, índice 0=a)
correct_index   integer NOT NULL   -- 0=a, 1=b, 2=c, 3=d
explanation     text        -- justificación breve
image_url       text        -- opcional (preguntas con figura)
question_order  integer     -- posición oficial 1..N
reference_data  jsonb       -- datos de referencia (ver §5)
needs_material  text        -- motivo si no es resoluble (ver §5)
```

**⚠️ `correct_index` es NOT NULL.** Si una pregunta no tiene respuesta, NO se
inserta (o se inserta el examen sin ella). Nunca dejar null. Tampoco usar `-1`
como «sin respuesta»: la app lo pinta como opción 0. Si no hay respuesta válida,
la fila no se inserta.

**⚠️ Exámenes partidos.** Asturias y Canarias publican PY/CY en dos mitades
(«Módulo Genérico» y «Módulo Navegación»), cada una de 20 preguntas renumeradas
1..20. En ellos la regla de posición pura no vale: se guarda el desplazamiento
en `exams.position_offset` (PY: Genérico 0 / Navegación 20; CY: Navegación 0 /
Genérico 20) y el módulo se calcula con `question_order + position_offset`.
Cuando el reparto de un examen no sigue el estándar (p. ej. exámenes antiguos
con el bloque de inglés en 11-20), se conserva la etiqueta de contenido y el
examen se marca `module_source='content'`; la auditoría no lo compara con la
posición.

---

## 3. FUENTES

### 3.1 Fuente principal: mundobarco.com

Agregador que empareja examen + hoja de respuestas.

```
https://mundobarco.com/examenes-pdf/{comunidad}/{año}
https://mundobarco.com/examenes-pdf/descargar/{id}
```

Comunidades (slug): `andalucia`, `asturias`, `baleares`, `canarias`,
`cataluna`, `valenciana`, `galicia`, `dgmm`, `murcia`, `euskadi`, `melilla`

Los enlaces tienen la forma:
```html
<a href="/examenes-pdf/descargar/1871" title="Examen PER Andalucía 2026 2ª convocatoria Modelo A">
<a href="/examenes-pdf/descargar/1876" title="Respuestas PER Andalucía 2026 2ª convocatoria Modelo A">
```

**⚠️ Rate limiting:** devuelve `HTTP 429` si se descargan PDFs seguidos.
Usar pausa de **3,5 s** entre exámenes y reintentos con espera exponencial
(5 s, 20 s, 45 s).

### 3.2 Fuente oficial (cuando exista)

Preferir siempre lo oficial para verificar autenticidad:
- IHM: `https://armada.defensa.gob.es/ihm/`
- Cataluña: `http://nautica.gencat.cat` (solo publica fechas, no exámenes)
- Andalucía, Murcia, Madrid: URLs cambian cada convocatoria

**Los PDFs de mundobarco SON documentos oficiales** (llevan membrete,
código de examen tipo `B0626PEE-1`, etc.). Mundobarco solo los recopila.

---

## 4. EXTRACCIÓN — TÉCNICAS VERIFICADAS

### 4.1 Preguntas: del texto del PDF

```bash
pdftotext -layout examen.pdf examen.txt
```

**Formatos de numeración encontrados:**

| Año/formato | Patrón | Ejemplo |
|---|---|---|
| 2026 Cataluña | `N.-` | `1.- Com s'anomena...` |
| 2025 y antes | `N.` | `1. Com s'anomenen...` |

Regex robusto: `(?:^|\n)\s*(\d{1,2})\.(?:-|\s)`

**Opciones:** `a) ... \n b) ... \n c) ... \n d) ...`

### 4.2 Respuestas: **LAS MARCAS ROJAS** (descubrimiento clave)

Las hojas de respuestas de Cataluña marcan la opción correcta **en rojo**.
NO son X manuscritas: es una capa roja sobre la casilla.

**Detección determinista (sin IA):**

```python
# 1. Renderizar la hoja a 300 DPI
pdftoppm -jpeg -r 300 -f 1 -l 1 hoja.pdf hoja

# 2. Máscara de rojo
b, g, r = cv2.split(img)
mask = ((r > 140) & (g < 110) & (b < 110))

# 3. Localizar cada casilla a/b/c/d con coordenadas EXACTAS
pdftotext -bbox hoja.pdf hoja_bbox.html
# extraer <word xMin yMin xMax yMax>a</word> etc.

# 4. Para cada número de pregunta: buscar 4 letras en su misma fila
#    (|Δy| < 4.5) a su derecha, ordenadas por X → a,b,c,d
# 5. Medir píxeles rojos en cada casilla
# 6. La que tenga rojo (>30 px) y el resto a 0 → respuesta
```

**Verificación de fiabilidad:** cada pregunta debe tener EXACTAMENTE una
casilla con rojo y las otras tres a 0. Si no, descartar la pregunta.

**⚠️ Los modelos de visión NO sirven para esto.** Probados gpt-5-nano,
gemma-3-12b y mistral-small: coincidencia entre ellos del 24-28% (azar).
El rojo no se distingue bien en escala de grises. El color es la clave.

### 4.3 Limpieza del texto — TRAMPAS CONOCIDAS

**a) Glifos de fuentes de símbolos**

Los PDFs de Cataluña usan `U+F0B7` (y similares en `U+E000–U+F8FF`) como
viñeta. Hay que eliminarlos ANTES de cualquier comparación, o la cabecera
de unidad no se detecta:

```python
PRIVATE_USE = re.compile(r'[\ue000-\uf8ff]')
texto = PRIVATE_USE.sub('', texto)
```

**b) Cabeceras de unidad**

Líneas tipo `UT2 Elements d'amarratge i fondeig / UT2 Elementos de amarre y fondeo (5-6)`.
Si no se eliminan, **se cuelan como opción d) de la pregunta anterior**.

Patrón: `^\W*UT\d*\b.*`

**c) Marcas de agua intercaladas**

Fragmentos de texto en mayúsculas y cortos: `C T, R AR`, `L' E`, `ZA EN P PI`,
`R LM UI C`, `IÓ S C O`. **Ojo: pueden llevar comas y apóstrofos.**

Patrón: `^[A-ZÁÉÍÓÚÑ'’\s\.,:]{1,22}$`

**d) Pies de página**

`Carrer del Mediterrani, 2`, `43860 L'Ametlla de Mar`, `Tel.:`, `Fax:`,
`http://nautica.gencat.cat`, `Espai reservat pels càlculs`,
`Generalitat de Catalunya`, `Escola de Capacitació Nauticopesquera`,
`Clau / Clave:`, `Nom i cognoms:`, `NIF/`.

**e) Texto bilingüe**

Dos variantes:
- Misma línea: `Guardins. / Guardines.` → quedarse con el castellano
- Líneas separadas: catalán, luego castellano que empieza por `¿`

**⚠️ Cuidado con el separador:** puede ser `"/ "`, `"./"`, `"?/"`. Si se
hace `split('/')` y se toma el último segmento sin más, se puede coger una
cabecera en lugar de la opción. Verificar que el resultado tiene contenido real.

**f) Números de página y rangos**

`1/10`, `(1-4)` → eliminar.

---

## 5. PY Y CY — MATERIAL PARA RESOLVER LOS EJERCICIOS

Los ejercicios de navegación necesitan documentos externos. La app debe
proporcionarlos o excluir la pregunta.

### 5.1 `reference_data` (jsonb) — datos que SÍ se pueden dar

**Tabla de mareas** (obtenida de la API oficial del IHM):

```json
{
  "type": "tide_table",
  "source": "Instituto Hidrográfico de la Marina",
  "source_url": "https://armada.defensa.gob.es/ihm/",
  "port": "Chipiona",
  "date": "2026-03-20",
  "tides": [
    {"hora": "02:45", "altura": 3.572, "tipo": "pleamar"},
    {"hora": "08:50", "altura": 0.213, "tipo": "bajamar"}
  ]
}
```

**API oficial de mareas (gratuita):**
```
http://ideihm.covam.es/api-ihm/getmarea?request=getlist&format=json
http://ideihm.covam.es/api-ihm/getmarea?request=gettide&id=39&format=json&date=20260320
```
- 70 puertos oficiales
- Datos desde **2020** (antes: «No existen datos para esa fecha»)
- Formato de fecha: `YYYYMMDD`

**Extracción de puerto y fecha del enunciado:**
- Fecha: `(\d{1,2})\s*(?:de\s+)?([a-z]+)\s+de\s+(\d{4})` o `dd/mm/yyyy`
- Puerto: buscar el nombre más largo de la lista oficial que aparezca en el texto
- **⚠️ Inferir de preguntas hermanas:** muchas preguntas del mismo examen
  comparten puerto y fecha. Si una no lo dice, tomarlo de otra del mismo examen.
- **⚠️ NO usar alias de menos de 5 caracteres** ("el", "san", "puerto"):
  "El Puerto de Santa María" matchea cualquier texto con "el".

### 5.2 `needs_material` (text) — preguntas no resolubles

Valores: `anuario_mareas`, `almanaque`, `carta_nautica`

**Regla: precisión sobre exhaustividad.** Mejor no marcar que marcar una
pregunta buena (perderíamos contenido válido).

**Antes de marcar, comprobar que la pregunta NO trae los datos:**

| Tipo | Datos que la hacen respondible |
|---|---|
| Mareas | Tabla completa inline (≥2 horas + ≥3 alturas), o «altura de la bajamar» + «corrección aditiva» con valores |
| Almanaque | Da `hG`, `hL` o `declinación` con valor numérico en grados |
| Carta | Tiene `image_url` con la carta |

**Patrones que NO deben marcarse (falsos positivos típicos):**
- «declinación **magnética**» (es de PER, no astronómica)
- Preguntas teóricas que solo mencionan la palabra "almanaque"
  («¿Qué sistema de coordenadas puede ser publicado en el almanaque?»)
- Preguntas que piden latitud/altura y ya dan la declinación

**En la app:** las preguntas con `needs_material` se excluyen de test
aleatorio, simulacros y práctica por tema, pero **NO** al abrir un examen
oficial concreto.

### 5.3 La RPC `get_random_questions`

```sql
CREATE OR REPLACE FUNCTION public.get_random_questions(
  p_limit integer DEFAULT 30,
  p_region text DEFAULT 'all',
  p_license_type text DEFAULT 'PER'
)
RETURNS SETOF public.questions
LANGUAGE sql STABLE
AS $function$
  SELECT q.*
  FROM public.questions q
  LEFT JOIN public.exams e ON e.id = q.exam_id
  WHERE q.license_type = p_license_type::public.license_type
    AND q.needs_material IS NULL
    AND (p_region = 'all' OR e.region = p_region)
  ORDER BY RANDOM()
  LIMIT p_limit;
$function$;
```

**⚠️ Errores que ya cometimos aquí:**
- No filtraba por titulación → devolvía preguntas de PER en tests de PY
- Excluía TODO el módulo "Carta" → PY y CY perdían su tema central
- No excluía `needs_material`

---

## 6. EXPLICACIONES

**Modelo:** `deepseek/deepseek-v4.1-flash` en OpenRouter.

**⚠️ CRÍTICO: desactivar el razonamiento**, si no consume todos los tokens
y devuelve cadena vacía:

```javascript
body: JSON.stringify({
  model: 'deepseek/deepseek-v4.1-flash',
  messages: [{ role: 'user', content: prompt }],
  max_tokens: 3500,
  temperature: 0.2,
  reasoning: { enabled: false },   // ← IMPRESCINDIBLE
})
```

**Lotes de 15 preguntas.** Coste real: **$0,079 por 1.946 explicaciones**
(≈ $0,0005 por examen de 45).

**Prompt:**
```
Eres profesor de titulaciones náuticas de recreo en España.
Para cada pregunta escribe una explicación BREVE (1-2 frases, máximo 180
caracteres) que justifique por qué la opción marcada (índice r: 0=a, 1=b,
2=c, 3=d) es la correcta. Directo, técnico, en español. No repitas el enunciado.

Preguntas: [{n, t, o:[a,b,c,d], r}]
Responde SOLO con: [{"n":1,"e":"..."}]
```

**Fallback:** si el crédito se agota (HTTP 402), reintentar con modelos
gratuitos (`google/gemma-3-12b-it`, `mistralai/mistral-small-3.2-24b-instruct`).

---

## 7. VERIFICACIÓN — LO MÁS IMPORTANTE

**No dar por bueno un examen sin pasar estas comprobaciones.**

### 7.1 Auditoría por examen

```
□ PDF accesible (HEAD → 200, content-type application/pdf)
□ month no es null
□ license_type no es null
□ title coherente (contiene titulación + región + mes + año)
□ nº preguntas == esperado (PER 45, PNB 27, PY 40, CY 40)
□ question_order consecutivo 1..N sin huecos
□ question_text no vacío y ≥ 8 caracteres
□ options es un array de 4 textos no vacíos (índice 0=a … 3=d)
□ correct_index entero entre 0 y 3
□ module canónico para la titulación (y coherente con la posición si module_source='position')
□ explanation no vacía
```

### 7.2 Verificación de las respuestas

**Comprobación estructural (automática):**
- Cada pregunta de la hoja de respuestas tiene EXACTAMENTE una casilla marcada
- Las otras tres casillas tienen 0 píxeles rojos
- Distribución de letras realista (no cíclica tipo `a,b,c,d,a,b,c,d`)

**Comprobación semántica (manual, muestra):**
Leer 10-12 preguntas al azar y comprobar que la opción marcada responde
correctamente al enunciado. **Si una falla, revisar el resto del examen.**

### 7.3 Verificación de la app

```bash
node scripts/test-app-completo.mjs
```
Debe dar **34/34**. Comprueba: carga de exámenes, preguntas completas,
RPC aleatorio, práctica por tema, temario, tablas, RLS y Edge Functions.

### 7.4 Verificación de duplicados

Antes de insertar, comprobar que no existe ya un examen con la misma
`region + license_type + year + month (+ variante)`.
Añadir la variante al título para distinguir: `(examen 1)`, `(examen 2)`,
`(Girona)`, `(Modelo A)`.

---

## 8. PROBLEMAS CONOCIDOS Y LIMITACIONES

### 8.1 Preguntas con figura

Muchas preguntas dicen «¿Cómo se llama la pieza del dibujo?» y el dibujo es
una **imagen**, no texto. No se pueden extraer con `pdftotext`.

**Consecuencia:** algunos exámenes quedan con 42-44 preguntas en vez de 45.
La app escala la nota proporcionalmente, así que **el examen funciona**.

**Solución futura:** extraer la imagen de la página con `pdfimages` y asociarla
a la pregunta como `image_url`.

### 8.2 Número de pregunta en el margen

En algunos PDFs el número aparece al final del bloque, no antes del texto:

```
¿Cuál será nuestra situación estimada a HRB=0930?
   a) ... b) ... c) ... d) ...

        45          Espai reservat pels càlculs
```

El parser no lo detecta. Se puede intentar recuperar buscando bloques con
opciones sin número, pero **el enunciado queda partido entre líneas**
y sale incompleto → mejor dejarlo que meter basura.

### 8.3 PDFs escaneados de 1 página

Algunos PDFs son solo la hoja de respuestas escaneada (2 caracteres de texto),
sin el examen. No sirven.

### 8.4 Exámenes sin hoja de respuestas

Mundobarco a veces tiene el examen pero no la plantilla (`sol=-`).
No se pueden importar: sin respuesta correcta no hay pregunta válida.

### 8.5 Documentos de PY/CY no disponibles legalmente

| Documento | Estado |
|---|---|
| Anuario de Mareas | Comercial IHM. Solo la venta. API gratuita desde 2020 |
| Almanaque Náutico | Comercial ROA. No publicado online |
| Cartas náuticas | Comerciales IHM |
| Tablas de corrección | Gratuitas en navsoft.com/downloads.html |
| Almanaque Navsoft | Gratuito 1990-2020, pero SIN numeración española de estrellas |

**Nunca alojar publicaciones comerciales sin autorización escrita.**

### 8.6 Galicia: OCR defectuoso (pendiente de reimportar)

Los 52 exámenes de Galicia (2022-2026) se importaron de PDFs escaneados en
gallego/castellano y el OCR destroza el texto («Distintos que el equilibrio es
estable cender», «La zafa hidrostática de una radiobúa»). Además **ninguno tiene
`pdf_url`**, así que no se puede verificar contra el original. No merece la pena
parchear el texto: hay que reimportar desde el PDF fuente o desactivarlos.
Generar explicaciones sobre esos enunciados solo produce justificaciones
inventadas.

---

## 9. FLUJO DE TRABAJO RECOMENDADO

```
1. DETECTAR
   - Leer índice de mundobarco de la comunidad/año
   - Emparejar Examen ↔ Respuestas por el title
   - Comparar con lo que ya hay en Supabase (region|licencia|año|mes|variante)

2. DESCARGAR (con pausa 3,5 s y reintentos ante 429)
   - PDF del examen
   - PDF de respuestas

3. EXTRAER
   - Preguntas: pdftotext + limpieza de trampas (§4.3)
   - Respuestas: máscara roja sobre coordenadas exactas (§4.2)
   - Verificar: 1 marca por pregunta

4. VALIDAR ANTES DE SUBIR
   - ¿nº preguntas ≥ 90% del esperado?
   - ¿cada pregunta tiene 4 opciones y respuesta?
   - Si no → NO IMPORTAR, dejar para revisión manual

5. SUBIR
   - PDF a Storage (bucket exams, público)
   - INSERT examen
   - INSERT preguntas (correct_index nunca null)

6. EXPLICACIONES
   - Lotes de 15, reasoning disabled
   - Verificar 100% de cobertura

7. MATERIAL DE REFERENCIA (PY/CY)
   - Mareas 2020+: extraer de la API del IHM → reference_data
   - Resto: marcar needs_material

8. AUDITAR
   - Ejecutar la auditoría completa (§7.1)
   - Verificar 10-12 respuestas a mano
   - Ejecutar test-app-completo.mjs (34/34)

9. DOCUMENTAR
   - Informar de: exámenes importados, preguntas, perfectos,
     incompletos y por qué
```

---

## 10. REGLAS INNEGOCIABLES

1. **Nunca modificar tablas existentes de forma destructiva.** Hacer backup
   antes de cambios masivos (`CREATE TABLE ... AS SELECT`).

2. **Nunca alojar documentos protegidos** por derechos de autor sin
   autorización escrita.

3. **Nunca insertar `correct_index` null.** Si falta la respuesta, no se
   inserta la pregunta.

4. **Nunca dar una pregunta por buena sin verificar** que su respuesta está
   soportada por el enunciado.

5. **Siempre verificar en producción** después de desplegar
   (`Ctrl+Shift+R` por el service worker).

6. **No confiar en los modelos de visión** para leer hojas de respuestas.
   Usar detección de color o lectura humana.

7. **Precisión sobre exhaustividad** al marcar preguntas irresolubles:
   mejor dejar una pregunta dudosa disponible que quitar una buena.

8. **Informar con datos, no impresiones.** Antes de afirmar que algo funciona,
   comprobarlo contra la base de datos o la API.

9. **Cuidado con los límites de la API de Supabase:** devuelve máximo
   **1.000 filas** por consulta. Paginar siempre.

10. **No hardcodear claves** en los scripts. Usar `process.env` y `.env`
    (que está en `.gitignore`). GitHub bloquea el push si detecta secretos.

---

## 11. SCRIPTS EXISTENTES EN EL REPO

| Script | Función |
|---|---|
| `scripts/cataluna-parser.py` | Extrae preguntas (texto) y respuestas (rojo) de un PDF de Cataluña |
| `scripts/cataluna-batch.py` | Descarga y parsea por lotes desde mundobarco |
| `scripts/upload-cataluna.mjs` | Sube PDF + examen + preguntas a Supabase |
| `scripts/batch-explanations.mjs` | Genera explicaciones para todos los exámenes de una región |
| `scripts/clean-bilingual.mjs` | Limpia texto bilingüe residual |
| `scripts/audit-cataluna.mjs` | Auditoría completa de calidad (solo Cataluña) |
| `scripts/audit-all.mjs` | Auditoría global: errores, avisos y PDFs (`--pdf`) |
| `scripts/db-sql.mjs` | Ejecuta SQL de mantenimiento vía Management API |
| `scripts/test-app-completo.mjs` | 34 comprobaciones de la app |
| `scripts/build-tide-extracts.mjs` | Genera extractos de marea desde la API del IHM |
| `scripts/apply-reference-data.mjs` | Aplica `reference_data` y `needs_material` |

Reutilizar y adaptar. No reescribir desde cero.
