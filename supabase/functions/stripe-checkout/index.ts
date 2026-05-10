// @ts-nocheck
// supabase/functions/stripe-checkout/index.ts
// Supabase Edge Function â€” Crea una sesiÃ³n de pago de Stripe
// Despliega con: supabase functions deploy stripe-checkout

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.11.0?target=deno";

// â”€â”€â”€ Secrets en Supabase Dashboard â€º Edge Functions â€º Secrets â”€â”€â”€â”€
// STRIPE_SECRET_KEY       â†’ sk_test_... / sk_live_...
// STRIPE_PRICE_MONTHLY    â†’ price_xxx  (1 mes, 7.99â‚¬)
// STRIPE_PRICE_QUARTERLY  â†’ price_xxx  (3 meses, 15.00â‚¬)
// STRIPE_PRICE_YEARLY     â†’ price_xxx  (1 aÃ±o, 50.00â‚¬)
// STRIPE_PRICE_LIFETIME   â†’ price_xxx  (vitalicio, 75.00â‚¬ pago Ãºnico)
// APP_URL                 â†’ https://tu-dominio.com

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2024-06-20",
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Mapa plan â†’ Price ID en Stripe
const PRICE_MAP: Record<string, string | undefined> = {
  monthly:   Deno.env.get("STRIPE_PRICE_MONTHLY"),
  quarterly: Deno.env.get("STRIPE_PRICE_QUARTERLY"),
  yearly:    Deno.env.get("STRIPE_PRICE_YEARLY"),
  lifetime:  Deno.env.get("STRIPE_PRICE_LIFETIME"),
};

// El plan vitalicio usa "payment" (Ãºnico). Los demÃ¡s usan "subscription".
const LIFETIME_PLANS = ["lifetime"];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { plan, userEmail, userId } = await req.json();

    if (!plan || !userId) {
      return new Response(
        JSON.stringify({ error: "plan y userId son obligatorios" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const priceId = PRICE_MAP[plan];
    if (!priceId) {
      return new Response(
        JSON.stringify({ error: `Plan desconocido: ${plan}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const appUrl  = Deno.env.get("APP_URL") ?? "https://simuladorper.pro";
    
    // Obtenemos el precio de Stripe para saber automáticamente si es recurrente o de pago único
    const stripePrice = await stripe.prices.retrieve(priceId);
    const checkoutMode = stripePrice.type === "recurring" ? "subscription" : "payment";

    const session = await stripe.checkout.sessions.create({
      mode: checkoutMode,
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: userEmail,
      success_url: `${appUrl}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${appUrl}?payment=cancelled`,
      metadata:    { userId, plan },
      locale:      "es",
    });

    return new Response(
      JSON.stringify({ url: session.url }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("Error creando sesiÃ³n Stripe:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
