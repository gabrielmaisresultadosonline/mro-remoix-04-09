import { EURO_SOURCE, euroOrderEventId, resolveEuroPlan } from "./euro-plans.ts";

const PIXEL_ID = "569414052132145";

export async function sha256Hex(value: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Envia Purchase server-side via Meta Conversions API com moeda real (EUR/GBP) e event_id deduplicável. */
export async function sendEuroMetaPurchaseEvent(params: {
  orderId: string;
  email: string;
  phone?: string | null;
  value: number;
  currency: "eur" | "gbp";
  contentName: string;
  sourceUrl?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  try {
    const accessToken = Deno.env.get("META_CONVERSIONS_API_TOKEN");
    if (!accessToken) {
      console.log("[EURO-META-CAPI] META_CONVERSIONS_API_TOKEN não configurado, pulando Purchase");
      return { sent: false, reason: "missing_token" };
    }

    const userData: Record<string, unknown> = {};
    if (params.email) {
      userData.em = [await sha256Hex(params.email.toLowerCase().trim())];
    }
    const cleanPhone = params.phone ? params.phone.replace(/\D/g, "") : "";
    if (cleanPhone) {
      userData.ph = [await sha256Hex(cleanPhone)];
    }

    const eventId = euroOrderEventId(params.orderId);
    const payload = {
      data: [{
        event_name: "Purchase",
        event_id: eventId,
        event_time: Math.floor(Date.now() / 1000),
        action_source: "website",
        event_source_url: params.sourceUrl || "https://maisresultadosonline.com.br/instagram-nova-euro",
        user_data: userData,
        custom_data: {
          currency: params.currency.toUpperCase(),
          value: Number(params.value) || 0,
          content_name: params.contentName,
        },
      }],
    };

    const resp = await fetch(
      `https://graph.facebook.com/v18.0/${PIXEL_ID}/events?access_token=${accessToken}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) },
    );
    const result = await resp.json().catch(() => ({}));
    console.log("[EURO-META-CAPI] Purchase enviado", {
      orderId: params.orderId,
      eventId,
      currency: params.currency.toUpperCase(),
      value: params.value,
      ok: resp.ok,
      result,
    });
    return { sent: resp.ok };
  } catch (err) {
    console.error("[EURO-META-CAPI] Erro (não bloqueante):", err);
    return { sent: false, reason: String(err) };
  }
}

/** Cria/atualiza o acesso na API interna MRO (mro_tool_users) — mesmo fluxo da /ferramentamropromo. */
export async function provisionMroToolUser(
  supabase: any,
  username: string,
  email: string | null,
  planType?: string | null,
): Promise<boolean> {
  const plan = resolveEuroPlan(planType);
  const u = username.trim().toLowerCase();
  const { data: existing } = await supabase
    .from("mro_tool_users")
    .select("id, plan_accounts")
    .eq("username", u)
    .maybeSingle();

  const payload: Record<string, unknown> = {
    username: u,
    email: email ? email.trim().toLowerCase() : null,
    password_hash: await sha256Hex(u),
    password_plain: u,
    plan_accounts: Math.max(plan.accounts, Number(existing?.plan_accounts) || 0),
    expiration_days: plan.days,
    expires_at: plan.lifetime ? null : new Date(Date.now() + plan.days * 86400000).toISOString(),
    expired_email_sent_at: null,
    is_active: true,
    source: EURO_SOURCE,
  };

  const { error } = existing
    ? await supabase.from("mro_tool_users").update(payload).eq("id", existing.id)
    : await supabase.from("mro_tool_users").insert(payload);
  if (error) {
    console.error("[euro-fulfillment] mro_tool_users error:", error.message);
    return false;
  }
  return true;
}

/**
 * Finaliza de forma idempotente um pedido Euro confirmado (webhook Stripe, retorno do checkout ou aprovação manual):
 * marca pago, cria acesso MRO, registra em created_accesses e dispara Meta CAPI Purchase.
 */
export async function fulfillEuroOrder(
  supabase: any,
  order: Record<string, any>,
  options: { paymentIntentId?: string | null; notes: string; sourceUrl?: string },
): Promise<{ status: "completed" | "paid"; alreadyCompleted: boolean; apiCreated: boolean; metaSent: boolean }> {
  if (order.status === "completed" && order.api_created) {
    return { status: "completed", alreadyCompleted: true, apiCreated: true, metaSent: false };
  }

  const plan = resolveEuroPlan(order.plan_type);
  const now = new Date().toISOString();

  const paidUpdate: Record<string, unknown> = {
    status: "paid",
    paid_at: order.paid_at || now,
  };
  if (options.paymentIntentId) {
    paidUpdate.stripe_payment_intent = options.paymentIntentId;
  }
  await supabase.from("mro_euro_orders").update(paidUpdate).eq("id", order.id);

  const created = await provisionMroToolUser(supabase, order.username, order.email, order.plan_type);
  if (!created) {
    return { status: "paid", alreadyCompleted: false, apiCreated: false, metaSent: false };
  }

  await supabase
    .from("mro_euro_orders")
    .update({
      status: "completed",
      completed_at: new Date().toISOString(),
      api_created: true,
    })
    .eq("id", order.id);

  await supabase.from("created_accesses").insert({
    customer_email: order.email,
    customer_name: order.username,
    username: order.username,
    password: order.username,
    service_type: "mro_instagram_euro",
    access_type: plan.accessType,
    days_access: plan.days,
    expiration_date: plan.lifetime ? null : new Date(Date.now() + plan.days * 86400000).toISOString(),
    api_created: true,
    notes: options.notes,
  });

  const metaRes = await sendEuroMetaPurchaseEvent({
    orderId: order.id,
    email: order.email,
    phone: order.phone,
    value: Number(order.amount) || plan.price,
    currency: plan.currency,
    contentName: `${plan.stripeName} - ${order.username}`,
    sourceUrl: options.sourceUrl,
  });

  return { status: "completed", alreadyCompleted: false, apiCreated: true, metaSent: metaRes.sent };
}