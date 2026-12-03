import { describe, expect, it } from "bun:test";
import {
  EURO_PLANS,
  EURO_PLAN_ORDER,
  EURO_SOURCE,
  euroOrderEventId,
  extractEuroOrderId,
  mapEuroOrderForAdmin,
  resolveEuroPlan,
} from "../supabase/functions/_shared/euro-plans";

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

  it("gera event_id determinístico e mapeia pedido Euro para /instagram-nova-admin", () => {
    const rawId = "123e4567-e89b-12d3-a456-426614174000";
    expect(euroOrderEventId(rawId)).toBe(`euro_${rawId}`);
    expect(euroOrderEventId(`euro_${rawId}`)).toBe(`euro_${rawId}`);
    expect(extractEuroOrderId(`euro_${rawId}`)).toBe(rawId);
    expect(extractEuroOrderId(rawId)).toBeNull();

    const mapped = mapEuroOrderForAdmin({
      id: rawId,
      email: "cliente@euro.com",
      username: "clienteeuro",
      phone: "+34600111222",
      plan_type: "monthly",
      amount: 97,
      status: "completed",
      stripe_session_id: "cs_live_1234567890",
      api_created: true,
      created_at: "2026-12-03T00:00:00.000Z",
    });

    expect(mapped.id).toBe(`euro_${rawId}`);
    expect(mapped.euro_order_id).toBe(rawId);
    expect(mapped.source).toBe(EURO_SOURCE);
    expect(mapped.username).toBe("clienteeuro");
    expect(mapped.currency).toBe("eur");
    expect(mapped.currency_symbol).toBe("€");
    expect(mapped.amount).toBe(97);
    expect(mapped.nsu_order).toBe("EURO-1234567890");
  });
});