// @ts-nocheck
// supabase/functions/send-welcome-email/index.ts
// Edge Function â€” EnvÃ­a email de bienvenida a nuevos usuarios
// Se dispara desde el webhook de Stripe (checkout.session.completed) o
// manualmente desde el panel de Supabase.
//
// ConfiguraciÃ³n:
//   RESEND_API_KEY â†’ tu API key de https://resend.com (gratis hasta 100/dÃ­a)
//   SENDER_EMAIL   â†’ email verificado en Resend (ej: hola@simuladorper.pro)

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { userEmail, userName } = await req.json();

    if (!userEmail) {
      return new Response(
        JSON.stringify({ error: "userEmail es obligatorio" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const resendKey   = Deno.env.get("RESEND_API_KEY") ?? "";
    const senderEmail = Deno.env.get("SENDER_EMAIL")   ?? "hola@simuladorper.pro";
    const displayName = userName || "CapitÃ¡n";

    const html = `
      <!DOCTYPE html>
      <html lang="es">
      <head><meta charset="UTF-8"><title>Bienvenido</title></head>
      <body style="font-family:sans-serif;background:#f8fafc;margin:0;padding:2rem;">
        <div style="max-width:520px;margin:auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
          <div style="background:#1e40af;padding:2rem;text-align:center;">
            <div style="font-size:2.5rem">âš“</div>
            <h1 style="color:white;margin:0.5rem 0 0;font-size:1.5rem;">Â¡Bienvenido a Bordo, ${displayName}!</h1>
          </div>
          <div style="padding:2rem;">
            <p style="color:#334155;font-size:1rem;line-height:1.6;">
              Tu cuenta en el <strong>Simulador PER Nacional Pro</strong> ya estÃ¡ lista.
            </p>
            <p style="color:#334155;font-size:1rem;line-height:1.6;">
              AquÃ­ tienes tu plan de ataque para aprobar el examen a la primera:
            </p>
            <ul style="color:#475569;line-height:1.8;">
              <li>ðŸŽ¯ Haz un <strong>test aleatorio</strong> para conocer tu nivel</li>
              <li>ðŸ“Š Revisa el <strong>DiagnÃ³stico Inteligente</strong> tras cada sesiÃ³n</li>
              <li>ðŸ’€ Prueba el <strong>Modo Supervivencia</strong> cuando te sientas listo</li>
            </ul>
            <div style="text-align:center;margin:2rem 0;">
              <a href="https://simuladorper.pro" style="background:#1e40af;color:white;padding:0.875rem 2rem;border-radius:9999px;font-weight:700;text-decoration:none;font-size:1rem;">
                Empezar a Entrenar â†’
              </a>
            </div>
            <p style="color:#94a3b8;font-size:0.8rem;text-align:center;">
              Simulador PER Nacional Pro Â· <a href="https://simuladorper.pro" style="color:#3b82f6;">simuladorper.pro</a>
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
        to:      userEmail,
        subject: "âš“ Â¡Bienvenido al Simulador PER Nacional Pro!",
        html,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      console.error("Error Resend:", data);
      return new Response(JSON.stringify({ error: data }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }

    return new Response(JSON.stringify({ sent: true, id: data.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });

  } catch (err) {
    console.error("Error send-welcome-email:", err);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
