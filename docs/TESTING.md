# Testing Multi-Licencia - Checklist

## 🌐 Servidor de Desarrollo

**URL**: http://127.0.0.1:5173/

**Estado**: ✅ Corriendo sin errores
**Sintaxis JS**: ✅ 64 acciones data-action validadas

---

## 📋 Checklist de Pruebas Manuales

### **1. Selector de Licencia (UI)**

**Ubicación**: Home screen, encima de los filtros de región/año

- [ ] ✅ El selector de licencias es visible
- [ ] ✅ Muestra 4 botones: ⛵ PNB, 🚤 PER, ⛴️ PY, 🛳️ CY
- [ ] ✅ PER está activo por defecto (fondo azul)
- [ ] ✅ PNB, PY, CY son seleccionables si hay datos cargados para esas licencias
- [ ] ✅ Al hacer hover en cualquier licencia habilitada funciona

**Prueba de Interacción:**
- [ ] Click en PNB → cambia el selector activo a PNB y filtra exámenes/preguntas PNB
- [ ] Click en PY → cambia el selector activo a PY y filtra exámenes/preguntas PY
- [ ] Click en CY → cambia el selector activo a CY y filtra exámenes/preguntas CY
- [ ] Click en PER (ya activo) → No hace nada

**Prueba de Persistencia:**
- [ ] Refrescar página (F5)
- [ ] El selector sigue mostrando PER activo
- [ ] Verificar en localStorage: `preferred_license` = 'PER'

---

### **2. Filtrado de Exámenes**

**Consola del navegador (F12 → Console):**

Buscar logs como:
```
🧩 Filtros combinados: { license: 'PER', year: 'all', region: 'all' } XX
```

- [ ] ✅ Los exámenes se filtran por `license: 'PER'`
- [ ] ✅ Solo aparecen exámenes PER en el grid
- [ ] ✅ El contador muestra la cantidad correcta

**Verificar en Network (F12 → Network):**
- [ ] Al cargar la página, se hace query a Supabase `exams?select=*`
- [ ] La respuesta incluye campo `license_type` en cada examen

---

### **3. Temas Dinámicos**

**Select de "Práctica por Tema":**
- [ ] ✅ Muestra los 11 temas de PER:
  1. Nomenclatura náutica
  2. Elementos de amarre y fondeo
  3. Seguridad
  4. Legislación
  5. Balizamiento
  6. Reglamento (RIPA)
  7. Maniobra
  8. Emergencias en el mar
  9. Meteorología
  10. Teoría de la navegación
  11. Carta de navegación

---

### **4. Iniciar Examen PER**

**Click en cualquier tarjeta de examen:**

- [ ] ✅ El examen inicia correctamente
- [ ] ✅ Aparecen las preguntas
- [ ] ✅ Timer funciona

**Consola del navegador:**
```
[MUTATION] setExamLicenseType: PER
```

**Verificar state (en consola):**
```javascript
state.exam.licenseType // Debe ser 'PER'
state.exam.data.licenseType // Debe ser 'PER'
```

---

### **5. Corrección del Examen**

**Responder algunas preguntas y hacer click en "Corregir":**

- [ ] ✅ Aparece el modal de resultados
- [ ] ✅ Muestra aciertos/fallos
- [ ] ✅ Muestra si es APTO o NO APTO
- [ ] ✅ Radar chart de temas se renderiza

**Consola del navegador:**
```
🧹 Correcting exam...
calculateResults() usando config de licencia: PER
```

**Verificar en Supabase Dashboard:**

1. Ir a: https://supabase.com → tu proyecto → Table Editor
2. Tabla `exam_results`:
   - [ ] ✅ Nuevo registro insertado
   - [ ] ✅ Columna `license_type` = 'PER'
   
3. Tabla `user_failures` (si hubo fallos):
   - [ ] ✅ Nuevos registros insertados
   - [ ] ✅ Columna `license_type` = 'PER'

---

### **6. Modo Supervivencia**

**Click en "Iniciar Desafío" de Survival Mode:**

- [ ] ✅ Inicia correctamente
- [ ] ✅ Aparecen preguntas aleatorias
- [ ] ✅ Contador de vidas funciona

**Consola del navegador:**
```
[MUTATION] setSurvivalLicenseType: PER
```

**Verificar state:**
```javascript
state.survival.licenseType // Debe ser 'PER'
```

