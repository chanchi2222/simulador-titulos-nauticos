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
import { OfflineCacheService } from './offlineCache.service.js';

export function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Número de pregunta dentro del examen oficial (1..N), si existe.
 */
function questionOrderNumber(question) {
  // La BD usa question_order; question_number es el nombre antiguo (fallback)
  const raw = question?.question_order
    ?? question?.question_number
    ?? question?.question_num
    ?? question?.number
    ?? question?.position;

  if (raw === undefined || raw === null || raw === '') return null;

  const value = Number(raw);
  return Number.isNaN(value) ? null : value;
}

/**
 * El motor asigna temas y temas críticos POR POSICIÓN (pregunta 13 = Balizamiento,
 * 18-27 = RIPA...). Por eso el orden oficial es parte de la corrección:
 * nunca debemos fiarnos del orden en que PostgREST devuelve las filas.
 */
export function sortByOfficialOrder(questions = []) {
  const list = Array.isArray(questions) ? [...questions] : [];

  const allHaveOrder = list.length > 0 && list.every(q => questionOrderNumber(q) !== null);

  if (allHaveOrder) {
    return list.sort((a, b) => questionOrderNumber(a) - questionOrderNumber(b));
  }

  // Fallback: los exámenes se importan en orden, así que el id correlativo
  // suele respetar la numeración oficial.
  return list.sort((a, b) => {
    const idA = Number(a?.id);
    const idB = Number(b?.id);
    if (Number.isNaN(idA) && Number.isNaN(idB)) return 0;
    if (Number.isNaN(idA)) return 1;
    if (Number.isNaN(idB)) return -1;
    return idA - idB;
  });
}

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
    return sortByOfficialOrder(data || []);
  },

  // Práctica por Temas
  async getByTopic(topic, limit = 20, region = 'all', licenseType = 'PER') {
    const supabase = getSupabase();
    
    // 1. Consulta base
    let query = supabase
      .from('questions')
      .select('*, exams!inner(region)') 
      .ilike('module', `%${topic}%`)
      .eq('license_type', licenseType)
      // Excluir preguntas que necesitan material externo no disponible
      .is('needs_material', null);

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
        return shuffle(data).slice(0, limit);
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
        .is('needs_material', null)
        .limit(limit);

      return data || [];
  },

  // Solo preguntas con imagen (para flashcards)
  async getByTopicWithImages(topic, limit = 30, licenseType = 'PER') {
    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('questions')
      .select('*')
      .ilike('module', `%${topic}%`)
      .eq('license_type', licenseType)
      .is('needs_material', null)
      .not('image_url', 'is', null)
      .limit(limit * 3);

    if (error || !data?.length) return [];
    return shuffle(data).slice(0, limit);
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
        this._cacheResults(rpcData);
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

      // ✅ FIX Bug 5: Solo excluir preguntas de Carta para PER/PNB.
      // PY y CY necesitan esas preguntas (son temas centrales de su estructura).
      const excludeCarta = (licenseType === 'PER' || licenseType === 'PNB');

      let query = supabase
        .from('questions')
        .select(selectStr)
        .eq('license_type', licenseType)
        // ✅ Excluir preguntas que necesitan material externo (Anuario, Almanaque,
        // carta) y que la app no puede proporcionar: aparecerían como irresolubles.
        .is('needs_material', null)
        .range(0, pageSize - 1);

      if (excludeCarta) {
        query = query.not('module', 'ilike', '%Carta%');
      }

      if (region !== 'all') {
        query = query.eq('exams.region', region);
      }

      const { data, error } = await query;

      if (error) {
        logger.error("Error en fallback getRandom:", error);
        return [];
      }

      if (!data || data.length === 0) return [];

      const shuffled = shuffle(data);
      const selectedIds = shuffled.slice(0, limit).map(item => item.id);
      return await this.getByIds(selectedIds, licenseType);

    } catch (e) {
      logger.error("Error en getRandom fallback:", e);
      // Offline fallback: usar cache IndexedDB
      if (!navigator.onLine) {
        logger.log('📴 Usando cache offline');
        return await OfflineCacheService.getRandomOffline(limit, licenseType);
      }
      return [];
    }
  },

  async _cacheResults(questions) {
    if (questions && questions.length > 0) {
      OfflineCacheService.cacheQuestions(questions);
    }
  },

  /**
   * MODO SUPERVIVENCIA — Usa offset aleatorio en lugar de descargar IDs.
   * Mucho más rápido y ligero.
   */
  async getSurvivalRandom(limit = 10, licenseType = 'PER') {
      const supabase = getSupabase();
      
      // ✅ FIX Bug 5: Solo excluir Carta para PER/PNB, no para PY/CY
      const excludeCarta = (licenseType === 'PER' || licenseType === 'PNB');

      // 1. Obtener total aproximado de preguntas
      let countQuery = supabase
        .from('questions')
        .select('*', { count: 'exact', head: true })
        .eq('license_type', licenseType);

      if (excludeCarta) {
        countQuery = countQuery.not('module', 'ilike', '%Carta%');
      }

      const { count, error } = await countQuery;
      
      if (error || !count) {
          logger.warn('⚠️ Fallback survival: sin conteo');
          return this.getSimpleByTopic('', limit, licenseType); 
      }

      // 2. Calcular un punto de inicio aleatorio
      const maxOffset = Math.max(0, count - limit);
      const randomOffset = Math.floor(Math.random() * maxOffset);

      // 3. Traer el bloque de preguntas
      let dataQuery = supabase
        .from('questions')
        .select('*, exams(region)')
        .eq('license_type', licenseType)
        .range(randomOffset, randomOffset + limit - 1);

      if (excludeCarta) {
        dataQuery = dataQuery.not('module', 'ilike', '%Carta%');
      }

      const { data } = await dataQuery;

      if (data && data.length > 0) {
          return shuffle(data);
      }

      return [];
  }
};
