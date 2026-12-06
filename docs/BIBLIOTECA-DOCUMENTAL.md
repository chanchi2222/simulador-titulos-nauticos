# Biblioteca documental náutica — Investigación e inventario

**Fecha:** 6 de diciembre de 2026
**Alcance:** Recopilación, verificación y organización de documentación oficial necesaria
para resolver los ejercicios de los exámenes de PNB, PER, PY y CY.
**Estado:** Investigación completada. Pendiente de autorizaciones para documentos protegidos.

> Esta tarea **no** incluye calculadoras, simuladores ni herramientas de navegación.

---

## 1. Arquitectura actual de Supabase (FASE 1)

### Buckets existentes

| Bucket | Público | Objetos | Tamaño | Uso |
|---|---|---|---|---|
| `exams` | sí | 615 | 329 MB | PDFs de exámenes oficiales |
| `temario` | sí | 22 | 28 MB | Temario 4 titulaciones |
| `balizamiento-images` | sí | 21 | 18 kB | Imágenes de balizas |
| `ripa-images` | sí | 18 | 28 kB | Imágenes RIPA |

**No existe** ningún bucket de documentación náutica ni tabla de catálogo documental.

### Tablas relevantes

| Tabla | Filas | Observaciones |
|---|---|---|
| `syllabus_units` | 22 | Patrón a seguir para el catálogo documental |
| `exams` | 487 activos | `pdf_url`, `pdf_url_navigation`, `solutions_url` |
| `questions` | 18.095 | — |

### Estructura de `syllabus_units` (modelo de referencia)

```
id             uuid      PK
license_type   enum      PNB|PER|PY|CY
unit_number    integer
title          text
pdf_url        text
created_at     timestamptz
```

---

## 2. Documentación necesaria (FASE 2 — contrastada con los 18.095 ejercicios)

Método: análisis de texto de todas las preguntas de cada titulación buscando
referencias explícitas a documentos, puertos, cartas y años.

### Resumen por titulación

| Titulación | Preguntas | Anuario | Almanaque | "carta" | "tabla" | Con imagen |
|---|---|---|---|---|---|---|
| PNB | 3.051 | 0 | 0 | 5 | 0 | 552 |
| PER | 6.970 | 3 | 0 | 192 | 0 | 965 |
| **PY** | 4.399 | **28** | 0 | **229** | 17 | 8 |
| **CY** | 3.675 | 1 | **45** | 6 | 15 | 29 |

**Conclusión:** el documento crítico de PY es el **Anuario de Mareas**;
el de CY es el **Almanaque Náutico**. PNB prácticamente no necesita documentación.

---

### 2.A Anuario de Mareas (PY)

**Volumen:** 143 preguntas de mareas en PY (3,3 % del total), 28 menciones explícitas
al Anuario. Concentradas en el módulo "Navegación carta".

**Tres formatos de ejercicio detectados:**

| Formato | Necesita Anuario | Ejemplo real |
|---|---|---|
| Datos inline en el enunciado | ❌ No | «Del anuario: pleamar 08:30 → 5,55 m; bajamar 14:45 → 2,05 m…» |
| Datos parciales + corrección | ⚠️ Parcial | «Del Anuario se obtienen: ca = 0,30 m, abjp = 0,65 m» |
| Referencia a puerto + fecha | ✅ **Sí** | «20 de marzo de 2026, bajo de Chipiona, Sc = 1,02 m» |

**Puertos citados (por frecuencia):** Tarifa (85), Barbate (83), Punta Europa (66),
Cabo Trafalgar (65), Punta Almina (65), Punta Carnero (62), Punta Cires (61),
Punta Paloma (42), Cádiz, Chipiona, Conil, Mazagón, Vigo, San Ciprián, Arrecife.

**Años requeridos:** 2015–2026 (predominio 2022–2026).

---

### 2.B Almanaque Náutico (CY)

**Volumen:** 45 menciones explícitas en CY. Módulo "Cálculo de navegación".

**Estrellas citadas por número del Almanaque:**

| Nº | Estrella | Nº | Estrella |
|---|---|---|---|
| 6 | Diphda | 21 | Capella |
| 13 | Acamar | 26 | Alnitak |
| 15 | Algol | 55 | Denebola |

**Datos que exige el ejercicio:** horario en Greenwich (hG) de la estrella,
declinación, horario de Aries, y en algunos casos datos del Sol.

**Años requeridos:** 2015–2026.

---

### 2.C Cartas náuticas

**Volumen:** 229 menciones en PY, 192 en PER, 6 en CY, 5 en PNB.

**Zona predominante:** Estrecho de Gibraltar y golfo de Cádiz
(Tarifa, Punta Carnero, Punta Cires, Punta Almina, Punta Europa, Cabo Trafalgar,
Punta Paloma, Barbate, Cádiz, Chipiona, Conil, Mazagón).

