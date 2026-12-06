// @ts-nocheck
// supabase/functions/stripe-checkout/index.ts
// Supabase Edge Function — Crea una sesión de pago de Stripe
//
// SECURITY FIXES applied:
//   1. Identity derived from verified JWT (Authorization header), not from client body.
//      The client no longer sends userId; the server extracts it from the token.
//   2. CORS restricted to APP_URL — no wildcard origin in production.
//   3. userId from body is ignored; only the authenticated user can create a checkout.

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@14.11.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "", {
  httpClient: Stripe.createFetchHttpClient(),
  apiVersion: "2024-06-20",
});

// Admin client — used only for reads/writes that need to bypass RLS (e.g. checking premium status).
const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
);

// ── CORS ────────────────────────────────────────────────────────────────────
// Restrict to the app domain in production. Fall back to * only if APP_URL is unset.
const APP_URL = Deno.env.get("APP_URL") ?? "https://nauticarecreoespana.es";

function corsHeaders(origin: string | null): Record<string, string> {
  // Allow the known app origin and localhost for development.
  const allowed = [APP_URL, "http://localhost:5173", "http://127.0.0.1:5173"];
  const allowedOrigin = origin && allowed.includes(origin) ? origin : APP_URL;
  return {
    "Access-Control-Allow-Origin":  allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
}

// ── Mapa plan → Price ID ─────────────────────────────────────────────────────
const PRICE_MAP: Record<string, string | undefined> = {
  monthly:   Deno.env.get("STRIPE_PRICE_MONTHLY"),
  quarterly: Deno.env.get("STRIPE_PRICE_QUARTERLY"),
  yearly:    Deno.env.get("STRIPE_PRICE_YEARLY"),
  lifetime:  Deno.env.get("STRIPE_PRICE_LIFETIME"),
};

// ── Helper: extract authenticated user from JWT ──────────────────────────────
async function getAuthenticatedUser(req: Request): Promise<{ id: string; email: string } | null> {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return null;

  const token = authHeader.slice(7);

  // Create a per-request client that respects the user's JWT.
  const supabaseUser = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  );

  const { data: { user }, error } = await supabaseUser.auth.getUser();
  if (error || !user) return null;

  return { id: user.id, email: user.email ?? "" };
}

// ── Main handler ─────────────────────────────────────────────────────────────
serve(async (req) => {
  const origin = req.headers.get("Origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  try {
    // ── 1. Authenticate: derive identity from token, not from body ──────────
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return new Response(
        JSON.stringify({ error: "No autenticado. Inicia sesión para continuar." }),
        { status: 401, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    // ── 2. Read plan from body (only non-sensitive field we accept) ──────────
    const body = await req.json().catch(() => ({}));
    const { plan } = body;

    if (!plan) {
      return new Response(
        JSON.stringify({ error: "El campo 'plan' es obligatorio." }),
        { status: 400, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    // ── 3. Guard: reject if already PRO ─────────────────────────────────────
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("is_premium, premium_until")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.is_premium) {
      const until = profile.premium_until ?? "fecha desconocida";
      return new Response(
        JSON.stringify({ error: `Ya tienes una suscripción PRO activa hasta ${until}.` }),
        { status: 409, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    // ── 4. Validate plan ─────────────────────────────────────────────────────
    const priceId = PRICE_MAP[plan];
    if (!priceId) {
      return new Response(
        JSON.stringify({ error: `Plan desconocido: ${plan}` }),
        { status: 400, headers: { ...headers, "Content-Type": "application/json" } }
      );
    }

    // ── 5. Create Stripe Checkout session ────────────────────────────────────
    const stripePrice  = await stripe.prices.retrieve(priceId);
    const checkoutMode = stripePrice.type === "recurring" ? "subscription" : "payment";

    const session = await stripe.checkout.sessions.create({
      mode: checkoutMode,
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: user.email,
      success_url: `${APP_URL}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:  `${APP_URL}?payment=cancelled`,
      metadata:    { userId: user.id, plan },
      locale:      "es",
      ...(checkoutMode === "subscription" && {
        subscription_data: { metadata: { userId: user.id, plan } }
      }),
    });

    return new Response(
      JSON.stringify({ url: session.url }),
      { status: 200, headers: { ...headers, "Content-Type": "application/json" } }
    );

  } catch (err) {
    console.error("Error creando sesión Stripe:", err);
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...headers, "Content-Type": "application/json" } }
    );
  }
});
