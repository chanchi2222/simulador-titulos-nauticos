// @ts-nocheck
// supabase/functions/stripe-webhook/index.ts
// Supabase Edge Function â€” Recibe eventos de Stripe y actualiza is_premium en Supabase
// Despliega con: supabase functions deploy stripe-webhook
//
// En el Dashboard de Stripe, configura un webhook apuntando a:
//   https://<project-ref>.supabase.co/functions/v1/stripe-webhook
// Eventos a escuchar:
//   - checkout.session.completed
//   - customer.subscription.deleted  (baja de suscripciÃ³n)

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.11.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2024-06-20",
});

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
);

serve(async (req) => {
  const body      = await req.text();
  const signature = req.headers.get("stripe-signature") ?? "";

  let event: Stripe.Event;

  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? ""
    );
  } catch (err) {
    console.error("Webhook signature invÃ¡lida:", err.message);
    return new Response(`Webhook Error: ${err.message}`, { status: 400 });
  }

  // â”€â”€â”€ Manejar eventos â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  switch (event.type) {

    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId  = session.metadata?.userId;
      const plan    = session.metadata?.plan;

      if (userId) {
        const isPremium    = true;
        const premiumUntil = plan === "life"
          ? "2099-12-31" // Vitalicio
          : new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().split("T")[0]; // 1 aÃ±o

        await supabaseAdmin
          .from("profiles")
          .update({ is_premium: isPremium, premium_until: premiumUntil })
          .eq("id", userId);

        console.log(`âœ… Usuario ${userId} activado como PRO hasta ${premiumUntil}`);
      }
      break;
    }

    case "customer.subscription.deleted": {
      // Si cancela la suscripciÃ³n anual, quitamos el PRO
      const sub    = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.userId;

      if (userId) {
        await supabaseAdmin
          .from("profiles")
          .update({ is_premium: false })
          .eq("id", userId);

        console.log(`âŒ Usuario ${userId} bajado a Free (suscripciÃ³n cancelada)`);
      }
      break;
    }

    default:
      console.log(`Evento ignorado: ${event.type}`);
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" }
  });
});
