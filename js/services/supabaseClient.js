import { createClient } from '@supabase/supabase-js';

// 🔑 CONFIGURACIÓN
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://lizdcgchdwoejgvsywnn.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'literal:SUPABASE_PUBLISHABLE_KEY_REMOVED_FROM_HISTORY';

// Cliente único (singleton)
let supabase = null;

export function getSupabase() {
  if (!supabase) {
    supabase = createClient(
      SUPABASE_URL,
      SUPABASE_KEY,
      {
        auth: {
          persistSession: true,      // 🔥 CLAVE
          autoRefreshToken: true,    // 🔄 refresco automático
          detectSessionInUrl: true,  // OAuth / redirects
          storage: localStorage      // 💾 persistencia real
        }
      }
    );

    console.log('✅ Conexión con Supabase inicializada en el servicio.');
  }

  return supabase;
}

