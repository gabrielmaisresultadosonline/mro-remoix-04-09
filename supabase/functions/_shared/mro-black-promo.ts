/**
 * Oferta Black Friday da /ferramentamropromo.
 *
 * Fonte única dos valores exibidos na página, do valor cobrado no checkout e
 * das contas iniciais criadas na Ferramenta MRO para quem compra por ela.
 * Os 5 testes mensais seguem o padrão de todos os usuários.
 */
export const MRO_BLACK_PROMO_SOURCE = "blackpromo";
export const MRO_BLACK_PROMO_LABEL = "BLACK PROMO";

export const MRO_BLACK_PROMO = {
  annual: { from: 397, price: 300, installments: 12, installment: 30, accounts: 3 },
  lifetime: { from: 1200, price: 1000, installments: 12, installment: 100, accounts: 10 },
} as const;

export type MroBlackPromoPlan = keyof typeof MRO_BLACK_PROMO;

/** Início da Black Friday: 28/11/2026 às 00:00 (horário de Brasília) = 03:00 UTC. */
export const MRO_BLACK_PROMO_START_MS = Date.UTC(2026, 10, 28, 3, 0, 0);

/** Fim da Black Friday: 30/11/2026 às 14:00 (horário de Brasília) = 17:00 UTC. */
export const MRO_BLACK_PROMO_END_MS = Date.UTC(2026, 10, 30, 17, 0, 0);

/**
 * Planos normais da /ferramentamropromo (parcelas com juros da operadora):
 * anual 1 conta, anual 4 contas, vitalício 12 contas e agência vitalício 20 contas.
 * A chave é o plan_type gravado no pedido.
 */
export const MRO_PROMO_REGULAR = {
  solo: { from: 247, price: 247, installments: 12, installment: 25, accounts: 1 },
  annual: { from: 397, price: 397, installments: 12, installment: 40, accounts: 4 },
  lifetime: { from: 1200, price: 1200, installments: 12, installment: 123.14, accounts: 12 },
  agencia: { from: 1997, price: 1997, installments: 12, installment: 204, accounts: 20 },
} as const;

export type MroPromoPlan = keyof typeof MRO_PROMO_REGULAR;

/** Planos à venda na página, na ordem exibida. O vitalício de R$1.200 saiu de venda; segue aqui só para pedidos já feitos. */
export const MRO_PROMO_PLAN_ORDER: MroPromoPlan[] = ["solo", "annual", "agencia"];

/** Tarja dos planos novos (admin de vendas e e-mail de entrega). */
export const MRO_PROMO_PLAN_TAGS: Partial<Record<MroPromoPlan, string>> = {
  solo: "ANUAL 1 CONTA",
  agencia: "AGÊNCIA VITALÍCIO",
};

export type MroPromoOffer = { from: number; price: number; installments: number; installment: number; accounts: number };

export function isBlackPromoActive(now: number = Date.now()): boolean {
  return now >= MRO_BLACK_PROMO_START_MS && now < MRO_BLACK_PROMO_END_MS;
}

// Limites exclusivos à meia-noite de Brasília, preservando o último dia completo.
export const MRO_YEAR_END_START_MS = Date.UTC(2026, 11, 1, 3);
export const MRO_NEW_YEAR_START_MS = Date.UTC(2027, 0, 1, 3);
export const MRO_SEASONAL_END_MS = Date.UTC(2027, 1, 1, 3);

export function seasonalPromo(now: number = Date.now()) {
  if (now >= MRO_YEAR_END_START_MS && now < MRO_NEW_YEAR_START_MS) {
    return { phase: 'december', title: 'Promoção de fim de ano', validity: 'Válido apenas no mês de dezembro de 2026 · até 31/12/2026', end: MRO_NEW_YEAR_START_MS };
  }
  if (now >= MRO_NEW_YEAR_START_MS && now < MRO_SEASONAL_END_MS) {
    return { phase: 'january', title: 'Promoção início de ano — Feliz 2027', validity: 'Válido apenas em janeiro · de 01/01/2027 a 31/01/2027', end: MRO_SEASONAL_END_MS };
  }
  return null;
}

/** Planos à venda agora: só anual e vitalício durante a Black Friday, os três atuais fora dela. */
export function promoPlansOnSale(now: number = Date.now()): MroPromoPlan[] {
  return isBlackPromoActive(now) ? ["annual", "lifetime"] : MRO_PROMO_PLAN_ORDER;
}

