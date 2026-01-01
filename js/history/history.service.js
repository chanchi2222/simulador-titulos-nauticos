import { getSupabase } from '../services/supabaseClient.js';
import { state } from '../state.js';

export async function loadHistory() {
  const supabase = getSupabase();
  if (!supabase || !state.user?.data) {
    state.history.examHistoryCache = [];
    state.history.allHistoricalFailures = [];
    return;
  }

  const { data, error } = await supabase
    .from('exam_history')
    .select('*')
    .eq('user_id', state.user.data.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error cargando historial:', error);
    state.history.examHistoryCache = [];
    state.history.allHistoricalFailures = [];
    return;
  }

  state.history.examHistoryCache = data || [];

  // Extraer fallos históricos
  const failures = [];
  state.history.examHistoryCache.forEach(exam => {
    if (Array.isArray(exam.failed_questions)) {
      failures.push(...exam.failed_questions);
    }
  });

  state.history.allHistoricalFailures = failures;
}
