/**
 * Script para diagnosticar colores de región en dark mode
 * Ejecutar en consola del navegador cuando estés en dark mode
 */

(function debugRegionColors() {
  console.log('🔍 === DIAGNÓSTICO COLORES DE REGIÓN ===');

  // 1. Verificar que estamos en dark mode
  const isDark = document.documentElement.classList.contains('dark');
  console.log('1️⃣ Dark mode activo:', isDark ? '✅ SÍ' : '❌ NO');

  if (!isDark) {
    console.warn('⚠️ Activa dark mode primero (click en 🌙)');
    return;
  }

  // 2. Buscar todas las cards de examen
  const examButtons = document.querySelectorAll('.exam-button');
  console.log('2️⃣ Cards de examen encontradas:', examButtons.length);

  if (examButtons.length === 0) {
    console.warn('⚠️ No se encontraron cards de examen. ¿Estás en la home?');
    return;
  }

  // 3. Analizar cada card
  const results = [];
  examButtons.forEach((btn, i) => {
    const classes = Array.from(btn.classList);
    const regionClass = classes.find(c => c.startsWith('region-border-'));
    const computedStyle = window.getComputedStyle(btn);
    const borderTopColor = computedStyle.borderTopColor;
    const borderTopWidth = computedStyle.borderTopWidth;

    const result = {
      index: i,
      regionClass: regionClass || 'ninguna',
      borderTopColor,
      borderTopWidth,
      allClasses: classes.join(', ')
    };

    results.push(result);
  });

  // 4. Mostrar resultados
  console.log('3️⃣ Análisis de borders:');
  console.table(results);

  // 5. Verificar CSS cargado
  const styles = Array.from(document.styleSheets);
  const hasRegionStyles = styles.some(sheet => {
    try {
      const rules = Array.from(sheet.cssRules || []);
      return rules.some(rule =>
        rule.selectorText && rule.selectorText.includes('region-border-')
      );
    } catch (e) {
      return false;
    }
  });

  console.log('4️⃣ CSS de regiones cargado:', hasRegionStyles ? '✅ SÍ' : '❌ NO');

  // 6. Forzar colores manualmente (test)
  console.log('5️⃣ Aplicando colores manualmente (test)...');

  const regionColors = {
    'region-border-andalucia': '#22c55e',
    'region-border-asturias': '#6366f1',
    'region-border-cantabria': '#ec4899',
    'region-border-cataluna': '#eab308',
    'region-border-comunidad-valenciana': '#f97316',
    'region-border-galicia': '#3b82f6',
    'region-border-islas-baleares': '#06b6d4',
    'region-border-islas-canarias': '#f59e0b',
    'region-border-madrid': '#ef4444',
    'region-border-murcia': '#a855f7',
    'region-border-pais-vasco': '#10b981',
    'region-border-default': '#64748b'
  };

  let applied = 0;
  examButtons.forEach(btn => {
    const classes = Array.from(btn.classList);
    const regionClass = classes.find(c => c.startsWith('region-border-'));

    if (regionClass && regionColors[regionClass]) {
      btn.style.borderTopColor = regionColors[regionClass];
      btn.style.borderTopWidth = '5px';
      btn.style.borderTopStyle = 'solid';
      applied++;
    }
  });

  console.log(`✅ Colores aplicados manualmente a ${applied} cards`);
  console.log('');
  console.log('💡 Si ahora SÍ se ven los colores:');
  console.log('   → El problema es que el CSS no se está cargando');
  console.log('   → Haz hard refresh: Ctrl+Shift+R');
  console.log('');
  console.log('💡 Si todavía NO se ven:');
  console.log('   → Revisa la consola de errores');
  console.log('   → Ejecuta: location.reload(true)');
})();
