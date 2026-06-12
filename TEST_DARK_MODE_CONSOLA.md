# 🔧 Test Dark Mode - Ejecutar en Consola

Sigue estos pasos para diagnosticar por qué no funciona:

## 📋 Paso 1: Abrir la App

```bash
npm run dev
```

Abre en el navegador: `http://localhost:5173` (o el puerto que muestre)

---

## 🔍 Paso 2: Abrir DevTools

- **Windows/Linux**: `F12` o `Ctrl + Shift + I`
- **Mac**: `Cmd + Option + I`

Ve a la pestaña **Console**

---

## 🧪 Paso 3: Ejecutar Tests en Consola

Copia y pega cada bloque UNO POR UNO:

### Test 1: Verificar Tailwind
```javascript
console.log('=== TEST 1: TAILWIND CONFIG ===');
console.log('typeof tailwind:', typeof tailwind);
console.log('tailwind.config:', window.tailwind?.config);
// ✅ Debe mostrar: { darkMode: 'class' }
```

### Test 2: Verificar HTML
```javascript
console.log('=== TEST 2: HTML ELEMENT ===');
console.log('html.className:', document.documentElement.className);
console.log('Tiene clase dark?:', document.documentElement.classList.contains('dark'));
// ❌ Debe mostrar: false (porque aún no la hemos añadido)
```

### Test 3: Añadir clase dark MANUALMENTE
```javascript
console.log('=== TEST 3: AÑADIR CLASE DARK ===');
document.documentElement.classList.add('dark');
console.log('Ahora tiene clase dark?:', document.documentElement.classList.contains('dark'));
console.log('html.className:', document.documentElement.className);
// ✅ Debe mostrar: true y "dark"
```

### Test 4: Verificar si cambia el color
```javascript
console.log('=== TEST 4: COLOR DE FONDO ===');
const bgColor = window.getComputedStyle(document.body).backgroundColor;
console.log('Body background-color:', bgColor);
// Si funciona: rgb(15, 23, 42) (slate-900)
// Si NO funciona: rgb(248, 250, 252) (slate-50)
```

### Test 5: Quitar clase dark
```javascript
console.log('=== TEST 5: QUITAR CLASE DARK ===');
document.documentElement.classList.remove('dark');
console.log('Ahora tiene clase dark?:', document.documentElement.classList.contains('dark'));
const bgColor = window.getComputedStyle(document.body).backgroundColor;
console.log('Body background-color:', bgColor);
// Debe volver a: rgb(248, 250, 252)
```

### Test 6: Verificar ThemeService
```javascript
console.log('=== TEST 6: THEME SERVICE ===');
import('./js/services/theme.service.js').then(module => {
    console.log('ThemeService cargado:', module.ThemeService);
    console.log('currentTheme:', module.ThemeService.currentTheme);

    // Forzar dark mode
    module.ThemeService.setTheme('dark');
    console.log('Tema establecido a dark');
});
```

### Test 7: Verificar localStorage
```javascript
console.log('=== TEST 7: LOCALSTORAGE ===');
console.log('preferred_theme:', localStorage.getItem('preferred_theme'));
// Forzar dark:
localStorage.setItem('preferred_theme', 'dark');
console.log('Establecido a dark, recarga la página (F5)');
```

---

## 📊 Interpretación de Resultados

### ✅ SI EL TEST 3 FUNCIONA (el fondo cambia a oscuro):
→ El dark mode **SÍ funciona**, pero ThemeService no se está inicializando
→ **Solución**: Ejecuta Test 6 para forzar la inicialización

### ❌ SI EL TEST 3 NO FUNCIONA (el fondo NO cambia):
→ Tailwind no tiene la configuración correcta
→ **Solución**: Verifica que el Test 1 muestre `{ darkMode: 'class' }`

### 🤔 SI EL TEST 1 muestra `undefined`:
→ El script de configuración no se ejecutó antes de cargar Tailwind
→ **Solución**: Verificar orden de scripts en `index.html`

---

## 🚀 Solución Rápida

Si los tests funcionan pero el botón de tema no aparece:

```javascript
// En consola:
import('./js/services/theme.service.js').then(m => {
    m.ThemeService.init();
    console.log('✅ ThemeService inicializado manualmente');
});
```

---

## 📝 Reporte de Bug

Si nada funciona, ejecuta esto y mándame la salida:

```javascript
console.log({
    tailwind: typeof tailwind,
    tailwindConfig: window.tailwind?.config,
    htmlClass: document.documentElement.className,
    hasDark: document.documentElement.classList.contains('dark'),
    bodyBg: window.getComputedStyle(document.body).backgroundColor,
    localStorage: localStorage.getItem('preferred_theme'),
    scripts: Array.from(document.scripts).map(s => s.src).filter(Boolean)
});
```

---

## 🎯 Archivos de Prueba Standalone

Si quieres probar FUERA de la app:

1. **test-simple.html** - Test básico
2. **debug-dark-mode.html** - Test con logs detallados
3. **test-dark-mode.html** - Test completo con UI

Abre cualquiera en el navegador directamente (no necesita npm run dev)
