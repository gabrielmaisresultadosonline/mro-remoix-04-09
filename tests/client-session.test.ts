import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import crypto from "node:crypto";

(globalThis as any).Deno = { env: { get: (key: string) => process.env[key] } };
process.env.MRO_ADMIN_SESSION_SECRET = "segredo-de-teste-das-sessoes";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key-de-teste";
process.env.DATABASE_URL ??= "postgres://teste:teste@127.0.0.1:1/teste";
process.env.JWT_SECRET ??= "test-secret-test-secret-test-secret";

let edge: typeof import("../supabase/functions/_shared/client-session");
let native: typeof import("../server/src/client-session");
let meta: typeof import("../supabase/functions/_shared/meta-signature");
let promo: typeof import("../supabase/functions/promo33-auth/payment");

beforeAll(async () => {
  edge = await import("../supabase/functions/_shared/client-session");
  native = await import("../server/src/client-session");
  meta = await import("../supabase/functions/_shared/meta-signature");
  promo = await import("../supabase/functions/promo33-auth/payment");
});

const request = (headers: Record<string, string> = {}) =>
  new Request("https://exemplo.test/functions/v1/x", { method: "POST", headers });

describe("Dados da conta só para o próprio cliente", () => {
  test("sem login, com nome forjado ou com login de outra conta é recusado", async () => {
    const other = (await edge.issueClientSession("mro", "maria"))!;
    expect(await edge.canActForClient(request(), null, "mro", "joao")).toBe(false);
    expect(await edge.canActForClient(request({ "x-client-token": "joao_123_abc" }), null, "mro", "joao")).toBe(false);
    expect(await edge.canActForClient(request({ "x-client-token": other }), null, "mro", "joao")).toBe(false);
  });

  test("login de um produto não abre outro", async () => {
    const token = (await edge.issueClientSession("mro", "joao"))!;
    expect(await edge.canActForClient(request({ "x-client-token": token }), null, "mro", "JOAO")).toBe(true);
    expect(await edge.canActForClient(request({ "x-client-token": token }), null, "zapmro", "joao")).toBe(false);
  });

  test("login feito no servidor da VPS vale nas funções e vice-versa", async () => {
    const fromVps = native.issueClientSession("mro", "Joao");
    expect(await edge.canActForClient(request({ "x-client-token": fromVps }), null, "mro", "joao")).toBe(true);
    const fromFunction = (await edge.issueClientSession("mro", "joao"))!;
    expect(native.isClientSession(fromFunction, "mro", "joao")).toBe(true);
    expect(native.isClientSession(fromFunction, "mro", "maria")).toBe(false);
    expect(native.isClientSession(`${fromFunction}x`, "mro", "joao")).toBe(false);
  });
});

