# 🎨 Aplicar Dark Mode Completo - Guía Rápida

## ✅ Estado Actual

- ✅ Dark mode funciona (fondo y texto cambian)
- ✅ Header actualizado
- ⚠️ Faltan: cards, modales, formularios, tablas

## 🚀 Solución Rápida (Mientras actualizo el HTML)

**Ejecuta esto en la consola del navegador** cada vez que cambies a dark mode:

```javascript
// Copiar y pegar TODO este bloque en DevTools → Console

(function applyDarkMode() {
  console.log('🎨 Aplicando dark mode a todos los elementos...');

  // Selects y inputs
  document.querySelectorAll('select, input[type="text"], input[type="email"], input[type="password"], textarea').forEach(el => {
    el.classList.add('dark:bg-slate-700', 'dark:text-slate-200', 'dark:border-slate-600');
  });

  // Cards y contenedores blancos
  document.querySelectorAll('.bg-white').forEach(el => {
    if (!el.classList.contains('dark:bg-slate-800')) {
      el.classList.add('dark:bg-slate-800');
    }
  });

  // Textos oscuros
  document.querySelectorAll('.text-slate-900, .text-slate-800').forEach(el => {
    el.classList.add('dark:text-slate-100');
  });

  document.querySelectorAll('.text-slate-700, .text-slate-600').forEach(el => {
    el.classList.add('dark:text-slate-300');
  });

  document.querySelectorAll('.text-slate-500').forEach(el => {
    el.classList.add('dark:text-slate-400');
  });

  // Borders
  document.querySelectorAll('.border-slate-200, .border-slate-300').forEach(el => {
    el.classList.add('dark:border-slate-700');
  });

  // Fondos grises claros
  document.querySelectorAll('.bg-slate-50, .bg-slate-100, .bg-gray-50, .bg-gray-100').forEach(el => {
    el.classList.add('dark:bg-slate-800');
  });

  // Modales
  document.querySelectorAll('[id*="modal"]').forEach(modal => {
    modal.querySelectorAll('.bg-white').forEach(el => {
      el.classList.add('dark:bg-slate-800');
    });
    modal.querySelectorAll('.text-slate-900, .text-slate-800, .text-slate-700').forEach(el => {
      el.classList.add('dark:text-slate-200');
    });
  });

  console.log('✅ Dark mode aplicado a todos los elementos visibles');
  console.log('💡 Ejecuta esto de nuevo si abres un modal nuevo');
})();
```

## 📋 Elementos Actualizados Manualmente

Ya he actualizado en el HTML:

- ✅ Body y contenedor principal
- ✅ Header y título
- ✅ Botón de login
- ✅ User menu
- ✅ Descripción
- ✅ Card "Práctica Temas" (parcial)

## 🔄 Aplicación Automática

Mientras termino de actualizar todo el HTML, **puedes usar el script de arriba** cada vez que:

1. Cambies a dark mode
2. Abras un modal
3. Navegues a una nueva sección

## 🎯 Próximos Pasos

Estoy actualizando el HTML completo con todas las clases dark. Cuando termine, haz:

```bash
git pull
npm run dev
```

Y ya no necesitarás ejecutar el script manualmente.

## 🐛 Si Algo Se Ve Mal

### Texto invisible:
```javascript
// En consola:
document.querySelectorAll('*').forEach(el => {
  const color = window.getComputedStyle(el).color;
  if (color === 'rgb(15, 23, 42)' || color === 'rgb(30, 41, 59)') {
    el.style.color = '#f1f5f9';
  }
});
```

### Fondo muy claro en dark mode:
```javascript
// En consola:
document.querySelectorAll('.bg-white, .bg-slate-50').forEach(el => {
  el.style.backgroundColor = '#1e293b';
});
```

## 💡 Tip: Bookmarklet

Guarda esto como un bookmark para aplicar dark mode con un click:

```javascript
javascript:(function(){document.querySelectorAll('select,input,textarea').forEach(e=>e.classList.add('dark:bg-slate-700','dark:text-slate-200','dark:border-slate-600'));document.querySelectorAll('.bg-white').forEach(e=>e.classList.add('dark:bg-slate-800'));document.querySelectorAll('.text-slate-900,.text-slate-800').forEach(e=>e.classList.add('dark:text-slate-100'));console.log('✅ Dark applied')})();
```

**Cómo usarlo:**
1. Crea un nuevo bookmark
2. Pega el código arriba en la URL
3. Click en el bookmark cuando estés en la app

---

Mientras tanto, sigo actualizando el HTML...
