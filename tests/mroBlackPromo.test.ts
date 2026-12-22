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
