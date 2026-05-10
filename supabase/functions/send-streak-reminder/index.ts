// @ts-nocheck
// supabase/functions/send-streak-reminder/index.ts
// Edge Function â€” Recuerda a usuarios inactivos que vuelvan a practicar
//
// Modo de uso:
//   - Configura un cron en Supabase (pg_cron o un cron externo como GitHub Actions)
//   - LlÃ¡mala cada dÃ­a a las 18:00 con: POST /functions/v1/send-streak-reminder
//
// La funciÃ³n consulta usuarios que llevan 2-3 dÃ­as sin hacer examen
// y les manda un recordatorio personalizado.
//
// Variables de entorno necesarias:
//   RESEND_API_KEY         â†’ API key de Resend
//   SENDER_EMAIL           â†’ email verificado en Resend
//   SUPABASE_SERVICE_ROLE_KEY â†’ para acceder a la DB como admin

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL")              ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
);

serve(async () => {

  const resendKey   = Deno.env.get("RESEND_API_KEY") ?? "";
  const senderEmail = Deno.env.get("SENDER_EMAIL")   ?? "hola@simuladorper.pro";

  // â”€â”€â”€ Buscar usuarios inactivos (2-3 dÃ­as sin examen) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const twoDaysAgo   = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();

  // Usuarios con racha > 0 que no han entrado en 2-3 dÃ­as
  const { data: inactiveUsers, error } = await supabaseAdmin
    .from("profiles")
    .select("id, email, nick, streak_count")
    .gt("streak_count", 0)
    .lt("last_seen_at", twoDaysAgo)  // columna opcional, puede ser null
    .gte("last_seen_at", threeDaysAgo);

  if (error) {
    console.error("Error buscando usuarios inactivos:", error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  if (!inactiveUsers || inactiveUsers.length === 0) {
    console.log("No hay usuarios inactivos para recordar.");
    return new Response(JSON.stringify({ sent: 0 }));
  }

  let sent = 0;

  for (const user of inactiveUsers) {
    if (!user.email) continue;

    const name   = user.nick    || "CapitÃ¡n";
    const streak = user.streak_count || 0;

    const html = `
      <!DOCTYPE html>
      <html lang="es">
      <body style="font-family:sans-serif;background:#f8fafc;margin:0;padding:2rem;">
        <div style="max-width:500px;margin:auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
          <div style="background:#dc2626;padding:1.5rem;text-align:center;">
            <div style="font-size:2rem">ðŸ”¥</div>
            <h1 style="color:white;margin:0.5rem 0 0;font-size:1.25rem;">Â¡Tu racha de ${streak} dÃ­as estÃ¡ en peligro!</h1>
          </div>
          <div style="padding:2rem;">
            <p style="color:#334155;font-size:1rem;line-height:1.6;">
              Hola <strong>${name}</strong>,
            </p>
            <p style="color:#334155;font-size:1rem;line-height:1.6;">
              Llevas unos dÃ­as sin entrenar y tu racha de <strong>${streak} dÃ­as</strong> estÃ¡ a punto de romperse.
              Â¡Solo necesitas 5 minutos hoy!
            </p>
            <div style="text-align:center;margin:1.5rem 0;">
              <a href="https://simuladorper.pro" style="background:#dc2626;color:white;padding:0.75rem 2rem;border-radius:9999px;font-weight:700;text-decoration:none;">
                ðŸ”¥ Mantener mi racha
              </a>
            </div>
            <p style="color:#94a3b8;font-size:0.75rem;text-align:center;">
              Simulador PER Nacional Pro
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from:    senderEmail,
        to:      user.email,
        subject: `ðŸ”¥ Â¡${name}, tu racha de ${streak} dÃ­as estÃ¡ en peligro!`,
        html,
      }),
    });

    if (res.ok) {
      sent++;
      console.log(`âœ… Recordatorio enviado a ${user.email}`);
    } else {
      const err = await res.json();
      console.warn(`âš ï¸ Error enviando a ${user.email}:`, err);
    }
  }

  return new Response(JSON.stringify({ sent, total: inactiveUsers.length }), {
    headers: { "Content-Type": "application/json" }
  });
});
