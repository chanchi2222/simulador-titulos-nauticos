import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://nauticarecreoespana.es",
  "http://localhost:5173",
  "http://localhost:4173",
  "http://127.0.0.1:5173",
];

function corsHeaders(origin: string | null) {
  const allow = ALLOWED_ORIGINS.includes(origin ?? "") ? origin! : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
    });

  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "Sesión no válida" }, 401);

  const admin = createClient(supabaseUrl, serviceKey);
  const token = authHeader.slice(7);
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Debes iniciar sesión" }, 401);

  // Verificar que el llamante es administrador
  const { data: role, error: roleError } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (roleError || role?.is_admin !== true) return json({ error: "Acceso restringido a administradores" }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { body = {}; }

  const { action, user_id } = body;

  // ── Acciones que requieren user_id individual ─────────────────────────────
  const userActions = ["delete_user", "grant_premium", "revoke_premium", "set_admin"];
  if (userActions.includes(action as string)) {
    if (!user_id || typeof user_id !== "string") return json({ error: "user_id requerido" }, 400);
    if (user_id === authData.user.id) return json({ error: "No puedes modificar tu propia cuenta desde aquí" }, 400);
  }

  try {
    switch (action) {

      // ── Eliminar usuario ───────────────────────────────────────────────────
      case "delete_user": {
        // Borrar datos relacionados primero (perfil, historial, etc.)
        await admin.from("exam_results").delete().eq("user_id", user_id as string).throwOnError().catch(() => null);
        await admin.from("user_failures").delete().eq("user_id", user_id as string).throwOnError().catch(() => null);
        await admin.from("survival_scores").delete().eq("user_id", user_id as string).throwOnError().catch(() => null);
        await admin.from("subscriptions").delete().eq("user_id", user_id as string).throwOnError().catch(() => null);
        await admin.from("profiles").delete().eq("id", user_id as string).throwOnError().catch(() => null);
        // Eliminar de Auth (irreversible)
        const { error } = await admin.auth.admin.deleteUser(user_id as string);
        if (error) throw error;
        return json({ ok: true, message: "Usuario eliminado correctamente" });
      }

      // ── Dar premium ────────────────────────────────────────────────────────
      case "grant_premium": {
        const expiresAt = (body.expires_at as string | null) ?? null;
        const planType = (body.plan_type as string) || "premium";
        const expiry = expiresAt ? new Date(expiresAt).toISOString() : null;
        const { error } = await admin.from("profiles").upsert({
          id: user_id,
          is_premium: true,
          plan_type: planType,
          premium_until: expiry,
          premium_expiry: expiry,
        }, { onConflict: "id" });
        if (error) throw error;
        return json({ ok: true, message: "Premium activado correctamente" });
      }

      // ── Quitar premium ─────────────────────────────────────────────────────
      case "revoke_premium": {
        const { error } = await admin.from("profiles").update({
          is_premium: false,
          plan_type: "free",
          premium_until: null,
          premium_expiry: null,
        }).eq("id", user_id as string);
        if (error) throw error;
        return json({ ok: true, message: "Premium revocado" });
      }

      // ── Cambiar rol admin ──────────────────────────────────────────────────
      case "set_admin": {
        const value = !!body.value;
        const { error } = await admin.from("profiles").update({ is_admin: value }).eq("id", user_id as string);
        if (error) throw error;
        return json({ ok: true, message: value ? "Rol de administrador concedido" : "Rol de administrador revocado" });
      }

      // ── Eliminar cuentas sin perfil (bulk) ─────────────────────────────────
      case "bulk_delete_orphans": {
        const allUsersPages = [];
        for (let page = 1; page <= 20; page++) {
          const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
          if (error) throw error;
          allUsersPages.push(...(data.users ?? []));
          if ((data.users ?? []).length < 1000) break;
        }
        const ids = allUsersPages.map((u) => u.id);
        const { data: profiles } = await admin.from("profiles").select("id").in("id", ids);
        const profileIds = new Set((profiles ?? []).map((p) => p.id));
        const orphanIds = ids.filter((id) => !profileIds.has(id) && id !== authData.user.id);
        let deleted = 0;
        for (const id of orphanIds) {
          const { error } = await admin.auth.admin.deleteUser(id);
          if (!error) deleted++;
        }
        return json({ ok: true, message: `${deleted} cuentas sin perfil eliminadas`, deleted });
      }

      // ── Revocar premium a cuentas vencidas (bulk) ─────────────────────────
      case "bulk_revoke_expired": {
        const { data, error } = await admin.from("profiles")
          .update({ is_premium: false, plan_type: "free" })
          .eq("is_premium", true)
          .lt("premium_until", new Date().toISOString())
          .not("premium_until", "is", null)
          .select("id");
        if (error) throw error;
        return json({ ok: true, message: `Premium revocado en ${data?.length ?? 0} cuentas vencidas`, updated: data?.length ?? 0 });
      }

      default:
        return json({ error: `Acción no reconocida: ${action}` }, 400);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("admin-action:", action, msg);
    return json({ error: "Error al ejecutar la acción: " + msg }, 500);
  }
});
