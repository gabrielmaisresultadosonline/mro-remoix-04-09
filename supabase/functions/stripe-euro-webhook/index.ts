import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { fulfillEuroOrder } from "../_shared/euro-fulfillment.ts";
import { resolveEuroPlan } from "../_shared/euro-plans.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, stripe-signature",
};

const log = (step: string, details?: unknown) => {
  console.log(`[${new Date().toISOString()}] [STRIPE-EURO-WEBHOOK] ${step}${details ? ` - ${JSON.stringify(details)}` : ""}`);
};

const json = (payload: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!stripeKey || !supabaseUrl || !supabaseServiceKey) {
      log("Missing required env vars");
      return json({ error: "Server configuration incomplete" }, 500);
    }

    const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
    const supabase = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } });

    const rawBody = await req.text();
    const signature = req.headers.get("stripe-signature");
    const webhookSecret = Deno.env.get("STRIPE_EURO_WEBHOOK_SECRET") || Deno.env.get("STRIPE_WEBHOOK_SECRET");

    let eventType = "";
    let sessionId: string | null = null;
    let verifiedSession: Stripe.Checkout.Session | null = null;

    if (webhookSecret) {
      if (!signature) {
        log("Missing Stripe-Signature header");
        return json({ error: "Missing Stripe-Signature" }, 400);
      }
      const event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret);
      eventType = event.type;
      if (eventType === "checkout.session.completed" || eventType === "checkout.session.async_payment_succeeded") {
        const sess = event.data.object as Stripe.Checkout.Session;
        sessionId = sess.id;
        verifiedSession = sess;
      }
    } else {
      // Sem STRIPE_WEBHOOK_SECRET configurado: nunca confiamos no corpo; buscamos a sessão direto na API Stripe.
      const parsed = JSON.parse(rawBody || "{}");
      eventType = String(parsed?.type || "");
      if (eventType === "checkout.session.completed" || eventType === "checkout.session.async_payment_succeeded") {
        sessionId = typeof parsed?.data?.object?.id === "string" ? parsed.data.object.id : null;
        if (sessionId) {
          verifiedSession = await stripe.checkout.sessions.retrieve(sessionId);
        }
      }
    }

    if (!sessionId || !verifiedSession) {
      log("Ignored Stripe event", { eventType });
      return json({ received: true, ignored: true, eventType });
    }

    if (verifiedSession.payment_status !== "paid") {
      log("Session not paid yet", { sessionId, payment_status: verifiedSession.payment_status });
      return json({ received: true, status: verifiedSession.payment_status });
    }

    // Localiza pedido em mro_euro_orders pelo stripe_session_id
    let { data: order } = await supabase
      .from("mro_euro_orders")
      .select("*")
      .eq("stripe_session_id", sessionId)
      .maybeSingle();

    // Se veio do checkout Euro mas ainda não tem linha (ex.: falha transitória no insert), cria a partir da metadata verificada
    if (!order && verifiedSession.metadata?.product === "mro_instagram_euro") {
      const meta = verifiedSession.metadata;
      const plan = resolveEuroPlan(meta.plan_type);
      const email = (meta.email || verifiedSession.customer_details?.email || "").toLowerCase().trim();
      const username = (meta.username || "").toLowerCase().trim();
      if (email && username) {
        const { data: createdOrder } = await supabase
          .from("mro_euro_orders")
          .insert({
            email,
            username,
            phone: meta.phone || null,
            plan_type: plan.planType,
            amount: verifiedSession.amount_total ? verifiedSession.amount_total / 100 : plan.price,
            status: "pending",
            stripe_session_id: sessionId,
          })
          .select()
          .single();
        order = createdOrder;
      }
    }

    if (!order) {
      log("Not an Euro order, ignoring", { sessionId });
      return json({ received: true, ignored: true, reason: "order_not_found" });
    }

    const result = await fulfillEuroOrder(supabase, order, {
      paymentIntentId: typeof verifiedSession.payment_intent === "string" ? verifiedSession.payment_intent : null,
      notes: `Webhook Stripe (${eventType}) - Session: ${sessionId}`,
    });

    log("Euro order fulfilled via webhook", { orderId: order.id, username: order.username, ...result });
    return json({ received: true, order_id: order.id, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log("ERROR", { message });
    return json({ error: message }, 400);
  }
});