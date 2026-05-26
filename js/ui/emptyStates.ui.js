/**
 * js/ui/emptyStates.ui.js
 * Estados vacíos ilustrados y motivadores para mejorar UX cuando no hay contenido.
 */

/**
 * Estado vacío para cuando no hay exámenes disponibles
 */
export function renderNoExamsEmptyState(containerId = 'exam-selection-grid') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="col-span-full flex flex-col items-center justify-center py-16 px-6 text-center animate-fade-in">
      <div class="text-8xl mb-6 animate-bounce" style="animation-duration: 2s;">⚓</div>
      <h3 class="text-2xl font-bold text-slate-800 mb-3">
        No hay exámenes disponibles
      </h3>
      <p class="text-slate-600 mb-6 max-w-md leading-relaxed">
        Aún no hay exámenes cargados para esta selección.
        Prueba cambiando los filtros de año o región.
      </p>
      <div class="flex gap-3">
        <button data-action="resetFilters" class="bg-blue-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-blue-700 transition-all hover:scale-105 shadow-lg">
          Reiniciar Filtros
        </button>
      </div>
    </div>
  `;
}

/**
 * Estado vacío para historial sin exámenes realizados
 */
export function renderNoHistoryEmptyState(containerId = 'exam-history-list') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-12 px-6 text-center animate-fade-in">
      <div class="text-7xl mb-4">📭</div>
      <h3 class="text-xl font-bold text-slate-800 mb-2">
        Aún no has hecho ningún examen
      </h3>
      <p class="text-slate-600 mb-6 max-w-sm">
        ¡Empieza ahora! Tu historial se guardará automáticamente y podrás ver tu progreso.
      </p>
      <button data-action="closeHistory" class="bg-blue-600 text-white px-5 py-2.5 rounded-lg font-bold hover:bg-blue-700 transition-all hover:scale-105 shadow-md">
        Empezar Primer Examen
      </button>
    </div>
  `;
}

/**
 * Estado vacío para cuando no hay fallos registrados
 */
export function renderNoFailuresEmptyState(containerId = 'failures-content') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-12 px-6 text-center animate-fade-in">
      <div class="text-7xl mb-4">🎉</div>
      <h3 class="text-xl font-bold text-green-700 mb-2">
        ¡Felicidades! No tienes fallos registrados
      </h3>
      <p class="text-slate-600 max-w-sm">
        Eres un capitán excepcional. Sigue practicando para mantener tu récord perfecto.
      </p>
    </div>
  `;
}

/**
 * Estado inicial - Primera vez que el usuario entra
 */
export function renderFirstTimeEmptyState(containerId = 'exam-selection-grid') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="col-span-full flex flex-col items-center justify-center py-16 px-6 text-center animate-fade-in">
      <div class="text-8xl mb-6">🚤</div>
      <h2 class="text-3xl font-black text-slate-900 mb-3">
        ¡Bienvenido a bordo, Capitán!
      </h2>
      <p class="text-slate-600 mb-8 max-w-lg text-lg leading-relaxed">
        Estás a punto de comenzar tu preparación para el examen PER.
        Estos son exámenes oficiales reales de todas las comunidades autónomas.
      </p>

      <div class="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-3xl mb-8">
        <div class="bg-blue-50 p-6 rounded-xl border border-blue-200">
          <div class="text-4xl mb-3">📚</div>
          <h4 class="font-bold text-slate-800 mb-2">Exámenes Reales</h4>
          <p class="text-sm text-slate-600">Preguntas oficiales de convocatorias anteriores</p>
        </div>

        <div class="bg-green-50 p-6 rounded-xl border border-green-200">
          <div class="text-4xl mb-3">📊</div>
          <h4 class="font-bold text-slate-800 mb-2">Análisis Inteligente</h4>
          <p class="text-sm text-slate-600">Detectamos tus debilidades automáticamente</p>
        </div>

        <div class="bg-purple-50 p-6 rounded-xl border border-purple-200">
          <div class="text-4xl mb-3">🎯</div>
          <h4 class="font-bold text-slate-800 mb-2">Práctica Adaptativa</h4>
          <p class="text-sm text-slate-600">Recomendaciones personalizadas para mejorar</p>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row gap-4">
        <button data-action="startRandomTest" class="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-8 py-4 rounded-xl font-bold text-lg hover:from-blue-700 hover:to-blue-800 transition-all hover:scale-105 shadow-xl">
          🎲 Empezar Test Aleatorio
        </button>
        <button data-action="closeWelcome" class="bg-slate-200 text-slate-700 px-8 py-4 rounded-xl font-bold text-lg hover:bg-slate-300 transition-all">
          Ver Exámenes Oficiales
        </button>
      </div>
    </div>
  `;
}

