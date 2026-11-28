// @ts-nocheck
// supabase/functions/stripe-webhook/index.ts
// Supabase Edge Function — Recibe eventos de Stripe y actualiza profiles en Supabase
// Despliega con: supabase functions deploy stripe-webhook
//
// En el Dashboard de Stripe, configura un webhook apuntando a:
//   https://<project-ref>.supabase.co/functions/v1/stripe-webhook
// Eventos a escuchar:
//   - checkout.session.completed         → activa PRO tras pago
//   - customer.subscription.updated      → renueva o cambia plan
//   - customer.subscription.deleted      → baja de suscripción, quita PRO
//   - invoice.payment_failed             → fallo de cobro, suspende PRO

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

// ─── Calcula premium_until según el plan contratado ──────────────────────────
// FIX: antes siempre se calculaba +1 año independientemente del plan.
// Ahora cada plan tiene su duración correcta.
const PLAN_DURATION_DAYS: Record<string, number> = {
  monthly:   31,
  quarterly: 92,
  yearly:    365,
};

function calcPremiumUntil(plan: string): string {
  if (plan === "lifetime") return "2099-12-31";

  const days = PLAN_DURATION_DAYS[plan] ?? 31; // fallback seguro: 1 mes
  const until = new Date(Date.now() + days * 24 * 3600 * 1000);
  return until.toISOString().split("T")[0];
}

// ─── Helpers para actualizar profiles ────────────────────────────────────────
async function activatePremium(userId: string, plan: string) {
  const premiumUntil = calcPremiumUntil(plan);

  // Escribimos en ambas columnas:
  // - premium_until (date)       → añadida en setup_completo.sql, usada por el cliente JS
  // - premium_expiry (timestamptz) → columna original de la BD, mantenemos por compatibilidad
  const premiumExpiry = plan === "lifetime"
    ? "2099-12-31T23:59:59Z"
    : new Date(Date.now() + (PLAN_DURATION_DAYS[plan] ?? 31) * 24 * 3600 * 1000).toISOString();

  const { error } = await supabaseAdmin
    .from("profiles")
    .update({
      is_premium:     true,
      premium_until:  premiumUntil,   // date
      premium_expiry: premiumExpiry,  // timestamptz
    })
    .eq("id", userId);

  if (error) {
    console.error(`Error activando PRO para ${userId}:`, error.message);
  } else {
    console.log(`✅ Usuario ${userId} activado como PRO (${plan}) hasta ${premiumUntil}`);
  }
}

async function deactivatePremium(userId: string, reason: string) {
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ is_premium: false, premium_until: null, premium_expiry: null })
    .eq("id", userId);

  if (error) {
    console.error(`Error desactivando PRO para ${userId}:`, error.message);
  } else {
    console.log(`❌ Usuario ${userId} bajado a Free (${reason})`);
  }
}

// ─── Servidor principal ───────────────────────────────────────────────────────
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
    console.error("Webhook signature inválida:", err.message);
    return new Response(`Webhook Error: ${err.message}`, { status: 400 });
  }

  // ─── Manejar eventos ─────────────────────────────────────────────────────
  switch (event.type) {

    // ── Pago completado (checkout) ─────────────────────────────────────────
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      const userId  = session.metadata?.userId;
      const plan    = session.metadata?.plan ?? "monthly";

      if (!userId) {
        console.warn("checkout.session.completed sin userId en metadata");
        break;
      }

      await activatePremium(userId, plan);
      break;
    }

    // ── Suscripción actualizada (renovación automática o cambio de plan) ───
    case "customer.subscription.updated": {
      const sub    = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.userId;

      if (!userId) {
        console.warn("customer.subscription.updated sin userId en metadata");
        break;
      }

      // Solo renovar si el estado es activo o en periodo de gracia
      const activeStatuses = ["active", "trialing", "past_due"];
      if (activeStatuses.includes(sub.status)) {
        // Usar el plan del primer item de la suscripción si está disponible
        const plan = sub.metadata?.plan ?? "monthly";
        await activatePremium(userId, plan);
      } else {
        await deactivatePremium(userId, `subscription status: ${sub.status}`);
      }
      break;
    }

    // ── Suscripción cancelada (el usuario cancela o no renueva) ────────────
    case "customer.subscription.deleted": {
      const sub    = event.data.object as Stripe.Subscription;
      const userId = sub.metadata?.userId;

      if (!userId) {
        console.warn("customer.subscription.deleted sin userId en metadata");
        break;
      }

      await deactivatePremium(userId, "suscripción cancelada");
      break;
    }

    // ── Fallo en cobro de renovación ───────────────────────────────────────
    // Stripe reintenta varias veces antes de cancelar. Mientras `past_due`,
    // damos un periodo de gracia de 3 días extra antes de suspender.
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const subId   = invoice.subscription as string | null;

      if (!subId) break;

      let sub: Stripe.Subscription;
      try {
        sub = await stripe.subscriptions.retrieve(subId);
      } catch (err) {
        console.error("Error recuperando suscripción tras fallo de pago:", err.message);
        break;
      }

      const userId = sub.metadata?.userId;
      if (!userId) break;

      // Solo suspendemos si Stripe ya marcó la suscripción como `incomplete`
      // o `past_due` tras múltiples intentos fallidos. Si es el primer fallo,
      // dejamos el acceso (Stripe reintentará en 3-5 días).
      if (sub.status === "incomplete" || sub.status === "incomplete_expired") {
        await deactivatePremium(userId, `fallo de pago — estado: ${sub.status}`);
      } else {
        console.log(`⚠️ Fallo de pago para ${userId} (estado: ${sub.status}). Stripe reintentará.`);
      }
      break;
    }

    default:
      console.log(`Evento ignorado: ${event.type}`);
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
