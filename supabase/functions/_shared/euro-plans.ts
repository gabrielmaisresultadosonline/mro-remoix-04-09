// Planos oficiais da página /instagram-nova-euro compartilhados entre página, checkout Stripe, verificação e admin.

export type EuroPlanKey = "monthly" | "pro" | "agencia";
export type EuroOrderPlanType = "monthly" | "annual" | "agencia_vitalicio";

export interface EuroPlan {
  key: EuroPlanKey;
  planType: EuroOrderPlanType;
  name: string;
  cardTitle: string;
  stripeName: string;
  price: number;
  currency: "eur" | "gbp";
  symbol: "€" | "£";
  currencyNameEs: string;
  accounts: number;
  days: number;
  lifetime: boolean;
  accessType: "monthly" | "annual" | "lifetime";
  billingLabelEs: string;
  accessLabelEs: string;
  priceSuffixEs?: string;
  recommended?: boolean;
}

export const EURO_PLANS: Record<EuroPlanKey, EuroPlan> = {
  monthly: {
    key: "monthly",
    planType: "monthly",
    name: "Mensual",
    cardTitle: "Plan Mensual",
    stripeName: "MRO Plan Mensual (1 cuenta)",
    price: 97,
    currency: "eur",
    symbol: "€",
    currencyNameEs: "Euros",
    accounts: 1,
    days: 30,
    lifetime: false,
    accessType: "monthly",
    billingLabelEs: "Pago mensual vía Stripe",
    accessLabelEs: "Acceso por 30 días",
    priceSuffixEs: "/mes",
  },
  pro: {
    key: "pro",
    planType: "annual",
    name: "Pro",
    cardTitle: "Plan Pro Anual",
    stripeName: "MRO Plan Pro Anual",
    price: 397,
    currency: "gbp",
    symbol: "£",
    currencyNameEs: "Libras",
    accounts: 4,
    days: 365,
    lifetime: false,
    accessType: "annual",
    billingLabelEs: "Pago único vía Stripe",
    accessLabelEs: "Acceso por 1 año",
    recommended: true,
  },
  agencia: {
    key: "agencia",
    planType: "agencia_vitalicio",
    name: "Agencia",
    cardTitle: "Plan Agencia Vitalicio",
    stripeName: "MRO Plan Agencia Vitalicio",
    price: 997,
    currency: "gbp",
    symbol: "£",
    currencyNameEs: "Libras",
    accounts: 10,
    days: 999999,
    lifetime: true,
    accessType: "lifetime",
    billingLabelEs: "Pago único vía Stripe",
    accessLabelEs: "Acceso de por vida",
  },
};

export const EURO_PLAN_ORDER: readonly EuroPlanKey[] = ["monthly", "pro", "agencia"] as const;

export function resolveEuroPlan(planType?: string | null): EuroPlan {
  const normalized = String(planType || "").trim().toLowerCase();
  if (normalized === "monthly" || normalized === "mensual" || normalized === "mensal") {
    return EURO_PLANS.monthly;
  }
  if (normalized.startsWith("agenc") || normalized === "lifetime" || normalized === "vitalicio") {
    return EURO_PLANS.agencia;
  }
  return EURO_PLANS.pro;
}

export const EURO_SOURCE = "instagram_nova_euro";
export const EURO_ORDER_PREFIX = "euro_";

/** ID determinístico para deduplicar o evento Purchase entre navegador (fbq) e servidor (Meta CAPI). */
export function euroOrderEventId(orderId: string): string {
  const clean = String(orderId || "").replace(/^euro_/, "").trim();
  return `euro_${clean}`;
}

export function extractEuroOrderId(orderId?: string | null): string | null {
  if (!orderId) return null;
  const trimmed = String(orderId).trim();
  if (!trimmed.startsWith(EURO_ORDER_PREFIX)) return null;
  const raw = trimmed.slice(EURO_ORDER_PREFIX.length);
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw) ? raw : null;
}

export function mapEuroOrderForAdmin(row: Record<string, any>): Record<string, unknown> {
  const plan = resolveEuroPlan(row.plan_type);
  const createdMs = row.created_at ? new Date(row.created_at).getTime() : Date.now();
  const sessionSuffix = typeof row.stripe_session_id === "string" && row.stripe_session_id
    ? row.stripe_session_id.slice(-10)
    : String(row.id || "").slice(0, 8);
  return {
    id: `${EURO_ORDER_PREFIX}${row.id}`,
    euro_order_id: row.id,
    email: row.email,
    username: row.username,
    phone: row.phone ?? null,
    plan_type: plan.planType,
    amount: Number(row.amount) || plan.price,
    currency: plan.currency,
    currency_symbol: plan.symbol,
    status: row.status,
    nsu_order: `EURO-${sessionSuffix}`,
    stripe_session_id: row.stripe_session_id ?? null,
    infinitepay_link: null,
    api_created: !!row.api_created,
    email_sent: !!row.email_sent,
    whatsapp_sent: null,
    paid_at: row.paid_at ?? null,
    completed_at: row.completed_at ?? null,
    expired_at: new Date(createdMs + 30 * 60 * 1000).toISOString(),
    created_at: row.created_at,
    updated_at: row.updated_at ?? row.created_at,
    source: EURO_SOURCE,
  };
}