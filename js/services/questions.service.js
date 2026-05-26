/**
 * js/services/questions.service.js
 * Servicio encargado exclusivamente de traer preguntas de la base de datos.
 *
 * OPTIMIZACIÓN: getRandom() usa la función RPC `get_random_questions` de Supabase
 * para hacer la aleatorización en el servidor (ORDER BY RANDOM() LIMIT n),
 * evitando descargar hasta 5000 IDs al cliente. Si la RPC no existe, usa fallback.
 */
import { getSupabase } from './supabaseClient.js';
import { logger } from '../utils/logger.js';

export const QuestionService = {

  // Obtener preguntas específicas por sus IDs
  async getByIds(ids = [], licenseType = null) {
      if (!ids.length) return [];

      // 🛡️ SANITIZACIÓN: Eliminar nulos o undefined para evitar error 400 de Supabase
      const validIds = ids.filter(id => id !== null && id !== undefined && id !== 'undefined');
      if (validIds.length === 0) return [];
      
      const supabase = getSupabase();
      
      let query = supabase
          .from('questions')
          .select('*, exams(region)') 
          .in('id', validIds);

      if (licenseType) {
          query = query.eq('license_type', licenseType);
      }

      const { data, error } = await query;

      if (error) {
          logger.error("Error en getByIds:", error);
          return [];
      }
      return data || [];
  },
  
  // Obtener preguntas por ID de examen (DB)
  async getByExamId(dbId) {
    const supabase = getSupabase();

    const { data, error } = await supabase
      .from('questions')
      .select('*, exams(pdf_url, pdf_url_navigation)')
      .eq('exam_id', dbId);

    if (error) {
      logger.error('Error fetching by ID:', error);
      return null;
    }
    return data;
  },

  // Práctica por Temas
  async getByTopic(topic, limit = 20, region = 'all', licenseType = 'PER') {
    const supabase = getSupabase();
    
    // 1. Consulta base
    let query = supabase
      .from('questions')
      .select('*, exams!inner(region)') 
      .ilike('module', `%${topic}%`)
      .eq('license_type', licenseType);

    // 2. Filtro de región
    if (region !== 'all') {
         query = query.eq('exams.region', region);
    }

    // 3. Pedimos el doble para mezclar
    const { data, error } = await query.limit(limit * 2);

    if (error) {
      logger.error('Error fetching by topic:', error);
      return await this.getSimpleByTopic(topic, limit, licenseType);
    }
    
    if (data && data.length > 0) {
        return data.sort(() => 0.5 - Math.random()).slice(0, limit);
    }
    
    return [];
  },

  // Fallback simple
  async getSimpleByTopic(topic, limit, licenseType = 'PER') {
      const supabase = getSupabase();
      const { data } = await supabase
        .from('questions')
        .select('*')
        .ilike('module', `%${topic}%`)
        .eq('license_type', licenseType)
        .limit(limit);
      
      return data || [];
  },

  /**
   * MODO ALEATORIO — Optimizado con RPC server-side.
   *
   * Intenta usar la función RPC `get_random_questions(p_limit, p_region)` de Supabase,
   * que ejecuta ORDER BY RANDOM() LIMIT n directamente en PostgreSQL (mucho más rápido).
   *
   * Si la RPC no existe (error PGRST202), cae en el fallback paginado (limitado a 1 página).
   *
   * Para crear la RPC en Supabase, ejecuta el SQL de `supabase/improvements.sql`.
   */
  async getRandom(limit = 30, region = 'all', licenseType = 'PER') {
    const supabase = getSupabase();

    // ── INTENTO 1: RPC server-side (rápido) ──────────────────────────────
    try {
      const { data: rpcData, error: rpcError } = await supabase
        .rpc('get_random_questions', {
          p_limit: limit,
          p_region: region,
          p_license_type: licenseType
        });

      if (!rpcError && rpcData && rpcData.length > 0) {
        logger.log(`🎯 getRandom via RPC: ${rpcData.length} preguntas`);
        return rpcData;
      }

      // Si el error NO es "función no existe/firma antigua", lo propagamos
      if (rpcError && !['PGRST202', 'PGRST203'].includes(rpcError.code)) {
        logger.error('Error en RPC get_random_questions:', rpcError);
      }
    } catch (e) {
      logger.warn('RPC no disponible, usando fallback:', e.message);
    }

    // ── INTENTO 2: Fallback paginado (limitado a 1 página = 1000 IDs) ──────
    logger.log('🔄 getRandom fallback: paginando IDs');
    try {
      const pageSize = 1000;
      const selectStr = region === 'all' ? 'id' : 'id, exams!inner(region)';

      let query = supabase
        .from('questions')
        .select(selectStr)
        .not('module', 'ilike', '%Carta%')
        .eq('license_type', licenseType)
        .range(0, pageSize - 1);

      if (region !== 'all') {
        query = query.eq('exams.region', region);
      }

      const { data, error } = await query;

      if (error) {
        logger.error("Error en fallback getRandom:", error);
        return [];
      }

      if (!data || data.length === 0) return [];

      const shuffled = data.sort(() => 0.5 - Math.random());
      const selectedIds = shuffled.slice(0, limit).map(item => item.id);
      return await this.getByIds(selectedIds, licenseType);

    } catch (e) {
      logger.error("Error en getRandom fallback:", e);
      return [];
    }
  },

  /**
   * MODO SUPERVIVENCIA — Usa offset aleatorio en lugar de descargar IDs.
   * Mucho más rápido y ligero.
   */
  async getSurvivalRandom(limit = 10, licenseType = 'PER') {
      const supabase = getSupabase();
      
      // 1. Obtener total aproximado de preguntas
      const { count, error } = await supabase
        .from('questions')
        .select('*', { count: 'exact', head: true })
        .not('module', 'ilike', '%Carta%')
        .eq('license_type', licenseType);
      
      if (error || !count) {
          logger.warn('⚠️ Fallback survival: sin conteo');
          return this.getSimpleByTopic('', limit, licenseType); 
      }

      // 2. Calcular un punto de inicio aleatorio
      const maxOffset = Math.max(0, count - limit);
      const randomOffset = Math.floor(Math.random() * maxOffset);

      // 3. Traer el bloque de preguntas
      const { data } = await supabase
        .from('questions')
        .select('*, exams(region)')
        .not('module', 'ilike', '%Carta%')
        .eq('license_type', licenseType)
        .range(randomOffset, randomOffset + limit - 1);

      if (data && data.length > 0) {
          return data.sort(() => 0.5 - Math.random());
      }

      return [];
  }
};