**Números de carta citados explícitamente:** 36, 218, 20 (solo 5 casos en total).

**Estado en la app:** los PDF de examen almacenados son en su mayoría de 1 página
(hoja de respuestas escaneada). **Las cartas no están incluidas.**

### Cartas identificadas como relevantes

Del análisis de la zona geográfica de los ejercicios, la carta imprescindible es la
**Carta del Estrecho de Gibraltar** (cubre Tarifa, Punta Carnero, Punta Cires,
Punta Almina, Punta Europa, Cabo Trafalgar, Punta Paloma).

Cartas complementarias que aparecen en ejercicios de otras zonas:
- Aproche de Málaga, Marbella, Puerto Banús, Sotogrande, Algeciras
- Cabo Finisterre a Cádiz
- Estepona a Punta Calaburras
- Ría de Vigo / San Ciprián
- Islas Canarias (Arrecife, Tenerife)

Todas son publicaciones comerciales del IHM. **No se pueden descargar ni
redistribuir sin licencia.**

---

### 2.D Tablas complementarias

| Documento | ¿Necesario? | Justificación |
|---|---|---|
| Tablas de correcciones (12.os) | ✅ Sí | Incluidas en el Anuario de Mareas |
| Tablas astronómicas de corrección | ✅ Sí | Incluidas en el Almanaque Náutico |
| Tabla de estrellas (navegables) | ✅ Sí | Parte del Almanaque |
| INT-1 Símbolos y abreviaturas | ⚠️ Útil | 2018, IHM |
| Señalización Marítima (IALA) | ⚠️ Útil | 2022, IHM — ya cubierto por temario |
| RIPA | ⚠️ Útil | 2016, IHM — ya cubierto por temario |
| Código Internacional de Señales | ❌ No | No aparece en los ejercicios |
| Derroteros 1–10 | ❌ No | No se citan en los ejercicios |
| Libros de Faros | ❌ No | Datos en cartas |
| Distancias entre Puertos | ❌ No | No se citan |
| SRVH | ❌ No | Técnico, ajeno al examen |

---

## 3. Fuentes oficiales y derechos de utilización (FASE 3)

### 3.A Instituto Hidrográfico de la Marina

Todas las publicaciones del IHM son **de venta a través de Agencias de Venta**.
La web solo ofrece **imágenes de previsualización**, no descargas.

| Publicación | Edición | Acceso | Redistribución |
|---|---|---|---|
| **Anuario de Mareas** | 2026 | Previsualización | ❌ Sujeta a compra |
| **Anuario de Mareas Regional** | 2021 (6 vols.) | Previsualización | ❌ Sujeta a compra |
| Derroteros 1–10 | 2019–2025 | Previsualización | ❌ Sujeta a compra |
| Libros de Faros I y II | 2025 | Previsualización | ❌ Sujeta a compra |
| Radioseñales Náuticas | 2023 | Previsualización | ❌ Sujeta a compra |
| INT-1 Símbolos y abreviaturas | 2018 | Previsualización | ❌ Sujeta a compra |
| Señalización Marítima | 2022 | Previsualización | ❌ Sujeta a compra |
| RIPA | 2016 | Previsualización | ❌ Sujeta a compra |
| Código Internacional de Señales | 2017 | Previsualización | ❌ Sujeta a compra |
| Distancias entre Puertos | 2018 | Previsualización | ❌ Sujeta a compra |
| Catálogo de Cartas | 2020 | Previsualización | ❌ Sujeta a compra |
| **SRVH** | 2023 | ✅ **PDF libre** | ✅ Uso libre |

**URL base:** https://armada.defensa.gob.es/ihm/

### 3.B API oficial de mareas del IHM — ✅ GRATUITA

```
http://ideihm.covam.es/api-ihm/getmarea?request=gettide&id=39&format=json&date=20260320
http://ideihm.covam.es/api-ihm/getmarea?request=getlist&format=json
```

- **70 puertos** oficiales
- Datos diarios de pleamares y bajamares con hora y altura
- Cobertura: **2020 en adelante** (antes: «No existen datos para esa fecha»)
- Respuesta JSON, TXT o XML

**Valor:** es la única fuente oficial gratuita de datos de marea.
Cubre los puertos de todos los ejercicios (Chipiona 39, Vigo 29, Conil 46,
Arrecife 53, Santander 3, Cádiz 42, Mazagón 36).

### 3.C Real Instituto y Observatorio de la Armada (ROA)

- **No publica el Almanaque Náutico en línea.**
- Sección «Efemérides» (Sol, Luna, Eclipses, Ocultaciones, Miscelánea) sin tablas descargables.
- La aplicación de efemérides enlazada (`www2.roa.es/Efemerides/`) devuelve **HTTP 404**.