/**
 * Estado de búsqueda sin resultados
 */
export function renderNoSearchResultsEmptyState(searchTerm, containerId = 'exam-selection-grid') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="col-span-full flex flex-col items-center justify-center py-16 px-6 text-center animate-fade-in">
      <div class="text-7xl mb-4">🔍</div>
      <h3 class="text-xl font-bold text-slate-800 mb-2">
        No encontramos resultados para "${searchTerm}"
      </h3>
      <p class="text-slate-600 mb-6 max-w-md">
        Prueba con otros filtros o términos de búsqueda.
      </p>
      <button data-action="clearSearch" class="text-blue-600 font-bold hover:underline">
        Limpiar búsqueda
      </button>
    </div>
  `;
}

/**
 * Estado de carga fallida / error
 */
export function renderErrorEmptyState(errorMessage = 'Error al cargar', containerId = 'exam-selection-grid') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="col-span-full flex flex-col items-center justify-center py-16 px-6 text-center animate-fade-in">
      <div class="text-7xl mb-4">⚠️</div>
      <h3 class="text-xl font-bold text-red-700 mb-2">
        Algo salió mal
      </h3>
      <p class="text-slate-600 mb-6 max-w-md">
        ${errorMessage}. Por favor, intenta de nuevo.
      </p>
      <button data-action="retryLoad" class="bg-red-600 text-white px-6 py-3 rounded-lg font-bold hover:bg-red-700 transition-all hover:scale-105 shadow-md">
        🔄 Reintentar
      </button>
    </div>
  `;
}

/**
 * Estado vacío para modo supervivencia sin ranking
 */
export function renderNoRankingEmptyState(containerId = 'ranking-content') {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-12 px-6 text-center animate-fade-in">
      <div class="text-7xl mb-4">🏆</div>
      <h3 class="text-xl font-bold text-slate-800 mb-2">
        Sé el primero en el ranking
      </h3>
      <p class="text-slate-600 mb-6 max-w-sm">
        Aún no hay puntuaciones registradas. ¡Juega modo supervivencia y marca la pauta!
      </p>
      <button data-action="startSurvival" class="bg-gradient-to-r from-red-600 to-orange-600 text-white px-6 py-3 rounded-lg font-bold hover:from-red-700 hover:to-orange-700 transition-all hover:scale-105 shadow-lg">
        💀 Iniciar Supervivencia
      </button>
    </div>
  `;
}

/**
 * Estado "Próximamente" para features bloqueadas
 */
export function renderComingSoonEmptyState(featureName = 'Esta función', containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = `
    <div class="flex flex-col items-center justify-center py-12 px-6 text-center animate-fade-in">
      <div class="text-7xl mb-4">🚧</div>
      <h3 class="text-xl font-bold text-slate-800 mb-2">
        Próximamente
      </h3>
      <p class="text-slate-600 mb-6 max-w-sm">
        ${featureName} estará disponible muy pronto. ¡Mantente al tanto!
      </p>
      <button data-action="notifyMe" class="text-blue-600 font-bold hover:underline">
        Notificarme cuando esté lista
      </button>
    </div>
  `;
}
