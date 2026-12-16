import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://nauticarecreoespana.es",
  "https://www.nauticarecreoespana.es",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

function corsHeaders(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, prefer",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Sesión no válida" }, 401);

  const admin = createClient(url, serviceKey);
  const token = authHeader.slice(7);
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Debes iniciar sesión" }, 401);

  const { data: role, error: roleError } = await admin.from("profiles")
    .select("is_admin").eq("id", authData.user.id).maybeSingle();
  if (roleError || role?.is_admin !== true) return json({ error: "Acceso restringido a administradores" }, 403);

  try {
    const allUsers = [];
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      const batch = data.users ?? [];
      allUsers.push(...batch);
      if (batch.length < 1000) break;
    }
    const ids = allUsers.map((u) => u.id);
    const profileMap = new Map();
    for (let i = 0; i < ids.length; i += 500) {
      const { data, error } = await admin.from("profiles")
        .select("id,email,is_admin,is_premium,plan_type,premium_expiry,premium_until,nick,created_at,preferred_license_type,streak_count")
        .in("id", ids.slice(i, i + 500));
      if (error) throw error;
      for (const p of data ?? []) profileMap.set(p.id, p);
    }
    const users = allUsers.map((u) => {
      const p = profileMap.get(u.id) ?? {};
      const expiry = p.premium_until ?? p.premium_expiry ?? null;
      const activePremium = p.is_premium === true && (!expiry || new Date(expiry).getTime() >= Date.now());
      return {
        id: u.id, email: u.email ?? p.email ?? "", created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at,
        is_admin: p.is_admin === true, has_profile: profileMap.has(u.id),
        is_premium: activePremium, premium_flag: p.is_premium === true,
        plan_type: p.plan_type ?? "free", premium_expiry: expiry,
        nick: p.nick ?? "", preferred_license_type: p.preferred_license_type ?? null,
        streak_count: p.streak_count ?? 0,
      };
    }).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    return json({
      users,
      metrics: {
        registered: allUsers.length, with_profile: users.filter((u) => u.has_profile).length,
        without_profile: users.filter((u) => !u.has_profile).length,
        premium_active: users.filter((u) => u.is_premium).length,
        free_or_expired: users.filter((u) => !u.is_premium).length,
        admins: users.filter((u) => u.is_admin).length,
        joined_30d: users.filter((u) => Date.now() - new Date(u.created_at).getTime() <= 30 * 86400000).length,
      },
      generated_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("admin-users:", error);
    return json({ error: "No se pudo cargar el directorio de usuarios" }, 500);
  }
});
