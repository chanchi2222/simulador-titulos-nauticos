/**
 * js/services/supabaseClient.js
 * Servicio encargado exclusivamente de la conexión con Supabase.
 */

const SUPABASE_CONFIG = {
    url: 'https://lizdcgchdwoejgvsywnn.supabase.co',
    key: 'literal:SUPABASE_PUBLISHABLE_KEY_REMOVED_FROM_HISTORY'
};

let client = null;

try {
    // Verificamos si la librería global de Supabase (del CDN) está disponible
    if (typeof supabase !== 'undefined') {
        client = supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.key);
        console.log("✅ Conexión con Supabase inicializada en el servicio.");
    } else {
        console.error("❌ SDK de Supabase no detectado. Asegúrate de que el CDN esté en index.html");
    }
} catch (e) {
    console.error("❌ Error crítico al crear el cliente de Supabase:", e);
}

// Exportamos el cliente para que otros módulos lo importen
export const supabaseClient = client;