**URL:** https://armada.defensa.gob.es/ArmadaPortal/page/Portal/ArmadaEspannola/cienciaobservatorio/prefLang-es/

### 3.D Catálogo de cartas náuticas (consulta)

```
https://armada.defensa.gob.es/ihm/Aplicaciones/Catalogo/Index_catalogo_json.html
```
Consulta de cartas disponibles. No permite descarga de las cartas.

---

## 4. Conclusión sobre derechos

**Ninguno de los tres documentos prioritarios puede alojarse legalmente sin autorización:**

| Documento | Naturaleza | ¿Se puede subir a Supabase? |
|---|---|---|
| Anuario de Mareas | Publicación comercial IHM | ❌ No sin licencia |
| Almanaque Náutico | Publicación comercial ROA | ❌ No sin licencia |
| Cartas náuticas | Publicación comercial IHM | ❌ No sin licencia |
| SRVH | Documento oficial libre | ✅ Sí |
| Datos de la API de mareas | Servicio público | ⚠️ Requiere respetar condiciones de uso |

**Acción necesaria:** solicitar autorización escrita al IHM (Instituto Hidrográfico
de la Marina) y al ROA para el uso didáctico de sus publicaciones dentro de una
plataforma de pago. Es una petición razonable y habitual en el sector.

**Mientras no haya autorización:** la biblioteca solo puede contener
**referencias y enlaces oficiales**, no los archivos.

---

## 5. Estructura propuesta en Supabase Storage

Adaptada a la arquitectura existente (buckets planos con carpetas por licencia,
igual que `temario/`):

```
nautical-documentation/          ← bucket nuevo (público)
│
├── py/
│   ├── anuario-mareas/
│   │   ├── anuario-mareas-2022.pdf
│   │   └── ...
│   └── cartas/
│       └── carta-445-estrecho.pdf
│
├── cy/
│   ├── almanaque-nautico/
│   │   └── almanaque-nautico-2026.pdf
│   └── tablas/
│
├── general/
│   ├── int-1-simbolos-2018.pdf
│   └── srvh-2023.pdf
│
└── convocatorias/
    ├── andalucia/
    └── murcia/
```

**Alternativa mientras no haya autorización:** crear el bucket vacío y usar la
tabla como catálogo de referencias con `storage_path = NULL`.

---

## 6. Tabla propuesta: `nautical_documents`

Sigue el patrón de `syllabus_units`, ampliado con los campos solicitados:

```sql
CREATE TABLE public.nautical_documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title             text NOT NULL,
  description       text,
  document_type     text NOT NULL,          -- anuario_mareas | almanaque | carta_nautica | tabla | otro
  license_type      public.license_type,    -- NULL = general
  region            text,                   -- NULL = todas
  publication_year  integer,
  edition           text,
  storage_path      text,                   -- NULL si solo referencia
  source_url        text,
  issuing_authority text,
  publication_date  date,
  is_active         boolean DEFAULT true,
  usage_rights      text,                   -- libre | requiere_autorizacion | solo_referencia
  notes             text,
  created_at        timestamptz DEFAULT now()
);

ALTER TABLE public.nautical_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "nautical_documents_public_read"
  ON public.nautical_documents FOR SELECT
  TO anon, authenticated
  USING (is_active = true);
```

**No se modifica ninguna tabla existente.**

---

## 7. Matriz documento ↔ ejercicio

| Tipo de ejercicio | Titulación | Módulo | Documento necesario | ¿Está en la app? |
|---|---|---|---|---|
| Sonda a una hora, puerto + fecha | PY | Navegación carta | Anuario de Mareas del año | ❌ |
| Sonda con datos inline | PY | Navegación carta | Ninguno | ✅ |
| Hora a la que hay sonda X | PY | Navegación carta | Anuario de Mareas | ❌ |
| Sonda con corrección por presión | PY | Navegación carta | Anuario + tablas | ❌ |
| Rumbo de aguja, situación, demoras | PY / PER | Navegación carta | Carta náutica del Estrecho | ❌ |
| hG y declinación de estrella | CY | Cálculo de navegación | Almanaque Náutico | ❌ |
| Paso por meridiano de estrella | CY | Cálculo de navegación | Almanaque Náutico | ❌ |
| Determinante / recta de altura | CY | Cálculo de navegación | Almanaque Náutico | ❌ |
| Balizamiento, RIPA, teoría | Todas | Genérico | Ninguno | ✅ |

---

## 8. Inventario de documentos a conseguir

### Prioridad 1 — bloquean ejercicios

| Nº | Documento | Años necesarios | Estado |
|---|---|---|---|
| 1 | Anuario de Mareas | 2015–2026 | ❌ Comercial. Solicitar licencia |
| 2 | Almanaque Náutico | 2015–2026 | ❌ Comercial. Solicitar licencia |
| 3 | Carta del Estrecho de Gibraltar | — | ❌ Comercial. Solicitar licencia |

