# Informe de Tests Faltantes - Exámenes Madrid

**Fecha:** 2026-06-11  
**Estado:** ⚠️ INCOMPLETO - Faltan 75 tests por importar

---

## 📊 Resumen Ejecutivo

Después de comparar los **PDFs físicos** con el **JSON importado**, se detectó que:

- **📂 PDFs:** 274 archivos de tests
- **📄 JSON:** 199 tests importados
- **⚠️ FALTAN:** **75 tests** (27.4% de los PDFs no fueron importados)

---

## 🎯 Detalle por Licencia

| Licencia | Tests Faltantes | Porcentaje |
|----------|-----------------|------------|
| **PER** | **59** | **78.7%** |
| PNB | 6 | 8.0% |
| PY | 5 | 6.7% |
| PATRON_MOTO_NAUTICA | 3 | 4.0% |
| CY | 2 | 2.6% |

---

## 🔍 Análisis: Exámenes PER (Principal Problema)

### Patrón 2016-2021 (Años Antiguos)

En años **2016-2021**, típicamente hay **4 tests** por convocatoria:
- **Test 01** ✅ (importado como Modelo A)
- Test 02 ✅ (importado como Modelo B)
- **Test 03** ✅ (importado como Modelo C, luego eliminado por duplicado)
- **Test 04** ❌ **FALTA** (nunca importado)
- Test 05 ❌ **FALTA** (en algunas convocatorias)
- Test 06 ❌ **FALTA** (en algunas convocatorias)

### Patrón 2022-2026 (Años Recientes)

En años **2022-2026**, típicamente hay **4 tests** por convocatoria:
- **Test 01** ✅ (importado como Modelo A)
- **Test 02** ✅ (importado como Modelo B)
- **Test 03** ❌ **FALTA** (nunca importado)
- **Test 04** ❌ **FALTA** (nunca importado)

---

## 📋 Listado Completo de Tests Faltantes (PER)

### 2016

| Convocatoria | En PDFs | En JSON | Faltan |
|--------------|---------|---------|--------|
| Abril 2016 | 01, 02, 03, 04 | 01, 02, 03 | **Test 04** |
| Junio 2016 | 01, 02, 03, 04 | 01, 02, 03 | **Test 04** |
| Noviembre 2016 | 01, 03, 04, 05 | 01, 03 | **Test 04, 05** |

### 2017

| Convocatoria | En PDFs | En JSON | Faltan |
|--------------|---------|---------|--------|
| Marzo 2017 | 01, 03, 04, 05 | 01, 03 | **Test 04, 05** |
| Junio 2017 | 01, 03, 04, 05 | 01, 03 | **Test 04, 05** |
| Octubre 2017 | 01, 03, 04, 05 | 01, 03 | **Test 04, 05** |
| Diciembre 2017 | 01, 03, 04, 05 | 01, 03 | **Test 04, 05** |

### 2018

| Convocatoria | En PDFs | En JSON | Faltan |
|--------------|---------|---------|--------|
| Abril 2018 | 01, 02, 03, 04 | 01, 02, 03 | **Test 04** |
| Junio 2018 | 02, 03, 04 | 02, 03 | **Test 04** |
| Octubre 2018 | 01, 02, 03, 04 | 01, 02, 03 | **Test 04** |
| Diciembre 2018 | 01, 03, 04, 05 | 01, 03 | **Test 04, 05** |

### 2019

| Convocatoria | En PDFs | En JSON | Faltan |
|--------------|---------|---------|--------|
| Abril 2019 | 01, 02, 04, 05 | 01, 02 | **Test 04, 05** |
| Junio 2019 | 01, 02, 03, 04 | 01, 02, 03 | **Test 04** |
| Octubre 2019 | 01, 04 | 01 | **Test 04** |
| Diciembre 2019 | 01, 03, 05, 06 | 01, 03 | **Test 05, 06** |

### 2020

| Convocatoria | En PDFs | En JSON | Faltan |
|--------------|---------|---------|--------|
| Diciembre 2020 | 01, 04, 05 | 01 | **Test 04, 05** |

### 2021

| Convocatoria | En PDFs | En JSON | Faltan |
|--------------|---------|---------|--------|
| Febrero 2021 | 01, 04, 05 | 01 | **Test 04, 05** |
| Abril 2021 | 02, 03, 04, 05 | 02, 03 | **Test 04, 05** |
| Julio 2021 | 01, 02, 03, 04 | 01, 02, 03 | **Test 04** |
| Diciembre 2021 | 01, 02, 05, 06 | 01, 02 | **Test 05, 06** |

