import { describe, it, expect } from "bun:test";
import {
  MRO_BLACK_PROMO,
  MRO_BLACK_PROMO_END_MS,
  blackPromoAccounts,
  blackPromoPlan,
  currentPromoOffer,
  isBlackPromoSource,
  promoPlanTag,
  promoPlansOnSale,
} from "../supabase/functions/_shared/mro-black-promo";

const NOW = Date.UTC(2026, 11, 22, 18);

describe("planos da /ferramentamropromo", () => {
  it("anual 1 conta: R$247 ou 12x de R$25", () => {
    expect(currentPromoOffer("solo", NOW)).toMatchObject({ price: 247, installments: 12, installment: 25, accounts: 1 });
  });

  it("anual 4 contas: R$397 à vista ou 12x de R$40", () => {
    expect(currentPromoOffer("annual", NOW)).toMatchObject({ price: 397, installments: 12, installment: 40, accounts: 4 });
  });

  it("vitalício agências: R$1997 ou 12x de R$204, 20 contas", () => {
    expect(currentPromoOffer("agencia", NOW)).toMatchObject({ price: 1997, installments: 12, installment: 204, accounts: 20 });
  });

  it("só três planos ficam à venda; o vitalício de R$1.200 saiu", () => {
    expect(promoPlansOnSale(NOW)).toEqual(["solo", "annual", "agencia"]);
  });

  it("nenhum plano é anunciado sem juros", () => {
    for (const plan of promoPlansOnSale(NOW)) expect(currentPromoOffer(plan, NOW)).not.toHaveProperty("interestFree");
  });

  it("a conta criada na API recebe as contas do plano comprado", () => {
    expect(blackPromoAccounts("solo", NOW)).toBe(1);
    expect(blackPromoAccounts("annual", NOW)).toBe(4);
    expect(blackPromoAccounts("agencia", NOW)).toBe(20);
  });

  it("só os planos novos levam tarja", () => {
    expect(promoPlanTag("solo")).toBe("ANUAL 1 CONTA");
    expect(promoPlanTag("agencia")).toBe("AGÊNCIA VITALÍCIO · 20 CONTAS");
    expect(promoPlanTag("annual")).toBeNull();
    expect(promoPlanTag("lifetime")).toBeNull();
  });

  it("valores da Black Friday seguem só no período dela", () => {
    expect(currentPromoOffer("annual", MRO_BLACK_PROMO_END_MS - 1000)).toEqual(MRO_BLACK_PROMO.annual);
    expect(promoPlansOnSale(MRO_BLACK_PROMO_END_MS - 1000)).toEqual(["annual", "lifetime"]);
  });

  it("planos fora da página não mudam de contas", () => {
    expect(blackPromoAccounts("trial")).toBeNull();
    expect(blackPromoPlan("monthly")).toBeNull();
  });

  it("só a origem blackpromo é tratada como compra da página", () => {
    expect(isBlackPromoSource("blackpromo")).toBe(true);
    expect(isBlackPromoSource("renddx")).toBe(false);
    expect(isBlackPromoSource(null)).toBe(false);
  });
});

import { affiliateSale, isAffiliateSource, usesPromoCatalog, MRO_PROMO_REGULAR as REGULAR } from "../supabase/functions/_shared/mro-black-promo";

describe("comissões dos afiliados", () => {
  it("plano de 1 conta (R$247) paga R$47", () => {
    expect(REGULAR.solo.price).toBe(247);
    expect(affiliateSale("solo", 247)).toEqual({ plan: "solo", commission: 47 });
  });
  it("plano anual de 4 contas (R$397) paga R$97", () => {
    expect(affiliateSale("annual", 397)).toEqual({ plan: "anual", commission: 97 });
    expect(affiliateSale("pro", 397)).toEqual({ plan: "anual", commission: 97 });
  });
  it("vitalício agências 20 contas (R$1.997) paga R$397", () => {
    expect(REGULAR.agencia.accounts).toBe(20);
    expect(affiliateSale("agencia", 1997)).toEqual({ plan: "agencia", commission: 397 });
  });
  it("vitalício antigo de R$1.197 segue pagando R$197", () => {
    expect(affiliateSale("lifetime", 1197)).toEqual({ plan: "vitalicio", commission: 197 });
  });
  it("venda de afiliado usa o catálogo da promo para contas e tarja", () => {
    expect(isAffiliateSource("afiliado")).toBe(true);
    expect(usesPromoCatalog("afiliado")).toBe(true);
    expect(usesPromoCatalog("renddx")).toBe(false);
    expect(blackPromoAccounts("solo", NOW)).toBe(1);
    expect(blackPromoAccounts("agencia", NOW)).toBe(20);
  });
});

import { MRO_VALOR_PROMO, MRO_VALOR_PROMO_TAG, sourceAccounts } from "../supabase/functions/_shared/mro-black-promo";

describe("/valorpromo", () => {
  it("vitalício 1 conta: R$397 em até 12x de R$41", () => {
    expect(MRO_VALOR_PROMO).toEqual({ price: 397, installments: 12, installment: 41, accounts: 1 });
    expect(MRO_VALOR_PROMO_TAG).toBe("PROMO VITALÍCIO 1 CONTA");
  });
  it("libera 1 conta só para esta origem, sem mudar as outras", () => {
    expect(sourceAccounts("valorpromo", "lifetime")).toBe(1);
    expect(sourceAccounts("blackpromo", "agencia", NOW)).toBe(20);
    expect(sourceAccounts("afiliado", "solo", NOW)).toBe(1);
    expect(sourceAccounts(null, "lifetime")).toBeNull();
  });
});
