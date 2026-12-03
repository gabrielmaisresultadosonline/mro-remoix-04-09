import { describe, expect, it } from "bun:test";
import { EURO_PLANS, EURO_PLAN_ORDER, resolveEuroPlan } from "../supabase/functions/_shared/euro-plans";

describe("Planos da página /instagram-nova-euro", () => {
  it("inclui plano mensal de 1 conta por €97 com 30 dias de acesso", () => {
    expect(EURO_PLAN_ORDER).toEqual(["monthly", "pro", "agencia"]);
    for (const alias of ["monthly", "mensual", "mensal"]) {
      const plan = resolveEuroPlan(alias);
      expect(plan.planType).toBe("monthly");
      expect(plan.price).toBe(97);
      expect(plan.currency).toBe("eur");
      expect(plan.symbol).toBe("€");
      expect(plan.accounts).toBe(1);
      expect(plan.days).toBe(30);
      expect(plan.lifetime).toBe(false);
    }
  });

  it("preserva Plan Pro Anual (£397, 4 contas, 365 dias) e Agencia Vitalicio (£997, 10 contas)", () => {
    const pro = resolveEuroPlan("pro");
    expect(pro.price).toBe(397);
    expect(pro.currency).toBe("gbp");
    expect(pro.accounts).toBe(4);
    expect(pro.days).toBe(365);
    expect(pro.lifetime).toBe(false);

    const agencia = resolveEuroPlan("agencia");
    expect(agencia.price).toBe(997);
    expect(agencia.currency).toBe("gbp");
    expect(agencia.accounts).toBe(10);
    expect(agencia.lifetime).toBe(true);
    expect(EURO_PLANS.agencia.planType).toBe("agencia_vitalicio");
  });
});