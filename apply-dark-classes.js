/**
 * Script para añadir clases dark automáticamente
 * Ejecutar en consola del navegador mientras está en dark mode
 */

(function addDarkClasses() {
  console.log('🎨 Aplicando clases dark a elementos...');

  const rules = [
    // Backgrounds
    { selector: '.bg-white', add: 'dark:bg-slate-800' },
    { selector: '.bg-slate-50', add: 'dark:bg-slate-900' },
    { selector: '.bg-slate-100', add: 'dark:bg-slate-800' },
    { selector: '.bg-slate-200', add: 'dark:bg-slate-700' },
    { selector: '.bg-gray-50', add: 'dark:bg-slate-900' },
    { selector: '.bg-gray-100', add: 'dark:bg-slate-800' },

    // Text colors
    { selector: '.text-slate-900', add: 'dark:text-slate-100' },
    { selector: '.text-slate-800', add: 'dark:text-slate-200' },
    { selector: '.text-slate-700', add: 'dark:text-slate-300' },
    { selector: '.text-slate-600', add: 'dark:text-slate-400' },
    { selector: '.text-slate-500', add: 'dark:text-slate-400' },
    { selector: '.text-gray-900', add: 'dark:text-slate-100' },
    { selector: '.text-gray-800', add: 'dark:text-slate-200' },
    { selector: '.text-gray-600', add: 'dark:text-slate-400' },

    // Borders
    { selector: '.border-slate-200', add: 'dark:border-slate-700' },
    { selector: '.border-slate-300', add: 'dark:border-slate-600' },
    { selector: '.border-gray-200', add: 'dark:border-slate-700' },
    { selector: '.border-gray-300', add: 'dark:border-slate-600' },
  ];

  let count = 0;
  rules.forEach(rule => {
    const elements = document.querySelectorAll(rule.selector);
    elements.forEach(el => {
      if (!el.className.includes(rule.add.split(':')[1])) {
        el.classList.add(rule.add);
        count++;
      }
    });
  });

  console.log(`✅ ${count} clases dark añadidas`);
  console.log('🔄 Ejecuta esto cada vez que cambies de página o modal');
})();
