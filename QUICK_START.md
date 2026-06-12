# 🚀 Quick Start - Mejoras Implementadas

## Instalación y Prueba

```bash
# 1. Instalar dependencias nuevas
npm install

# 2. Ejecutar en desarrollo (PWA + Dark Mode activos)
npm run dev

# 3. Ejecutar tests
npm test

# 4. Ver UI de tests (interactivo)
npm run test:ui

# 5. Build para producción
npm run build
```

---

## ✅ Cómo Probar Cada Mejora

### 1️⃣ PWA (Progressive Web App)

**En desarrollo:**

```bash
npm run dev
# Abre http://localhost:5173 (o el puerto que muestre Vite)
```

**Verificar Service Worker:**
1. Abre DevTools → Application → Service Workers
2. Deberías ver el SW registrado y activo
3. Prueba offline: DevTools → Network → Offline checkbox
4. Refresca la página → ¡Sigue funcionando!

**Probar install prompt:**
1. Si la app no está instalada, aparecerá un botón "📱 Instalar App" en el header
2. Click → Acepta la instalación
3. La app aparecerá como icono en tu desktop/home screen

**Probar actualización:**
1. Haz un cambio en el código (ej: cambia un texto en index.html)
2. Build: `npm run build`
3. Refrescar el navegador
4. Debería aparecer banner azul: "🚀 Nueva versión disponible"

---

### 2️⃣ Dark Mode

**Toggle manual:**
1. Busca el botón de tema en el header (☀️/🌙/🌗)
2. Click para alternar: Light → Dark → Auto → Light...

**Verificar persistencia:**
1. Cambia a modo oscuro
2. Cierra el navegador
3. Vuelve a abrir → Debería mantener dark mode

**Probar modo Auto:**
1. Click en el toggle hasta llegar a 🌗 (Auto)
2. Abre DevTools → Cmd/Ctrl+Shift+P → "Render"
3. Selecciona "Emulate CSS prefers-color-scheme: dark"
4. La app debería cambiar automáticamente

**Verificar clases CSS:**
```javascript
// En la consola del navegador:
document.documentElement.classList.contains('dark') // true si dark mode activo
```

---

### 3️⃣ Tests con Vitest

**Ejecutar todos los tests:**
```bash
npm test
# Modo watch (recomendado en desarrollo)
```

**Ver resultados en navegador:**
```bash
npm run test:ui
# Abre http://localhost:51204/__vitest__/
```

**Run once (para CI/CD):**
```bash
npm run test:run
```

**Con coverage:**
```bash
npm run test:coverage
# Genera reporte HTML en coverage/index.html
```

**Tests actuales:**
- ✅ `exam.engine.test.js` - Motor de exámenes (11 tests)
- ✅ `theme.service.test.js` - Dark mode (6 tests)
- ✅ `access.service.test.js` - Límites free (10 tests)

---

## 📱 PWA Checklist

Para que la PWA funcione correctamente en producción:

- [x] HTTPS (requisito obligatorio para Service Workers)
- [x] manifest.webmanifest generado
- [x] Service Worker registrado
- [ ] Iconos 192x192 y 512x512 (actualmente placeholder)
- [ ] Splash screens (opcional)

**Generar iconos reales:**

```bash
# Usa un generador online como:
# https://realfavicongenerator.net/
# O https://maskable.app/ (para iconos maskable)

# Guarda los iconos en:
public/icons/icon-192.png
public/icons/icon-512.png
```

---

## 🎨 Dark Mode - Aplicar a Componentes

Para que todo el UI soporte dark mode, debes agregar clases `dark:*` a cada elemento:

**Ejemplo:**

```html
<!-- Antes -->
<div class="bg-white text-slate-900 border border-slate-200">
  Hola
</div>

<!-- Después (con dark mode) -->
<div class="bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-600">
  Hola
</div>
```

**Componentes prioritarios para actualizar:**
1. Modales (auth, premium, results)
2. Cards de exámenes
3. Botones principales
4. Header y footer
5. Formularios

---

## 🧪 Agregar Más Tests

**Template de test:**

```javascript
// tests/mi-modulo.test.js
import { describe, it, expect, beforeEach } from 'vitest';
import { miModulo } from '../js/mi-modulo.js';

describe('miModulo', () => {
  beforeEach(() => {
    // Setup antes de cada test
  });

  describe('funcion1', () => {
    it('debería hacer X cuando Y', () => {
      const result = miModulo.funcion1();
      expect(result).toBe('esperado');
    });

    it('debería lanzar error si...', () => {
      expect(() => miModulo.funcion1(null)).toThrow();
    });
  });
});
```

**Módulos prioritarios para testear:**
1. `survival.engine.js` - Lógica de supervivencia
2. `diagnostic.service.js` - Análisis de debilidades
3. `userHistory.service.js` - Historial
4. `questions.service.js` - Carga de preguntas

---

## 🚀 Deploy a Producción

**Vercel/Netlify:**

```bash
# 1. Build
npm run build

# 2. Verificar dist/
ls dist/
# Debe contener: index.html, assets/, sw.js, manifest.webmanifest

# 3. Deploy (ejemplo con Vercel)
npx vercel --prod
```

**Variables de entorno (production):**

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu_anon_key_aqui
```

---

## 🐛 Troubleshooting

### PWA no se registra:

```bash
# Verificar en DevTools → Console:
# Debe aparecer: "[PWA] Service Worker registered"

# Si no aparece:
# 1. Verifica que estés en HTTPS (localhost también funciona)
# 2. Limpia caché: DevTools → Application → Clear storage
# 3. Hard refresh: Cmd/Ctrl + Shift + R
```

### Dark mode no funciona:

```bash
# Verificar en consola:
document.documentElement.classList.contains('dark')

# Si es false pero debería ser true:
# 1. Abre DevTools → Application → Local Storage
# 2. Busca key "preferred_theme"
# 3. Cambia el valor a "dark" manualmente
# 4. Refresca
```

### Tests fallan:

```bash
# Limpiar caché de Vitest:
rm -rf node_modules/.vitest

# Reinstalar:
npm install

# Run en modo verbose:
npm test -- --reporter=verbose
```

---

## 📊 Lighthouse Score Esperado

Después de implementar estas mejoras:

- **Performance**: 90-100
- **Accessibility**: 85-95 (mejora con ARIA)
- **Best Practices**: 90-100
- **SEO**: 80-90 (mejora con meta tags)
- **PWA**: 100 ✅

---

## 🎯 Próximos Pasos Recomendados

1. **Completar dark mode UI** (1-2 días)
   - Agregar `dark:*` a todos los componentes
   - Testear en móvil

2. **Iconos PWA reales** (1 hora)
   - Diseño de icono 512x512
   - Generar variantes

3. **Tests E2E** (2-3 días)
   - Playwright setup
   - Flujos críticos: login, exam, results

4. **CI/CD** (1 día)
   - GitHub Actions
   - Auto-test en cada PR
   - Auto-deploy en merge a main

5. **Accessibility audit** (1-2 días)
   - ARIA labels
   - Keyboard navigation
   - Screen reader testing

---

¿Dudas? Revisa `MEJORAS_IMPLEMENTADAS.md` para documentación completa.
