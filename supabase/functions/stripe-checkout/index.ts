// @ts-nocheck
// supabase/functions/stripe-checkout/index.ts
// Supabase Edge Function — Crea una sesión de pago de Stripe
// Despliega con: supabase functions deploy stripe-checkout
//
// Secrets necesarios en Supabase Dashboard › Edge Functions › Secrets:
//   STRIPE_SECRET_KEY       → sk_test_... / sk_live_...
//   STRIPE_PRICE_MONTHLY    → price_xxx  (1 mes,     7.99€)
//   STRIPE_PRICE_QUARTERLY  → price_xxx  (3 meses,  15.00€)
//   STRIPE_PRICE_YEARLY     → price_xxx  (1 año,    50.00€)
//   STRIPE_PRICE_LIFETIME   → price_xxx  (vitalicio, 75.00€ pago único)
//   APP_URL                 → https://tu-dominio.com
//   SUPABASE_URL            → (inyectado automáticamente por Supabase)
//   SUPABASE_SERVICE_ROLE_KEY → (inyectado automáticamente por Supabase)

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.11.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2024-06-20",
});

// Admin client para verificar estado PRO antes de crear sesión
const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Mapa plan → Price ID en Stripe
const PRICE_MAP: Record<string, string | undefined> = {
  monthly:   Deno.env.get("STRIPE_PRICE_MONTHLY"),
  quarterly: Deno.env.get("STRIPE_PRICE_QUARTERLY"),
  yearly:    Deno.env.get("STRIPE_PRICE_YEARLY"),
  lifetime:  Deno.env.get("STRIPE_PRICE_LIFETIME"),
};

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

    // FIX: Verificar que el usuario no tiene ya PRO activo antes de cobrarle
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("is_premium, premium_until")
      .eq("id", userId)
      .maybeSingle();

    if (profile?.is_premium) {
      const until = profile.premium_until ?? "desconocida";
      return new Response(
        JSON.stringify({ error: `Ya tienes una suscripción PRO activa hasta ${until}. No es necesario volver a suscribirte.` }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const priceId = PRICE_MAP[plan];
    if (!priceId) {
      return new Response(
        JSON.stringify({ error: `Plan desconocido: ${plan}` }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const appUrl = Deno.env.get("APP_URL") ?? "https://nauticarecreoespana.es";

    // Detectar automáticamente si el precio es recurrente o pago único
    const stripePrice  = await stripe.prices.retrieve(priceId);
    const checkoutMode = stripePrice.type === "recurring" ? "subscription" : "payment";

    const session = await stripe.checkout.sessions.create({
      mode: checkoutMode,
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: userEmail,
      success_url: `${appUrl}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${appUrl}?payment=cancelled`,
      metadata:    { userId, plan },
      locale:      "es",
      // Para suscripciones: propagar userId al objeto Subscription para que
      // el webhook pueda identificar al usuario en renovaciones y cancelaciones
      ...(checkoutMode === "subscription" && {
        subscription_data: { metadata: { userId, plan } }
      }),
    });

    return new Response(
      JSON.stringify({ url: session.url }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("Error creando sesión Stripe:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
