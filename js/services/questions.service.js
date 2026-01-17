/**
 * js/services/questions.service.js
 * Servicio encargado exclusivamente de traer preguntas de la base de datos.
 * CORREGIDO: "Mix Nacional" Real (Lectura completa de IDs mediante paginación).
 */
import { getSupabase } from './supabaseClient.js';

export const QuestionService = {

  // Obtener preguntas específicas por sus IDs
  async getByIds(ids = []) {
      if (!ids.length) return [];

      // 🛡️ SANITIZACIÓN: Eliminar nulos o undefined para evitar error 400 de Supabase
      const validIds = ids.filter(id => id !== null && id !== undefined && id !== 'undefined');
      if (validIds.length === 0) return [];
      
      const supabase = getSupabase();
      
      // Intentamos traer también la región del examen padre
      const { data, error } = await supabase
          .from('questions')
          .select('*, exams(region)') 
          .in('id', validIds);

      if (error) {
          console.error("Error en getByIds:", error);
          return [];
      }
      return data || [];
  },
  
  // Obtener preguntas por ID de examen (DB)
  async getByExamId(dbId) {
    const supabase = getSupabase();
    
    const { data, error } = await supabase
      .from('questions')
      .select('*')
      .eq('exam_id', dbId);

    if (error) {
      console.error('Error fetching by ID:', error);
      return null;
    }
    return data;
  },

  // Práctica por Temas
  async getByTopic(topic, limit = 20, region = 'all') {
    const supabase = getSupabase();
    
    // 1. Consulta base
    let query = supabase
      .from('questions')
      .select('*, exams!inner(region)') 
      .ilike('module', `%${topic}%`);

    // 2. Filtro de región
    if (region !== 'all') {
         query = query.eq('exams.region', region);
    }

    // 3. Pedimos el doble para mezclar
    const { data, error } = await query.limit(limit * 2);

    if (error) {
      console.error('Error fetching by topic:', error);
      return await this.getSimpleByTopic(topic, limit);
    }
    
    if (data && data.length > 0) {
        return data.sort(() => 0.5 - Math.random()).slice(0, limit);
    }
    
    return [];
  },

  // Fallback simple
  async getSimpleByTopic(topic, limit) {
      const supabase = getSupabase();
      const { data } = await supabase
        .from('questions')
        .select('*')
        .ilike('module', `%${topic}%`)
        .limit(limit);
      
      return data || [];
  },

  // --- MODO ALEATORIO REAL (Paginación completa de IDs) ---
  async getRandom(limit = 30, region = 'all') {
    const supabase = getSupabase();
    try {
      let allIds = [];
      let page = 0;
      const pageSize = 1000; // Máximo que suele permitir Supabase por petición
      let keepFetching = true;

      // PASO 1: Bucle para traer TODOS los IDs (o hasta 5000)
      // Esto soluciona que solo salgan las primeras preguntas subidas (Murcia)
      while (keepFetching && allIds.length < 5000) {
          // 🛡️ OPTIMIZACIÓN: Si no filtramos por región, evitamos el JOIN estricto (!inner)
          // Esto permite encontrar preguntas que no tengan examen asignado (huérfanas)
          const selectStr = region === 'all' ? 'id' : 'id, exams!inner(region)';

          let query = supabase
            .from('questions')
            .select(selectStr)
            .not('module', 'ilike', '%Carta%') // Excluir preguntas de carta para simulacros
            .range(page * pageSize, (page + 1) * pageSize - 1);
          
          if (region !== 'all') {
              query = query.eq('exams.region', region);
          }

          const { data, error } = await query;

          if (error) {
              console.error("Error paginando IDs:", error);
              keepFetching = false;
          } else if (data && data.length > 0) {
              allIds = allIds.concat(data);
              // Si devolvió menos del tamaño de página, es que ya no hay más
              if (data.length < pageSize) keepFetching = false;
              page++;
          } else {
              // No hay datos, fin.
              keepFetching = false;
          }
      }

      if (allIds.length === 0) return [];

      // PASO 2: Ahora sí, mezclamos TODOS los IDs que existen
      const shuffled = allIds.sort(() => 0.5 - Math.random());
      
      // PASO 3: Cogemos los ganadores
      const selectedIds = shuffled.slice(0, limit).map(item => item.id);

      // PASO 4: Traemos los detalles
      return await this.getByIds(selectedIds);

    } catch (e) {
      console.error("Error en getRandom:", e);
      return [];
    }
  },

  // --- MODO SUPERVIVENCIA (NUEVO MOTOR ROBUSTO) ---
  // Usa offset aleatorio en lugar de descargar IDs. Mucho más rápido y seguro.
  async getSurvivalRandom(limit = 10) {
      const supabase = getSupabase();
      
      // 1. Obtener total aproximado de preguntas
      const { count, error } = await supabase
        .from('questions')
        .select('*', { count: 'exact', head: true })
        .not('module', 'ilike', '%Carta%'); // Excluir preguntas de carta
      
      if (error || !count) {
          // Fallback de emergencia: traer las primeras 10 si falla el conteo
          return this.getSimpleByTopic('', limit); 
      }

      // 2. Calcular un punto de inicio aleatorio
      const maxOffset = Math.max(0, count - limit);
      const randomOffset = Math.floor(Math.random() * maxOffset);

      // 3. Traer el bloque de preguntas
      const { data } = await supabase
        .from('questions')
        .select('*, exams(region)')
        .not('module', 'ilike', '%Carta%') // Excluir preguntas de carta
        .range(randomOffset, randomOffset + limit - 1);

      if (data && data.length > 0) {
          // Mezclar el bloque recibido para dar variedad
          return data.sort(() => 0.5 - Math.random());
      }

      return [];
  }
};