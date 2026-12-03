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