### Prioridad 2 — mejoran la experiencia

| Nº | Documento | Edición | Estado |
|---|---|---|---|
| 4 | INT-1 Símbolos y abreviaturas | 2018 | ❌ Comercial |
| 5 | Señalización Marítima IALA | 2022 | ❌ Comercial |
| 6 | RIPA | 2016 | ❌ Comercial |

### Disponible ya

| Nº | Documento | Estado |
|---|---|---|
| 7 | SRVH | ✅ PDF libre |
| 8 | Datos de marea vía API IHM | ✅ Gratuito (2020+) |
| 9 | Catálogo de cartas | ✅ Consulta web |

---

## 8.bis FUENTE ALTERNATIVA ENCONTRADA: Navsoft (almanaques gratuitos)

**URL:** http://navsoft.com/downloads.html

Navsoft publica **gratuitamente** almanaques náuticos en PDF para los años
**1990–2020**, además de tres tablas complementarias:

- `Sight_Corrections.pdf` — correcciones de altura
- `Increments_and_Corrections.pdf` — incrementos y correcciones
- `Moon_Corrections.pdf` — correcciones totales de la Luna

### Contenido verificado (descargado y analizado el de 2019, 136 páginas):

| Dato | ¿Está? |
|---|---|
| GHA de Aries | ✅ |
| SHA y declinación de estrellas | ✅ |
| Declinación del Sol | ✅ |
| Incrementos horarios | ✅ |
| Paralajes y semidiámetros | ✅ |

**Tabla de estrellas:** 56 estrellas con SHA y declinación, **ordenadas
alfabéticamente y SIN numeración**. Ejemplo real:

```
Acrux     173°05.0   63°11.8 S
Aldebaran 290°44.7   16°32.7 N
Capella   280°28.4   46°00.9 N
Denebola  182°29.8   14°27.9 N
Diphda    348°52.1   17°53.2 S
```

### ⚠️ Limitaciones críticas para tus exámenes

1. **No usa la numeración del Almanaque Náutico español.** Tus ejercicios de CY
   dicen «estrella 26 del Almanaque Náutico», «estrella 55», etc. El almanaque de
   Navsoft no numera las estrellas.
2. **Faltan estrellas que sí aparecen en tus exámenes:** Alnitak (nº 26) y
   Algol (nº 15) **no están** en la tabla de Navsoft.
3. **Solo cubre hasta 2020.** Tus exámenes de CY son mayoritariamente de
   2023–2026, fuera de cobertura.

### Veredicto

El almanaque de Navsoft **no sustituye** al Almanaque Náutico oficial para
resolver los ejercicios tal y como están redactados, porque la numeración de
estrellas es la clave del enunciado.

**Sí es útil** como fuente gratuita de:
- GHA de Aries (necesario en todos los ejercicios de astronomía)
- SHA y declinación de las 56 estrellas comunes

### Cómo obtenerlo legalmente
La web de Navsoft ofrece las descargas abiertamente. **Antes de redistribuirlas
dentro de una plataforma de pago conviene pedir permiso por escrito a Navsoft**
(la academia «Estudias o Navegas» indica que las usa «con autorización de
Navsoft»). Contacto en http://navsoft.com/contact.html

---

## 9. Documentos que faltan por completo

Estos **no se han localizado en ninguna fuente oficial gratuita** y requieren
consulta directa al organismo:

1. **Anuario de Mareas de años anteriores a 2020** — la API del IHM solo sirve 2020+.
   Muchos ejercicios de PY son de 2015–2019. Sin el Anuario de papel de esos años
   los ejercicios no son resolubles con datos oficiales.
2. **Almanaque Náutico en cualquier año** — no hay edición en línea.
3. **Cartas náuticas en formato digital** — solo se venden en papel.

---

## 10. Siguientes pasos recomendados

1. **Solicitar autorización al IHM** para el uso didáctico del Anuario de Mareas
   y las cartas dentro de la plataforma. Dirección de contacto: área de
   Publicaciones del IHM (Montalbán, 2, 28014 Madrid).
2. **Solicitar autorización al ROA** para el Almanaque Náutico.
3. Mientras se tramita: crear la tabla `nautical_documents` y cargarla con
   **referencias** (título, organismo, edición, URL oficial, año), sin archivos.
4. Evaluar si, con autorización, conviene usar la **API del IHM** para mostrar
   datos de marea reales en pantalla (requiere respetar sus condiciones de uso).
5. Los **21 ejercicios de marea anteriores a 2020** deberían marcarse en la base
   de datos para excluirlos de simulacros aleatorios, ya que no hay forma de
   resolverlos sin el Anuario de esos años.
