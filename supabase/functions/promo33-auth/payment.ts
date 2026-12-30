/**
 * Pagamento da Promo33: o pedido nasce no servidor, ligado ao e-mail do cliente,
 * e o acesso só é liberado quando a InfiniPay confirma aquele pedido. Cada
 * pedido libera 30 dias uma única vez.
 */
const HANDLE = "paguemro";
const API = "https://api.checkout.infinitepay.io";
export const PROMO33_PRICE_CENTS = 3300;
const PREFIX = "PROMO33";
const RECENT_MS = 3 * 24 * 60 * 60 * 1000;
const REDIRECT_URL = "https://maisresultadosonline.com.br/promo33/obrigado";

interface PaymentProof {
  order_nsu?: unknown;
  transaction_nsu?: unknown;
  slug?: unknown;
}

/** Pagamento aceito: confirmado e com o valor cheio da assinatura. */
export function isPaidInFull(check: { paid?: unknown; amount?: unknown; paid_amount?: unknown } | null): boolean {
  if (check?.paid !== true) return false;
  return Math.max(Number(check.amount) || 0, Number(check.paid_amount) || 0) >= PROMO33_PRICE_CENTS;
}

async function post(path: string, payload: unknown): Promise<any | null> {
  try {
    const response = await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok ? await response.json() : null;
  } catch (error) {
    console.error(`[promo33-auth] InfiniPay ${path}:`, error);
    return null;
  }
}

export async function createPromo33Checkout(supabase: any, email: string): Promise<string | null> {
  const orderNsu = `${PREFIX}${crypto.randomUUID().replace(/-/g, "").toUpperCase()}`;
  const items = [{ description: "MRO PROMO33 MENSAL", quantity: 1, price: PROMO33_PRICE_CENTS }];
  const data = await post("/links", {
    handle: HANDLE,
    items,
    itens: items,
    order_nsu: orderNsu,
    redirect_url: REDIRECT_URL,
    customer: { email },
  });
  const link = data?.checkout_url || data?.link || data?.url;
  if (!link) return null;
  const { error } = await supabase.from("payment_orders").insert({
    email,
    nsu_order: orderNsu,
    amount: PROMO33_PRICE_CENTS / 100,
    status: "pending",
    infinitepay_link: link,
  });
  if (error) {
    console.error("[promo33-auth] pedido não salvo:", error);
    return null;
  }
  return link;
}

/** Devolve o cliente ativado, ou null quando nenhum pedido dele está pago. */
export async function activatePaidPromo33(supabase: any, email: string, proof: PaymentProof): Promise<any | null> {
  const informed = typeof proof.order_nsu === "string" && proof.order_nsu.startsWith(PREFIX) ? proof.order_nsu : null;
  let query = supabase
    .from("payment_orders")
    .select("id, nsu_order, status")
    .eq("email", email)
    .like("nsu_order", `${PREFIX}%`)
    .neq("status", "completed");
  query = informed
    ? query.eq("nsu_order", informed)
    : query.gte("created_at", new Date(Date.now() - RECENT_MS).toISOString());
  const { data: orders } = await query.order("created_at", { ascending: false }).limit(3);

  for (const order of orders || []) {
    const check = await post("/payment_check", {
      handle: HANDLE,
      order_nsu: order.nsu_order,
      ...(informed && typeof proof.transaction_nsu === "string" ? { transaction_nsu: proof.transaction_nsu } : {}),
      ...(informed && typeof proof.slug === "string" ? { slug: proof.slug } : {}),
    });
    if (!isPaidInFull(check)) continue;

    // Reserva o pedido antes de liberar: duas chamadas juntas não somam 60 dias.
    const { data: claimed } = await supabase
      .from("payment_orders")
      .update({ status: "completed", paid_at: new Date().toISOString(), verified_at: new Date().toISOString() })
      .eq("id", order.id)
      .neq("status", "completed")
      .select("id");
    if (!claimed?.length) continue;

    const end = new Date();
    end.setDate(end.getDate() + 30);
    const { data: user, error } = await supabase
      .from("promo33_users")
      .update({
        subscription_status: "active",
        subscription_start: new Date().toISOString(),
        subscription_end: end.toISOString(),
      })
      .eq("email", email)
      .select()
      .single();
    if (error) {
      await supabase.from("payment_orders").update({ status: "paid" }).eq("id", order.id);
      throw error;
    }
    return user;
  }
  return null;
}
