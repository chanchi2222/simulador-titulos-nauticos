import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://nauticarecreoespana.es",
  "https://www.nauticarecreoespana.es",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

const VALID_PLAN_TYPES = ["free", "year", "life", "manual", "monthly", "quarterly", "yearly", "lifetime"];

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

// Tablas con columna user_id que deben limpiarse al borrar una cuenta
const USER_DATA_TABLES = [
  "exam_results",
  "exam_history",
  "user_failures",
  "survival_scores",
  "ranking_global",
  "graduates",
  "reports",
  "usage_counters",
  "user_favorites",
  "user_state",
  "app_errors",
];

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

  async function logAudit(
    auditAction: string,
    target: { userId?: string | null; email?: string | null } = {},
    details: Record<string, unknown> = {},
  ) {
    try {
      await admin.from("admin_audit_log").insert({
        admin_id: authData.user.id,
        admin_email: authData.user.email ?? null,
        action: auditAction,
        target_user_id: target.userId ?? null,
        target_email: target.email ?? null,
        details,
      });
    } catch (e) {
      console.error("admin-action audit log error:", e);
    }
  }

  async function getUserEmail(uid: string): Promise<string | null> {
    try {
      const { data } = await admin.auth.admin.getUserById(uid);
      return data?.user?.email ?? null;
    } catch (_) { return null; }
  }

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
        const uid = user_id as string;
        const targetEmail = await getUserEmail(uid);
        // Borrar datos relacionados primero (sin abortar si una tabla no aplica)
        for (const table of USER_DATA_TABLES) {
          try {
            await admin.from(table).delete().eq("user_id", uid);
          } catch (_) { /* tabla sin datos o sin FK: continuar */ }
        }
        try {
          await admin.from("profiles").delete().eq("id", uid);
        } catch (_) { /* continuar con auth */ }
        // Eliminar de Auth (irreversible)
        const { error } = await admin.auth.admin.deleteUser(uid);
        if (error) throw error;
        await logAudit("delete_user", { userId: uid, email: targetEmail }, {});
        return json({ ok: true, message: "Usuario eliminado correctamente" });
      }

      // ── Dar premium ────────────────────────────────────────────────────────
      case "grant_premium": {
        const uid = user_id as string;
        const expiresAt = (body.expires_at as string | null) ?? null;
        let expiry: string | null = null;
        if (expiresAt) {
          const parsed = new Date(expiresAt);
          if (Number.isNaN(parsed.getTime())) return json({ error: "Fecha de vencimiento no válida" }, 400);
          expiry = parsed.toISOString();
        }
        const requestedPlan = typeof body.plan_type === "string" ? body.plan_type : "manual";
        const planType = VALID_PLAN_TYPES.includes(requestedPlan) && requestedPlan !== "free"
          ? requestedPlan
          : "manual";

        // Email actual de Auth para completar el perfil si no existía
        let email: string | null = null;
        try {
          const { data: userData } = await admin.auth.admin.getUserById(uid);
          email = userData?.user?.email ?? null;
        } catch (_) { /* opcional */ }

        const profileData: Record<string, unknown> = {
          id: uid,
          is_premium: true,
          plan_type: planType,
          premium_until: expiry ? expiry.slice(0, 10) : null,
          premium_expiry: expiry,
        };
        if (email) profileData.email = email;

        const { error } = await admin.from("profiles").upsert(profileData, { onConflict: "id" });
        if (error) throw error;
        await logAudit("grant_premium", { userId: uid, email }, { plan_type: planType, expires_at: expiry });
        return json({ ok: true, plan_type: planType, premium_expiry: expiry, message: "Premium activado correctamente" });
      }

      // ── Quitar premium ─────────────────────────────────────────────────────
      case "revoke_premium": {
        const targetEmail = await getUserEmail(user_id as string);
        const { error } = await admin.from("profiles").update({
          is_premium: false,
          plan_type: "free",
          premium_until: null,
          premium_expiry: null,
        }).eq("id", user_id as string);
        if (error) throw error;
        await logAudit("revoke_premium", { userId: user_id as string, email: targetEmail }, {});
        return json({ ok: true, message: "Premium revocado" });
      }

      // ── Cambiar rol admin ──────────────────────────────────────────────────
      case "set_admin": {
        const value = !!body.value;
        const { data: updated, error } = await admin.from("profiles")
          .update({ is_admin: value })
          .eq("id", user_id as string)
          .select("id");
        if (error) throw error;
        if (!updated || updated.length === 0) {
          return json({ error: "El usuario no tiene perfil. Actívale premium o crea su perfil antes de cambiar el rol." }, 400);
        }
        await logAudit(value ? "grant_admin" : "revoke_admin", { userId: user_id as string, email: await getUserEmail(user_id as string) }, { value });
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
        if (ids.length === 0) return json({ ok: true, message: "No hay cuentas sin perfil", deleted: 0 });
        const profileIds = new Set<string>();
        for (let i = 0; i < ids.length; i += 500) {
          const { data: profiles, error: pErr } = await admin.from("profiles")
            .select("id").in("id", ids.slice(i, i + 500));
          if (pErr) throw pErr;
          for (const p of profiles ?? []) profileIds.add(p.id);
        }
        const orphanIds = ids.filter((id) => !profileIds.has(id) && id !== authData.user.id);
        let deleted = 0;
        for (const id of orphanIds) {
          const { error } = await admin.auth.admin.deleteUser(id);
          if (!error) deleted++;
        }
        await logAudit("bulk_delete_orphans", {}, { deleted, candidates: orphanIds.length });
        return json({ ok: true, message: `${deleted} cuentas sin perfil eliminadas`, deleted });
      }

      // ── Revocar premium a cuentas vencidas (bulk) ─────────────────────────
      case "bulk_revoke_expired": {
        const { data: profiles, error } = await admin.from("profiles")
          .select("id,is_premium,premium_until,premium_expiry")
          .eq("is_premium", true);
        if (error) throw error;

        const now = Date.now();
        const expiredIds = (profiles ?? [])
          .filter((p) => {
            const raw = p.premium_until ?? p.premium_expiry ?? null;
            if (!raw) return false; // sin fecha = acceso indefinido
            const t = new Date(raw).getTime();
            return !Number.isNaN(t) && t < now;
          })
          .map((p) => p.id);

        let updated = 0;
        for (let i = 0; i < expiredIds.length; i += 200) {
          const chunk = expiredIds.slice(i, i + 200);
          const { data: rows, error: uErr } = await admin.from("profiles")
            .update({
              is_premium: false,
              plan_type: "free",
              premium_until: null,
              premium_expiry: null,
            })
            .in("id", chunk)
            .select("id");
          if (uErr) throw uErr;
          updated += rows?.length ?? 0;
        }
        await logAudit("bulk_revoke_expired", {}, { updated });
        return json({ ok: true, message: updated ? `Premium revocado en ${updated} cuentas vencidas` : "No había cuentas premium vencidas", updated });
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
