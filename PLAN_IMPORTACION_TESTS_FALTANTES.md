# Plan de Importación de Tests Faltantes

**Objetivo:** Importar 59 tests PER faltantes a la base de datos  
**Estado:** Planificación  
**Prioridad:** Alta

---

## 📊 Situación Actual

### Tests Faltantes (PER)
- **2022-2026:** 28 tests (Test 03 y 04 de 14 convocatorias)
- **2016-2021:** 31 tests (Test 04, 05, 06 de convocatorias antiguas)
- **Total:** 59 tests = ~2,655 preguntas

### Verificación Completada
✅ Test 01 ≠ Test 03 (24-42% coincidencia)  
✅ Test 02 ≠ Test 04 (31-38% coincidencia)  
✅ Son exámenes únicos, NO duplicados

---

## 🔧 Enfoque de Implementación

### Opción 1: Extracción Manual con OCR ⚠️
**Tiempo estimado:** ~40-60 horas

**Proceso:**
1. Abrir cada PDF con los enunciados
2. Extraer preguntas de Test 03 y 04 manualmente
3. Usar OCR/Claude para leer preguntas
4. Formatear JSON
5. Importar a Supabase

**Ventajas:**
- Alta precisión
- Control total del proceso

**Desventajas:**
- Muy lento (59 tests × 45 preguntas = 2,655 preguntas)
- Propenso a errores humanos
- No escalable

---

### Opción 2: Solicitar JSON/Datos Oficiales ✅ RECOMENDADO
**Tiempo estimado:** 1-2 días (si existe)

**Proceso:**
1. Verificar si existe un JSON oficial de la DGMM con todos los tests
2. Verificar si hay un repositorio/fuente de datos completo
3. Importar directamente

**Ventajas:**
- Rápido y preciso
- Datos oficiales garantizados
- No requiere OCR

**Desventajas:**
- Puede no existir
- Puede requerir acceso especial

---

### Opción 3: Script Automatizado con Claude API 🚀 ÓPTIMO
**Tiempo estimado:** 4-8 horas desarrollo + 2-4 horas ejecución

**Proceso:**
1. Script que lee PDFs del directorio
2. Usa Claude API para extraer preguntas y opciones
3. Valida formato y estructura
4. Genera JSON compatible
5. Importa a Supabase

**Ventajas:**
- Automatizado (procesa 59 tests sin intervención)
- Escalable a otras regiones
- Razonablemente preciso (Claude es excelente leyendo PDFs)
- Reutilizable para futuras importaciones

**Desventajas:**
- Requiere API key de Claude
- Costo de tokens (~$20-40 USD estimado)
- Requiere revisión posterior

---

## 📋 Opción 3: Implementación Detallada

### Fase 1: Preparación (30 min)

```bash
# 1. Listar todos los PDFs de enunciados
find admin-scripts/examenes\ madrid/MADRID -name "*enunciados*.pdf"

# 2. Listar hojas de respuestas (para validación)
find admin-scripts/examenes\ madrid/MADRID -name "*test_03.jpg" -o -name "*test_04.jpg"

# 3. Crear directorio de salida
mkdir -p data/tests-faltantes
```

### Fase 2: Extracción Automatizada (3-4 horas desarrollo)

**Script:** `extract-missing-tests.js`

```javascript
// Pseudocódigo
for each PDF in enunciados_examenes_*.pdf:
  // Extraer Test 03 y Test 04
  for testNum in [03, 04]:
    // Usar Claude API para leer PDF
    questions = await extractTestFromPDF(pdf, testNum)
    
    // Validar estructura
    if (questions.length === 45) {
      // Guardar JSON temporal
      saveJSON(`temp/${year}_${month}_test_${testNum}.json`, questions)
    }
```

### Fase 3: Validación (1-2 horas)

```javascript
// Validar cada test extraído
- Verificar 45 preguntas
- Verificar 4 opciones por pregunta
- Verificar que hoja de respuestas coincide
- Detectar errores de OCR
```

### Fase 4: Importación (30 min)

```javascript
// Importar a Supabase
- Crear exámenes (Modelo C y D)
- Insertar preguntas
- Asociar con licencia PER
- Marcar como activos
```

---

## 🎯 Estructura del Scrip de Extracción