---

### **7. Historial y Diagnóstico**

**Click en botón "Ver Historial":**

- [ ] ✅ Aparecen los exámenes completados
- [ ] ✅ Gráficos se renderizan correctamente
- [ ] ✅ Debilidades detectadas muestran temas PER

**Consola del navegador:**
```
🧩 Filtros combinados: { license: 'PER', ... }
```

---

### **8. Event Listener de Cambio de Licencia**

**Simular en Consola del navegador:**

```javascript
// Simular cambio de licencia
document.dispatchEvent(new CustomEvent('license-changed', { 
  detail: { licenseType: 'PER' } 
}));
```

**Resultado esperado:**
```
License changed, updating UI...
🚀 initHomeScreen
```

- [ ] ✅ Home screen se refresca
- [ ] ✅ Grid de exámenes se actualiza
- [ ] ✅ Selectores de temas se actualizan

---

## 🔍 Verificaciones Avanzadas

### **State Management**

Ejecutar en consola del navegador:

```javascript
// Verificar state global
state.app.activeLicense // 'PER'
state.exam.licenseType // 'PER' (si hay examen activo)
state.survival.licenseType // 'PER' (si survival activo)

// Verificar configuración
import('./js/config.js').then(m => {
  console.log(m.LICENSE_CONFIGS.PER);
  console.log(m.getLicenseConfig('PER'));
});

// Verificar localStorage
localStorage.getItem('preferred_license') // 'PER'
```

### **Motor de Examen**

```javascript
// Simular cálculo de resultado
import('./js/core/exam.engine.js').then(m => {
  const mockQuestions = Array(45).fill({ 
    correct_option: 'a' 
  });
  const mockAnswers = {};
  Array(45).fill(0).forEach((_, i) => {
    mockAnswers[i] = 'a'; // Todas correctas
  });
  
  const result = m.ExamEngine.calculateResults(mockQuestions, mockAnswers);
  console.log(result);
  // Debe mostrar: score: 45, total: 45, isPass: true, licenseType: 'PER'
});
```

---

## ⚠️ Errores Esperados (OK)

Los siguientes errores son **normales** porque no hemos ejecutado la migración de BD:

### **En Supabase (si intentas guardar resultados):**
```
Error: column "license_type" does not exist
```

**Solución**: Ejecutar migración SQL:
```sql
-- Copiar contenido de: supabase/migrations/001_add_license_type.sql
-- Ejecutar en Supabase Dashboard → SQL Editor
```

---

## ✅ Criterios de Éxito

Para considerar la prueba exitosa:

1. ✅ Servidor corre sin errores de sintaxis
2. ✅ Selector de licencias visible y funcional
3. ✅ Solo PER seleccionable, otros muestran toast
4. ✅ Exámenes PER se pueden iniciar
5. ✅ Corrección funciona y usa config de PER
6. ✅ Survival mode funciona
7. ✅ State se actualiza correctamente

**Si hay errores de `license_type` en BD** → Ejecutar migración y volver a probar.

---

## 🐛 Debugging Tips

### **Error: "License type not enabled"**
**Causa**: Intentaste iniciar examen con licencia deshabilitada
**Fix**: Solo usar exámenes PER o habilitar otras licencias en `config.js`

### **Error: "LICENSE_CONFIGS is not defined"**
**Causa**: Import fallido
**Fix**: Verificar que `js/config.js` exporta `LICENSE_CONFIGS` y `getLicenseConfig`

### **Selector no aparece**
**Causa**: Container `license-selector-container` no existe en HTML
**Fix**: Verificar que index.html tiene `<div id="license-selector-container"></div>`

### **State no se actualiza**
**Causa**: Mutations no se están llamando
**Fix**: Verificar en consola logs `[MUTATION] setActiveLicense:`

---

## 📸 Screenshots Esperados

1. **Home con selector**: Selector visible arriba de filtros
2. **PER activo**: Botón azul con icono 🚤
3. **Toast de bloqueado**: "Este título aún no está disponible"
4. **Examen PER funcionando**: Preguntas y timer visibles
5. **Resultados con licenseType**: Modal mostrando APTO/NO APTO

---

**Fecha de testing**: 2026-05-10  
**Versión**: 2.0.0 (Multi-licencia)  
**Tester**: _______________