/** Oferta vigente, compartilhada com a página, o checkout e a criação da conta. */
export function currentPromoOffer(plan: MroPromoPlan, now: number = Date.now()): MroPromoOffer {
  if (isBlackPromoActive(now) && (plan === "annual" || plan === "lifetime")) return MRO_BLACK_PROMO[plan];
  return MRO_PROMO_REGULAR[plan];
}

export function isBlackPromoSource(source: unknown): boolean {
  return typeof source === "string" && source.trim().toLowerCase() === MRO_BLACK_PROMO_SOURCE;
}

/** Plano da página correspondente ao plan_type do pedido. */
export function blackPromoPlan(planType: unknown): MroPromoPlan | null {
  const p = String(planType || "").trim().toLowerCase();
  if (p === "solo") return "solo";
  if (p === "annual" || p === "anual") return "annual";
  if (p === "lifetime" || p === "vitalicio") return "lifetime";
  if (p === "agencia") return "agencia";
  return null;
}

/** Tarja do plano novo com a quantidade de contas, ou null nos planos antigos. */
export function promoPlanTag(planType: unknown): string | null {
  const plan = blackPromoPlan(planType);
  const tag = plan ? MRO_PROMO_PLAN_TAGS[plan] : undefined;
  if (!plan || !tag) return null;
  const accounts = MRO_PROMO_REGULAR[plan].accounts;
  return plan === "solo" ? tag : `${tag} · ${accounts} CONTAS`;
}

/** Contas iniciais de uma compra Black, ou null quando o plano não é Black. */
export function blackPromoAccounts(planType: unknown, now: number = Date.now()): number | null {
  const plan = blackPromoPlan(planType);
  return plan ? currentPromoOffer(plan, now).accounts : null;
}

/**
 * Páginas dos afiliados (/promo/:afiliado): vendem os mesmos planos normais da
 * /ferramentamropromo, com valor cobrado e contas definidos aqui no servidor.
 */
export const MRO_AFFILIATE_SOURCE = "afiliado";

export function isAffiliateSource(source: unknown): boolean {
  return typeof source === "string" && source.trim().toLowerCase() === MRO_AFFILIATE_SOURCE;
}

/** Pedidos cujo plano segue o catálogo da promo (página oficial ou afiliado). */
export function usesPromoCatalog(source: unknown): boolean {
  return isBlackPromoSource(source) || isAffiliateSource(source);
}

/** Comissão do afiliado por venda aprovada, em reais. */
export const MRO_AFFILIATE_COMMISSIONS = { solo: 47, anual: 97, vitalicio: 197, agencia: 397 } as const;
export type AffiliateSalePlan = keyof typeof MRO_AFFILIATE_COMMISSIONS;

export const MRO_AFFILIATE_PLAN_LABELS: Record<AffiliateSalePlan, string> = {
  solo: "Anual 1 conta",
  anual: "Anual",
  vitalicio: "Vitalício",
  agencia: "Vitalício Agências (20 contas)",
};

/**
 * Plano e comissão de uma venda de afiliado: agências (R$1.997) paga R$397,
 * o vitalício antigo (R$1.197) segue em R$197, anual 1 conta paga R$47 e os demais R$97.
 */
export function affiliateSale(planType: unknown, amount: unknown): { plan: AffiliateSalePlan; commission: number } {
  const value = Number(amount) || 0;
  const plan: AffiliateSalePlan =
    value >= 1900 ? "agencia"
    : value >= 1000 ? "vitalicio"
    : String(planType || "").trim().toLowerCase() === "solo" ? "solo"
    : "anual";
  return { plan, commission: MRO_AFFILIATE_COMMISSIONS[plan] };
}

/**
 * Checkout direto da /valorpromo: vitalício para 1 conta de Instagram.
 * O pedido é gravado como `lifetime` com esta origem, que define valor e contas.
 */
export const MRO_VALOR_PROMO_SOURCE = "valorpromo";
export const MRO_VALOR_PROMO_TAG = "PROMO VITALÍCIO 1 CONTA";
export const MRO_VALOR_PROMO = { price: 397, installments: 12, installment: 41, accounts: 1 } as const;

export function isValorPromoSource(source: unknown): boolean {
  return typeof source === "string" && source.trim().toLowerCase() === MRO_VALOR_PROMO_SOURCE;
}

/** Contas iniciais definidas pela página de origem da compra, ou null para usar o padrão do plano. */
export function sourceAccounts(source: unknown, planType: unknown, now: number = Date.now()): number | null {
  if (isValorPromoSource(source)) return MRO_VALOR_PROMO.accounts;
  return usesPromoCatalog(source) ? blackPromoAccounts(planType, now) : null;
}