### Entrada
- PDF: `enunciados_examenes_convocatoria_abril_2026.pdf`
- Hoja respuestas: `patron_embarcaciones_recreo_madrid_abril_2026_test_03.jpg`

### Proceso
1. **Identificar secciones** del PDF por titulación:
   - PER (Patrón Embarcaciones Recreo)
   - PNB (Patrón Navegación Básica)
   - PY (Patrón de Yate)
   - CY (Capitán de Yate)

2. **Identificar tests** dentro de cada titulación:
   - Test 01, Test 02, Test 03, Test 04

3. **Extraer preguntas** (45 por test):
   - Enunciado
   - Opción A, B, C, D
   - Respuesta correcta (de hoja de respuestas)
   - Tema/módulo (si está indicado)

4. **Generar JSON**:
```json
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
      "question_text": "...",
      "options": ["A", "B", "C", "D"],
      "correct_index": 0,
      "module": "Tecnología naval"
    }
  ]
}
```

### Salida
- JSON listo para importar
- Compatible con estructura actual
- Validado contra hojas de respuestas

---

## 💰 Estimación de Costos

### Opción 1: Manual
- Costo: $0
- Tiempo: 40-60 horas
- **Costo real:** ~$600-900 USD (si valoras tu tiempo a $15/hora)

### Opción 2: JSON Oficial
- Costo: $0
- Tiempo: 1-2 días búsqueda
- **Costo real:** $0 si existe, infinito si no existe

### Opción 3: Automatizado con Claude API
- Costo: ~$20-40 USD en tokens API
- Tiempo: 8-12 horas totales
- **Costo real:** ~$140-220 USD total

**Recomendación:** Opción 3 es 3-4x más barata que hacerlo manual.

---

## 📅 Cronograma Propuesto

### Día 1 (4 horas)
- ✅ Planificación (completado)
- ⏳ Desarrollo script extracción
- ⏳ Prueba con 1 PDF (2026 Abril)
- ⏳ Validación de 2 tests

### Día 2 (4 horas)
- ⏳ Refinamiento del script
- ⏳ Procesamiento de todos los PDFs 2022-2026 (14 convocatorias)
- ⏳ Validación de resultados

### Día 3 (4 horas)
- ⏳ Procesamiento PDFs 2016-2021 (21 convocatorias)
- ⏳ Importación a Supabase
- ⏳ Verificación en BD

**Total:** 12 horas distribuidas en 3 días

---

## 🚀 Decisión Requerida

**¿Qué opción prefieres?**

1. **Manual** - Tú extraes las preguntas una por una
2. **Automatizado** - Yo creo el script con Claude API
3. **Híbrido** - Yo creo el script, tú revisas y validas

**Recomendación:** Opción 3 (Híbrido)
- Yo creo el script automatizado
- Procesa los 59 tests automáticamente
- Tú revisas una muestra (5-10 preguntas) de cada test
- Si hay errores, los corregimos manualmente

---

## ⚠️ Consideraciones Importantes

### 1. API Key de Claude
Necesitarás una API key de Anthropic:
- Regístrate en: https://console.anthropic.com
- Costo estimado: $20-40 USD para este proyecto
- Alternativa: Usar plan gratuito si existe

### 2. Calidad de PDFs
Si los PDFs son escaneados (no texto), la precisión puede bajar.
Solución: Validar contra hojas de respuestas.

### 3. Estructura de PDFs
Si cada PDF tiene una estructura diferente, el script necesita ajustes.
Solución: Empezar con 2026 (más reciente) y adaptar para años anteriores.

---

## 📝 Próximos Pasos Inmediatos

1. **Decidir enfoque** (Manual, Automatizado, o Híbrido)
2. **Verificar acceso** a Claude API (si automatizado)
3. **Crear script piloto** con 1 test de prueba
4. **Validar resultados** antes de procesamiento masivo
5. **Ejecutar importación** completa

---

**¿Quieres que proceda con la Opción 3 (Script Automatizado)?**

Si dices que sí, necesitaré:
- ✅ Tu API key de Claude (o puedo usar herramientas locales)
- ✅ Confirmación para procesar los PDFs
- ✅ Permiso para crear ~59 exámenes nuevos en Supabase

---

**Generado:** 2026-06-11  
**Tiempo estimado implementación:** 8-12 horas  
**Costo estimado:** $20-40 USD (API) o $0 (manual)  
**Impacto:** +2,655 preguntas, +45% contenido PER