### 2022-2026 (TODOS LOS AÑOS)

**Patrón repetido:**
- Convocatorias con 4 tests en PDFs
- Solo 2 importados al JSON (Test 01 y 02)
- **FALTAN Test 03 y Test 04** en TODAS las convocatorias

| Año | Convocatorias | Tests Faltantes |
|-----|---------------|-----------------|
| 2022 | Abril, Junio, Diciembre, Octubre | Test 03, 04 (×4) |
| 2023 | Abril, Junio, Noviembre | Test 03, 04 (×3) |
| 2024 | Abril, Junio, Noviembre | Test 03, 04 (×3) |
| 2025 | Abril, Junio, Noviembre | Test 03, 04 (×3) |
| 2026 | Abril | Test 03, 04 (×1) |

**Total 2022-2026:** 28 tests faltantes (14 convocatorias × 2 tests)

---

## 🤔 ¿Por qué faltan Test 03 y Test 04?

### Hipótesis 1: No fueron extraídos del PDF
El proceso de extracción solo procesó los primeros 2-3 tests de cada PDF.

### Hipótesis 2: Problemas en el scraping
El script de extracción tuvo límites o errores al procesar tests 04, 05, 06.

### Hipótesis 3: Se decidió no importarlos
Decisión deliberada de importar solo los primeros tests.

---

## ⚠️ Pregunta Crítica: ¿Son Duplicados o Únicos?

**IMPORTANTE:** Antes de importar los 59 tests faltantes, debemos verificar:

### Escenario A: Son duplicados reordenados
- Test 03 = Test 01 reordenado
- Test 04 = Test 02 reordenado
- **Acción:** NO importar (redundantes)

### Escenario B: Son exámenes únicos
- Test 03 y Test 04 tienen preguntas diferentes
- **Acción:** SÍ importar (información faltante)

---

## 🔬 Verificación Recomendada

Para **PER Madrid Abril 2026** (como caso de prueba):

### Paso 1: Extraer Test 03
```bash
# Ubicación
admin-scripts/examenes madrid/MADRID/2026/.../
  patron_embarcaciones_recreo_madrid_abril_2026_test_03.jpg
```

### Paso 2: Comparar con Test 01
- Extraer preguntas de Test 03
- Normalizar texto
- Comparar con Test 01 (Modelo A en BD)
- Si coincidencia > 95% → duplicado
- Si coincidencia < 95% → único

### Paso 3: Repetir con Test 04 vs Test 02

---

## 📊 Impacto Potencial

Si los **59 tests de PER** son únicos:

| Métrica | Valor |
|---------|-------|
| Exámenes adicionales | 59 |
| Preguntas adicionales | ~2,655 (59 × 45) |
| Aumento en BD | ~45% |

Si son duplicados:
- No se necesita importar nada
- BD está completa

---

## 🚀 Próximos Pasos

### 1. Verificación Urgente (1-2 tests)
Verificar manualmente **1 o 2 convocatorias** para confirmar patrón:
- ✅ PER Madrid Abril 2026 (Test 03 y 04)
- ✅ PER Madrid Abril 2022 (Test 03 y 04)

### 2. Decisión
- **Si son duplicados:** Marcar como verificado, no importar
- **Si son únicos:** Proceder con importación masiva

### 3. Importación Masiva (si necesario)
- Crear script de extracción de PDFs
- Procesar 59 tests faltantes
- Importar a Supabase
- Actualizar JSON

---

## 📁 Archivos Relacionados

| Archivo | Descripción |
|---------|-------------|
| `compare-pdfs-vs-json.js` | Script que generó este informe |
| `CORRECCION_FINAL.md` | Contexto de la auditoría previa |
| `admin-scripts/examenes madrid/MADRID/` | PDFs físicos originales |

---

## ✅ Recomendación Final

**NO IMPORTAR NADA TODAVÍA.**

Primero verificar manualmente 2-3 tests para confirmar si:
1. Test 03 = Test 01 reordenado → No importar
2. Test 04 = Test 02 reordenado → No importar
3. Test 03/04 son únicos → SÍ importar los 59 tests

**La verificación manual de 2 tests te ahorrará procesar 59 tests innecesarios.**

---

**Generado:** 2026-06-11  
**Script:** `compare-pdfs-vs-json.js`  
**PDFs analizados:** 274  
**Tests en JSON:** 199  
**Tests faltantes:** 75
