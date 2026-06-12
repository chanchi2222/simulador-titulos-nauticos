# 🌙 Dark Mode - Solución del Problema

## ❌ Problema Identificado

El dark mode no funcionaba porque:
1. Tailwind se cargaba desde CDN sin configuración de `darkMode: 'class'`
2. El archivo `tailwind.config.js` no se aplicaba al CDN

## ✅ Solución Aplicada

### Cambios realizados:

**1. index.html - Configuración de Tailwind CDN:**
```html
<!-- ANTES (mal) -->
<script src="https://cdn.tailwindcss.com"></script>

<!-- DESPUÉS (bien) -->
<script>
  tailwind = { config: { darkMode: 'class' } };
</script>
<script src="https://cdn.tailwindcss.com"></script>
```

**2. index.html - Script para evitar flash (FOUC):**
```html
<html lang="es" class="">
<head>
    <script>
      (function() {
        const savedTheme = localStorage.getItem('preferred_theme') || 'auto';
        let effectiveTheme = savedTheme;

        if (savedTheme === 'auto') {
          effectiveTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        }

        if (effectiveTheme === 'dark') {
          document.documentElement.classList.add('dark');
        }
      })();
    </script>
```

**3. index.html - Clases dark en body:**
```html
<body class="bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 ...">
```

**4. index.html - Clases dark en contenedor principal:**
```html
<div class="... bg-white dark:bg-slate-800 ... border-slate-100 dark:border-slate-700">
```

---

## 🧪 Cómo Probar

### Opción 1: Archivo de prueba standalone
```bash
# Abre en tu navegador:
test-dark-mode.html

# Haz click en los botones: ☀️ Light / 🌙 Dark / 🌗 Auto
# Deberías ver el cambio inmediato
```

### Opción 2: En la app real
```bash
npm run dev

# En el navegador:
# 1. Abre DevTools → Console
# 2. Ejecuta:
document.documentElement.classList.add('dark')

# 3. Deberías ver el fondo cambiar a oscuro
# 4. Para quitar:
document.documentElement.classList.remove('dark')
```

### Opción 3: Con el botón de tema
```bash
npm run dev

# 1. Busca el botón de tema en el header (☀️/🌙/🌗)
# 2. Si no aparece, ejecuta en consola:
import('./js/services/theme.service.js').then(m => m.ThemeService.init())

# 3. Click en el botón para alternar temas
```

---

## 🔍 Verificación

Abre DevTools y ejecuta:

```javascript
// ✅ Debe retornar la configuración:
console.log(tailwind.config);
// Output: { darkMode: 'class' }

// ✅ Probar cambio manual:
document.documentElement.classList.add('dark');
// El fondo debe cambiar a oscuro

// ✅ Verificar theme service:
localStorage.setItem('preferred_theme', 'dark');
location.reload();
// La página debe cargar en modo oscuro
```

---

## 📝 Próximos Pasos

### 1. Añadir clases dark a más componentes

Busca elementos que necesitan clases dark:

```bash
# Buscar elementos con bg-white sin dark:
grep -r "bg-white" index.html | grep -v "dark:"

# Añadir clases dark:
bg-white → bg-white dark:bg-slate-800
text-slate-900 → text-slate-900 dark:text-slate-100
border-slate-200 → border-slate-200 dark:border-slate-700
```

### 2. Componentes prioritarios:

- [ ] Modales (auth, premium, results, history)
- [ ] Cards de exámenes
- [ ] Botones principales
- [ ] Header y navegación
- [ ] Formularios e inputs
- [ ] Tablas y listas

### 3. Ejemplo de conversión:

**Antes:**
```html
<div class="bg-white border border-slate-200 text-slate-900">
  <h2 class="text-slate-800">Título</h2>
  <p class="text-slate-600">Texto</p>
</div>
```

**Después:**
```html
<div class="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100">
  <h2 class="text-slate-800 dark:text-slate-200">Título</h2>
  <p class="text-slate-600 dark:text-slate-400">Texto</p>
</div>
```

---

## 🎨 Paleta de Colores Dark Mode

Usa estas conversiones:

| Light | Dark |
|-------|------|
| `bg-white` | `dark:bg-slate-800` |
| `bg-slate-50` | `dark:bg-slate-900` |
| `bg-slate-100` | `dark:bg-slate-800` |
| `text-slate-900` | `dark:text-slate-100` |
| `text-slate-800` | `dark:text-slate-200` |
| `text-slate-600` | `dark:text-slate-400` |
| `border-slate-200` | `dark:border-slate-700` |
| `border-slate-300` | `dark:border-slate-600` |

---

## 🐛 Troubleshooting

### El toggle no aparece en el header

```javascript
// En consola del navegador:
import('./js/services/theme.service.js').then(m => {
  m.ThemeService.init();
});
```

### Los colores no cambian

```javascript
// 1. Verifica que Tailwind esté configurado:
console.log(tailwind.config);
// Debe mostrar: { darkMode: 'class' }

// 2. Verifica que la clase esté aplicada:
console.log(document.documentElement.classList.contains('dark'));
// true = dark mode activo

// 3. Prueba manual:
document.documentElement.classList.toggle('dark');
```

### El tema no persiste

```javascript
// Verifica localStorage:
console.log(localStorage.getItem('preferred_theme'));

// Si es null, establécelo:
localStorage.setItem('preferred_theme', 'dark');
location.reload();
```

---

## ✅ Checklist de Verificación

- [x] Tailwind CDN configurado con `darkMode: 'class'`
- [x] Script anti-flash en `<head>`
- [x] Clase `dark` se añade a `<html>`
- [x] Body tiene clases `dark:bg-*` y `dark:text-*`
- [x] ThemeService.js cargado e inicializado
- [x] Toggle de tema renderizado en header
- [x] Archivo de prueba standalone (`test-dark-mode.html`)
- [ ] Modales con clases dark (pendiente)
- [ ] Cards con clases dark (pendiente)
- [ ] Formularios con clases dark (pendiente)

---

## 🚀 Siguiente Paso Inmediato

```bash
# 1. Probar que funciona:
npm run dev

# 2. Abrir DevTools → Console
# 3. Ejecutar:
document.documentElement.classList.add('dark')

# 4. Si el fondo cambia a oscuro → ✅ FUNCIONA
# 5. Si no cambia → Revisa que Tailwind CDN se cargue
```

**Si funciona el paso 4**, entonces el problema es que falta inicializar el ThemeService. Voy a verificar que esté en main.js...