describe("Avisos da Meta exigem assinatura", () => {
  const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
  const signed = (secret: string) => `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;

  test("aceita só a assinatura do aplicativo configurado", async () => {
    const check = (header: string | null, secrets: Array<string | undefined>) =>
      meta.isSignedByMeta(request(header ? { "x-hub-signature-256": header } : {}), body, secrets);
    expect(await check(signed("chave-certa"), [undefined, "chave-certa"])).toBe(true);
    expect(await check(signed("outra"), ["chave-certa"])).toBe(false);
    expect(await check(null, ["chave-certa"])).toBe(false);
    expect(await check(signed("chave-certa"), [])).toBe(false);
  });
});

describe("Promo33 só libera com pagamento", () => {
  const fakeDb = (orders: any[]) => {
    const updates: any[] = [];
    const from = (table: string) => {
      let patch: any = null;
      const chain: any = new Proxy({}, {
        get: (_t, key: string) => {
          if (key === "then") {
            return (resolve: any) => {
              if (table !== "payment_orders") return resolve({ data: null });
              if (!patch) return resolve({ data: orders.filter((o) => o.status !== "completed") });
              const open = orders.filter((o) => o.status !== "completed");
              open.forEach((o) => Object.assign(o, patch));
              return resolve({ data: open });
            };
          }
          if (key === "single") return async () => ({ data: { email: "a@a.com", ...patch } });
          return (...args: any[]) => {
            if (key === "update") { patch = args[0]; updates.push({ table, patch }); }
            return chain;
          };
        },
      });
      return chain;
    };
    return { from, updates };
  };
  const withPayment = async (check: object, run: () => Promise<void>) => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify(check))) as any;
    try { await run(); } finally { globalThis.fetch = original; }
  };

  test("sem pagamento, ou pago com valor menor que R$33, continua bloqueado", async () => {
    for (const check of [{ paid: false, amount: 3300 }, { paid: true, amount: 200, paid_amount: 200 }]) {
      const db = fakeDb([{ id: 1, nsu_order: "PROMO33X", status: "pending" }]);
      await withPayment(check, async () => {
        expect(await promo.activatePaidPromo33(db, "a@a.com", {})).toBeNull();
      });
      expect(db.updates).toEqual([]);
    }
  });

  test("pago libera 30 dias uma única vez por pedido", async () => {
    const db = fakeDb([{ id: 1, nsu_order: "PROMO33X", status: "pending" }]);
    await withPayment({ paid: true, amount: 3300, paid_amount: 3300 }, async () => {
      const user = await promo.activatePaidPromo33(db, "a@a.com", {});
      expect(user.subscription_status).toBe("active");
      const days = (Date.parse(user.subscription_end) - Date.now()) / 86_400_000;
      expect(Math.round(days)).toBe(30);
      expect(await promo.activatePaidPromo33(db, "a@a.com", {})).toBeNull();
    });
  });
});

describe("Servidor da VPS não expõe dados de clientes", () => {
  test("tempo real avisa a mudança sem o conteúdo do contato", async () => {
    const { publicChangeRecord, isAllowedFilter } = await import("../server/src/realtime-visibility");
    expect(publicChangeRecord({ id: "1", name: "João", wa_id: "5511999999999", contact_id: "2" })).toEqual({ id: "1", contact_id: "2" });
    expect(isAllowedFilter("tenant_id=eq.1")).toBe(true);
    expect(isAllowedFilter("wa_id=eq.5511999999999")).toBe(false);
  });

  test("lista de perfis e relatórios não são públicos; avisos da extensão seguem públicos", async () => {
    const { isPrivateObject } = await import("../server/src/storage/private-objects");
    expect(isPrivateObject("user-data", "admin/sync-data.json")).toBe(true);
    expect(isPrivateObject("user-data", "admin//x/../sync-data.json")).toBe(true);
    expect(isPrivateObject("user-data", "reports/joao/reports.json")).toBe(true);
    expect(isPrivateObject("user-data", "reports/joao/logo.png")).toBe(false);
    expect(isPrivateObject("user-data", "admin/extension-announcements.json")).toBe(false);
    expect(isPrivateObject("user-data", "admin/modules-data.json")).toBe(false);
  });
});

describe("Navegador envia o comprovante do cliente", () => {
  const store = () => {
    const map = new Map<string, string>();
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) };
  };
  let calls: Array<{ url: string; token: string | null; body: any }> = [];

  beforeEach(() => { calls = []; });

  test("cliente que já estava logado recebe o comprovante sem logar de novo", async () => {
    const g = globalThis as any;
    const saved = { window: g.window, localStorage: g.localStorage, sessionStorage: g.sessionStorage };
    g.localStorage = store();
    g.sessionStorage = store();
    g.localStorage.setItem("mro_dashboard_session", JSON.stringify({ username: "Joao", password: "123" }));
    const base = "https://api.exemplo.test/functions/v1";
    g.window = {
      location: { reload() {} },
      fetch: async (url: string, init: any) => {
        const body = JSON.parse(init.body);
        calls.push({ url, token: new Headers(init.headers).get("x-client-token"), body });
        return new Response(JSON.stringify(
          url.endsWith("mro-tool-api") ? { success: true, client_token: native.issueClientSession("mro", body.username) } : { success: true },
        ));
      },
    };
    const { installClientTokenFetch } = await import("../src/lib/clientSession");
    installClientTokenFetch();
    const load = () => g.window.fetch(`${base}/user-cloud-storage`, { method: "POST", body: JSON.stringify({ action: "load", username: "joao" }) });
    await Promise.all([load(), load()]);
    expect(calls.map((c) => c.url.split("/").pop())).toEqual(["mro-tool-api", "user-cloud-storage", "user-cloud-storage"]);
    expect(calls.slice(1).every((c) => native.isClientSession(c.token ?? undefined, "mro", "joao"))).toBe(true);

    // Outra conta no mesmo aparelho nunca recebe o comprovante do João.
    calls = [];
    await g.window.fetch(`${base}/report-storage`, { method: "POST", body: JSON.stringify({ action: "load", squarecloud_username: "maria" }) });
    expect(calls).toEqual([{ url: `${base}/report-storage`, token: null, body: { action: "load", squarecloud_username: "maria" } }]);
    Object.assign(g, saved);
  });
});
