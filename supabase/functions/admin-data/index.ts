import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  "https://nauticarecreoespana.es",
  "https://www.nauticarecreoespana.es",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
];

const VALID_LICENSES = ["PNB", "PER", "PY", "CY"];
const REPORT_STATUSES = ["pending", "resolved", "dismissed"];

// Precios mensuales estimados (€, IVA incluido) para el cálculo de MRR
const PLAN_MONTHLY_EUR: Record<string, number> = {
  monthly: 7.99,
  quarterly: 5,
  quarterly_legacy: 5,
  yearly: 4.17,
  year: 4.17,
  lifetime: 0,
  life: 0,
  manual: 0,
  free: 0,
};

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

function sanitizeSearch(value: unknown): string {
  return String(value ?? "")
    .replace(/[,()%*\\"';]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function effectiveExpiry(p: Record<string, unknown>): string | null {
  const raw = (p.premium_until ?? p.premium_expiry ?? null) as string | null;
  return raw;
}

function isActivePremium(p: Record<string, unknown>): boolean {
  if (p.is_premium !== true) return false;
  const expiry = effectiveExpiry(p);
  if (!expiry) return true;
  const t = new Date(expiry).getTime();
  return Number.isNaN(t) || t >= Date.now();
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

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const token = authHeader.slice(7);
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Debes iniciar sesión" }, 401);

  const adminUser = authData.user;

  const { data: role, error: roleError } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", adminUser.id)
    .maybeSingle();
  if (roleError || role?.is_admin !== true) {
    return json({ error: "Acceso restringido a administradores" }, 403);
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { body = {}; }
  const action = typeof body.action === "string" ? body.action : "overview";

  async function logAudit(
    auditAction: string,
    target: { userId?: string | null; email?: string | null } = {},
    details: Record<string, unknown> = {},
  ) {
    try {
      await admin.from("admin_audit_log").insert({
        admin_id: adminUser.id,
        admin_email: adminUser.email ?? null,
        action: auditAction,
        target_user_id: target.userId ?? null,
        target_email: target.email ?? null,
        details,
      });
    } catch (e) {
      console.error("admin-data audit log error:", e);
    }
  }

  async function emailMapFor(userIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const unique = [...new Set(userIds.filter(Boolean))];
    for (let i = 0; i < unique.length; i += 500) {
      const chunk = unique.slice(i, i + 500);
      const { data } = await admin.from("profiles").select("id,email").in("id", chunk);
      for (const p of data ?? []) {
        if (p.email) map.set(p.id, p.email);
      }
    }
    return map;
  }

  try {
    switch (action) {

      // ── Resumen / métricas de negocio ──────────────────────────────────────
      case "overview": {
        const now = new Date();
        const start14 = new Date(now.getTime() - 13 * 86400000);
        start14.setUTCHours(0, 0, 0, 0);
        const start30 = new Date(now.getTime() - 30 * 86400000);

        // La app escribe el historial en exam_results (exam_history es legado)
        const [history14Primary, history30CountRes, profilesRes, pendingReportsRes, unresolvedErrorsRes, auditRes] =
          await Promise.all([
            admin.from("exam_results").select("created_at, license_type, mode")
              .gte("created_at", start14.toISOString()).limit(20000),
            admin.from("exam_results").select("id", { count: "exact", head: true })
              .gte("created_at", start30.toISOString()),
            admin.from("profiles")
              .select("id,email,is_premium,plan_type,premium_until,premium_expiry,preferred_license_type,created_at")
              .limit(50000),
            admin.from("reports").select("id", { count: "exact", head: true })
              .or("status.is.null,status.eq.pending"),
            admin.from("app_errors").select("id", { count: "exact", head: true })
              .eq("resolved", false),
            admin.from("admin_audit_log")
              .select("id,admin_email,action,target_email,created_at")
              .order("created_at", { ascending: false }).limit(6),
          ]);

        let history14Res = history14Primary;
        let history30Count = history30CountRes.count ?? 0;
        if (history14Primary.error) {
          // Fallback a la tabla legada si exam_results no está disponible
          const legacy = await admin.from("exam_history").select("created_at, license_type, mode")
            .gte("created_at", start14.toISOString()).limit(20000);
          if (legacy.error) throw history14Primary.error;
          history14Res = legacy;
        }
        if (profilesRes.error) throw profilesRes.error;

        // Serie diaria últimos 14 días
        const dayBuckets = new Map<string, number>();
        for (let i = 0; i < 14; i++) {
          const d = new Date(start14.getTime() + i * 86400000);
          dayBuckets.set(d.toISOString().slice(0, 10), 0);
        }
        const licenseActivity = new Map<string, number>();
        let modesExam = 0;
        let modesSurvival = 0;
        for (const row of history14Res.data ?? []) {
          const day = String(row.created_at).slice(0, 10);
          if (dayBuckets.has(day)) dayBuckets.set(day, (dayBuckets.get(day) ?? 0) + 1);
          if (row.mode === "survival") modesSurvival++;
          else modesExam++;
          const lic = String(row.license_type ?? "PER");
          licenseActivity.set(lic, (licenseActivity.get(lic) ?? 0) + 1);
        }
        const dailySeries = [...dayBuckets.entries()].map(([date, count]) => ({ date, count }));

        // Distribución perfiles
        const profiles = profilesRes.data ?? [];
        const licenseDist = new Map<string, number>();
        const planDist = new Map<string, number>();
        let premiumActive = 0;
        let mrr = 0;
        let lifetimeActive = 0;
        for (const p of profiles) {
          const lic = String(p.preferred_license_type ?? "PER");
          licenseDist.set(lic, (licenseDist.get(lic) ?? 0) + 1);
          if (isActivePremium(p)) {
            premiumActive++;
            const plan = String(p.plan_type ?? "free").toLowerCase();
            planDist.set(plan, (planDist.get(plan) ?? 0) + 1);
            mrr += PLAN_MONTHLY_EUR[plan] ?? 0;
            if (plan === "lifetime" || plan === "life") lifetimeActive++;
          }
        }

        const totalProfiles = profiles.length;
        return json({
          daily_series: dailySeries,
          exams_30d: history30Count,
          exams_14d: history14Res.data?.length ?? 0,
          modes_14d: { exam: modesExam, survival: modesSurvival },
          license_activity_14d: Object.fromEntries(licenseActivity),
          by_license: Object.fromEntries(licenseDist),
          by_plan: Object.fromEntries(planDist),
          premium_active: premiumActive,
          total_profiles: totalProfiles,
          conversion_pct: totalProfiles ? Math.round((premiumActive / totalProfiles) * 100) : 0,
          mrr_estimate: Math.round(mrr * 100) / 100,
          lifetime_active: lifetimeActive,
          pending_reports: pendingReportsRes.count ?? 0,
          unresolved_errors: unresolvedErrorsRes.count ?? 0,
          recent_audit: auditRes.data ?? [],
          generated_at: now.toISOString(),
        });
      }

      // ── Notificaciones del panel ───────────────────────────────────────────
      case "notifications": {
        const [pendingReportsRes, unresolvedErrorsRes] = await Promise.all([
          admin.from("reports").select("id", { count: "exact", head: true })
            .or("status.is.null,status.eq.pending"),
          admin.from("app_errors").select("id", { count: "exact", head: true })
            .eq("resolved", false),
        ]);
        return json({
          pending_reports: pendingReportsRes.count ?? 0,
          unresolved_errors: unresolvedErrorsRes.count ?? 0,
        });
      }

      // ── Detalle de usuario ─────────────────────────────────────────────────
      case "user_detail": {
        const userId = String(body.user_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: "user_id no válido" }, 400);

        const { data: authUserData, error: authUserErr } = await admin.auth.admin.getUserById(userId);
        if (authUserErr || !authUserData?.user) return json({ error: "Usuario no encontrado" }, 404);

        const [profileRes, resultsRes, failuresCountRes] = await Promise.all([
          admin.from("profiles").select("*").eq("id", userId).maybeSingle(),
          admin.from("exam_results")
            .select("id,exam_id,score,total_questions,license_type,mode,created_at")
            .eq("user_id", userId).order("created_at", { ascending: false }).limit(5000),
          admin.from("user_failures").select("id", { count: "exact", head: true }).eq("user_id", userId),
        ]);
        if (profileRes.error) throw profileRes.error;

        const p = profileRes.data ?? {};
        const u = authUserData.user;
        const expiry = effectiveExpiry(p);
        const activePremium = p.is_premium === true && (!expiry || new Date(expiry).getTime() >= Date.now());

        // Historial principal: exam_results; fallback a exam_history (legado)
        let history: Array<Record<string, unknown>> = [];
        if (!resultsRes.error && (resultsRes.data?.length ?? 0) > 0) {
          const rows = resultsRes.data ?? [];
          // Títulos de los exámenes recientes (sin depender de FK embebida)
          const recentExamIds = [...new Set(rows.slice(0, 12).map((r) => r.exam_id).filter(Boolean))];
          const examTitleMap = new Map<number, string>();
          if (recentExamIds.length) {
            const { data: examsData } = await admin.from("exams")
              .select("id,title,region,year").in("id", recentExamIds);
            for (const e of examsData ?? []) {
              examTitleMap.set(e.id, [e.title, e.region, e.year].filter(Boolean).join(" · "));
            }
          }
          history = rows.map((r) => ({
            id: r.id,
            exam_title: examTitleMap.get(r.exam_id) || `Examen #${r.exam_id ?? "—"}`,
            exam_key: null,
            is_apto: null,
            general_correct: Number(r.score) || 0,
            general_total: Number(r.total_questions) || 0,
            license_type: r.license_type,
            mode: r.mode,
            created_at: r.created_at,
          }));
        } else {
          const legacy = await admin.from("exam_history")
            .select("id,exam_title,exam_key,is_apto,general_correct,general_total,license_type,mode,created_at")
            .eq("user_id", userId).order("created_at", { ascending: false }).limit(5000);
          if (legacy.error) throw legacy.error;
          history = (legacy.data ?? []) as Array<Record<string, unknown>>;
        }

        let sumPct = 0;
        let pctCount = 0;
        const byLicense: Record<string, number> = {};
        for (const h of history) {
          const total = Number(h.general_total) || 0;
          const correct = Number(h.general_correct) || 0;
          if (total > 0) { sumPct += (correct / total) * 100; pctCount++; }
          const lic = String(h.license_type ?? "PER");
          byLicense[lic] = (byLicense[lic] ?? 0) + 1;
        }

        return json({
          user: {
            id: u.id,
            email: u.email ?? p.email ?? "",
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
            email_confirmed_at: u.email_confirmed_at,
            is_admin: p.is_admin === true,
            has_profile: profileRes.data != null,
            is_premium: activePremium,
            premium_flag: p.is_premium === true,
            plan_type: p.plan_type ?? "free",
            premium_expiry: expiry,
            nick: p.nick ?? "",
            preferred_license_type: p.preferred_license_type ?? null,
            streak_count: p.streak_count ?? 0,
            user_favorites_count: Array.isArray(p.user_favorites) ? p.user_favorites.length : 0,
          },
          stats: {
            exams_total: history.length,
            avg_score_pct: pctCount ? Math.round(sumPct / pctCount) : 0,
            failures_count: failuresCountRes.count ?? 0,
            exams_by_license: byLicense,
            favorites_count: Array.isArray(p.user_favorites) ? p.user_favorites.length : 0,
          },
          recent_exams: history.slice(0, 12),
          generated_at: new Date().toISOString(),
        });
      }

      // ── Reportes de preguntas ──────────────────────────────────────────────
      case "reports": {
        const { data, error } = await admin.from("reports")
          .select("*").order("created_at", { ascending: false }).limit(500);
        if (error) throw error;
        const rows = data ?? [];
        const emails = await emailMapFor(rows.map((r) => r.user_id).filter(Boolean));
        return json({
          reports: rows.map((r) => ({
            ...r,
            user_email: r.user_id ? (emails.get(r.user_id) ?? "") : "",
          })),
        });
      }

      case "update_report": {
        const id = Number(body.id);
        const status = String(body.status ?? "");
        if (!Number.isFinite(id)) return json({ error: "ID de reporte no válido" }, 400);
        if (!REPORT_STATUSES.includes(status)) return json({ error: "Estado no válido" }, 400);
        const { data, error } = await admin.from("reports")
          .update({ status }).eq("id", id)
          .select("id,status,issue_type,question_text").maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "Reporte no encontrado" }, 404);
        await logAudit("update_report", {}, { report_id: id, status });
        return json({ ok: true, report: data, message: status === "resolved" ? "Reporte marcado como resuelto" : status === "dismissed" ? "Reporte descartado" : "Reporte reabierto" });
      }

      case "delete_report": {
        const id = Number(body.id);
        if (!Number.isFinite(id)) return json({ error: "ID de reporte no válido" }, 400);
        const { error } = await admin.from("reports").delete().eq("id", id);
        if (error) throw error;
        await logAudit("delete_report", {}, { report_id: id });
        return json({ ok: true, message: "Reporte eliminado" });
      }

      // ── Errores de la aplicación ───────────────────────────────────────────
      case "app_errors": {
        const { data, error } = await admin.from("app_errors")
          .select("*").order("created_at", { ascending: false }).limit(300);
        if (error) throw error;
        const rows = data ?? [];
        const emails = await emailMapFor(rows.map((r) => r.user_id).filter(Boolean));
        return json({
          errors: rows.map((r) => ({
            ...r,
            user_email: r.user_id ? (emails.get(r.user_id) ?? "") : "",
          })),
        });
      }

      case "update_app_error": {
        const id = Number(body.id);
        if (!Number.isFinite(id)) return json({ error: "ID de error no válido" }, 400);
        const resolved = body.resolved !== false;
        const { data, error } = await admin.from("app_errors").update({
          resolved,
          resolved_at: resolved ? new Date().toISOString() : null,
          resolved_by: resolved ? adminUser.id : null,
        }).eq("id", id).select("id,resolved,resolved_at").maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "Error no encontrado" }, 404);
        await logAudit(resolved ? "resolve_app_error" : "reopen_app_error", {}, { error_id: id });
        return json({ ok: true, error_row: data, message: resolved ? "Error marcado como resuelto" : "Error reabierto" });
      }

      case "delete_app_error": {
        const id = Number(body.id);
        if (!Number.isFinite(id)) return json({ error: "ID de error no válido" }, 400);
        const { error } = await admin.from("app_errors").delete().eq("id", id);
        if (error) throw error;
        await logAudit("delete_app_error", {}, { error_id: id });
        return json({ ok: true, message: "Error eliminado" });
      }

      // ── Preguntas: búsqueda, detalle y edición ─────────────────────────────
      case "questions": {
        const page = Math.max(1, Number(body.page) || 1);
        const limit = Math.min(50, Math.max(5, Number(body.limit) || 20));
        const q = sanitizeSearch(body.q);
        const module = sanitizeSearch(body.module);
        const license = String(body.license ?? "");

        let query = admin.from("questions")
          .select("id,question_text,module,license_type,correct_index,options,explanation,image_url,exam_id,question_order,created_at,exams(title,region,year)", { count: "exact" });

        if (VALID_LICENSES.includes(license)) query = query.eq("license_type", license);
        if (module) query = query.ilike("module", `%${module}%`);
        if (q) query = query.or(`question_text.ilike.%${q}%,explanation.ilike.%${q}%`);

        const from = (page - 1) * limit;
        const { data, error, count } = await query
          .order("id", { ascending: false })
          .range(from, from + limit - 1);
        if (error) throw error;
        return json({ questions: data ?? [], total: count ?? 0, page, limit });
      }

      case "update_question": {
        const id = Number(body.id);
        if (!Number.isSafeInteger(id) || id <= 0) return json({ error: "ID de pregunta no válido" }, 400);

        const questionText = String(body.question_text ?? "").trim();
        const module = String(body.module ?? "").trim();
        const explanation = String(body.explanation ?? "").trim();
        const imageUrlRaw = body.image_url;
        const imageUrl = typeof imageUrlRaw === "string" && imageUrlRaw.trim() ? imageUrlRaw.trim() : null;
        const options = Array.isArray(body.options)
          ? body.options.map((o) => String(o ?? "").trim()).filter(Boolean)
          : [];
        const correctIndex = Number(body.correct_index);

        if (questionText.length < 5) return json({ error: "El enunciado es demasiado corto" }, 400);
        if (!module) return json({ error: "El módulo es obligatorio" }, 400);
        if (options.length < 2 || options.length > 6) return json({ error: "Debe haber entre 2 y 6 opciones" }, 400);
        if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
          return json({ error: "Respuesta correcta no válida" }, 400);
        }
        if (imageUrl && !/^https?:\/\//i.test(imageUrl) && !imageUrl.startsWith("/")) {
          return json({ error: "La URL de imagen no es válida" }, 400);
        }

        const { data: previous } = await admin.from("questions")
          .select("id,module,question_text,license_type,exam_id").eq("id", id).maybeSingle();
        if (!previous) return json({ error: "Pregunta no encontrada" }, 404);

        const { data, error } = await admin.from("questions").update({
          question_text: questionText,
          module,
          options,
          correct_index: correctIndex,
          explanation: explanation || null,
          image_url: imageUrl,
        }).eq("id", id)
          .select("id,question_text,module,license_type,correct_index,options,explanation,image_url,exam_id,question_order,created_at")
          .maybeSingle();
        if (error) throw error;

        await logAudit("update_question", {}, {
          question_id: id,
          exam_id: previous.exam_id,
          license_type: previous.license_type,
          previous_module: previous.module,
          new_module: module,
        });
        return json({ ok: true, question: data, message: "Pregunta actualizada correctamente" });
      }

      // ── Auditoría ──────────────────────────────────────────────────────────
      case "audit": {
        let query = admin.from("admin_audit_log")
          .select("id,admin_id,admin_email,action,target_user_id,target_email,details,created_at")
          .order("created_at", { ascending: false }).limit(200);
        const filterAction = typeof body.filter_action === "string" ? body.filter_action.trim() : "";
        if (filterAction) query = query.eq("action", filterAction);
        const { data, error } = await query;
        if (error) throw error;
        return json({ logs: data ?? [] });
      }

      default:
        return json({ error: `Acción no reconocida: ${action}` }, 400);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("admin-data:", action, msg);
    return json({ error: "Error al ejecutar la operación: " + msg }, 500);
  }
});
