import { getSupabase } from './supabaseClient.js';

export async function saveUserState(userId, state) {
  const supabase = getSupabase();
  if (!supabase || !userId) return;

  await supabase
    .from('user_state')
    .upsert({
      user_id: userId,
      state,
      updated_at: new Date().toISOString()
    });
}

export async function loadUserState(userId) {
  const supabase = getSupabase();
  if (!supabase || !userId) return null;

  const { data, error } = await supabase
    .from('user_state')
    .select('state')
    .eq('user_id', userId)
    .maybeSingle();

  if (error || !data) return null;
  return data.state;
}

export async function clearUserState(userId) {
  const supabase = getSupabase();
  if (!supabase || !userId) return;

  await supabase
    .from('user_state')
    .delete()
    .eq('user_id', userId);
}
