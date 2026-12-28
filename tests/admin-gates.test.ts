import { beforeAll, describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const SECRET = "segredo-de-teste-das-sessoes";
const SERVICE_KEY = "service-key-de-teste";

// As funções rodam em Deno; no teste, o ambiente vem do processo.
(globalThis as any).Deno = { env: { get: (key: string) => process.env[key] } };

let guard: typeof import("../supabase/functions/_shared/require-admin");

beforeAll(async () => {
  process.env.MRO_ADMIN_SESSION_SECRET = SECRET;
  process.env.MRO_ADMIN_PASSWORD = "senha-de-teste";
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_KEY;
  guard = await import("../supabase/functions/_shared/require-admin");
});

const request = (headers: Record<string, string> = {}) =>
  new Request("https://exemplo.test/functions/v1/x", { method: "POST", headers });

describe("Serviços administrativos exigem a sessão do login", () => {
  test("sem sessão, a chamada é recusada", async () => {
    expect(await guard.isAdminRequest(request(), null)).toBe(false);
    expect(await guard.isPanelAdminRequest(request(), "live-admin")).toBe(false);
    expect(guard.adminDenied({}).status).toBe(401);
  });

  test("a sessão de um painel vale só para esse painel", async () => {
    const { token, expires_at } = await guard.issuePanelAdminToken("Dono@Exemplo.com", "live-admin");
    expect(expires_at).toBeGreaterThan(Date.now());
    const req = () => request({ "x-admin-token": token });
    expect(await guard.isPanelAdminRequest(req(), "live-admin")).toBe(true);
    expect(await guard.isPanelAdminRequest(req(), "license-admin")).toBe(false);
    expect(await guard.isAdminRequest(req(), null)).toBe(false);
  });

  test("sessão adulterada é recusada", async () => {
    const { token } = await guard.issuePanelAdminToken("dono@exemplo.com", "live-admin");
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ email: "x@x.com", scope: "panel:live-admin", exp: Date.now() + 60_000 })).toString("base64url");
    expect(await guard.isPanelAdminRequest(request({ "x-admin-token": `${forged}.${signature}` }), "live-admin")).toBe(false);
    expect(await guard.isPanelAdminRequest(request({ "x-admin-token": `${payload}.AAAA` }), "live-admin")).toBe(false);
  });

  test("chamada interna só vale com a chave do servidor", () => {
    expect(guard.isServiceRequest(request({ authorization: `Bearer ${SERVICE_KEY}` }))).toBe(true);
    expect(guard.isServiceRequest(request({ authorization: "Bearer chave-publica" }))).toBe(false);
    expect(guard.isServiceRequest(request())).toBe(false);
  });

  test("todo serviço que o navegador marca como protegido confere a sessão no servidor", async () => {
    const { ADMIN_PROTECTED_FUNCTIONS } = await import("../src/lib/adminRequestToken");
    for (const name of ADMIN_PROTECTED_FUNCTIONS) {
      const source = fs.readFileSync(path.join("supabase/functions", name, "index.ts"), "utf8");
      expect({ name, guarded: /adminDenied\(corsHeaders\)/.test(source) }).toEqual({ name, guarded: true });
      expect({ name, cors: source.includes("x-admin-token") }).toEqual({ name, cors: true });
    }
  });

  test("ações de painel dentro de serviços mistos ficam atrás da sessão", () => {
    const read = (name: string) => fs.readFileSync(path.join("supabase/functions", name, "index.ts"), "utf8");
    // Aprovação manual e forçar liberação nunca valem para chamadas sem sessão.
    expect(read("verify-euro-payment")).toMatch(/manual_approve === true && !\(await isAdminRequest/);
    expect(read("check-zapmro-payment")).toMatch(/force_webhook === true && \(isServiceRequest\(req\) \|\| await isAdminRequest/);
    expect(read("zapmro-upgrade-fee")).toMatch(/action === "approve_manual"\) && !\(await isAdminRequest/);
    // Tokens "adivinháveis" e valores reserva não existem mais.
    expect(read("comercialaaf-register")).not.toMatch(/startsWith\("aaf-admin-"\)/);
    expect(read("zapzap-register")).not.toMatch(/startsWith\("zapzap-admin-"\)/);
    expect(read("lovable-extension-license")).not.toContain("lvb-admin-2026-mro");
    expect(fs.readFileSync("src/components/admin/LovableExtensionPanel.tsx", "utf8")).not.toContain("lvb-admin");
  });

  test("nome vindo do público não vira marcação no e-mail", async () => {
    const { escapeHtml } = await import("../supabase/functions/_shared/email-encode");
    expect(escapeHtml('<a href="x">Ana</a> & Cia')).toBe("&lt;a href=&quot;x&quot;&gt;Ana&lt;/a&gt; &amp; Cia");
    expect(escapeHtml("Maria D'Ávila")).toBe("Maria D&#39;Ávila");
  });

  test("a sessão só é anexada aos serviços protegidos", async () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
    (globalThis as any).sessionStorage = storage;
    (globalThis as any).localStorage = storage;
    const lib = await import("../src/lib/adminRequestToken");
    lib.savePanelAdminToken("live-admin", "token-do-painel", Date.now() + 60_000);
    expect(lib.resolveAdminTokenFor("live-admin")).toBe("token-do-painel");
    expect(lib.resolveAdminTokenFor("license-admin")).toBeNull();
    expect(lib.resolveAdminTokenFor("ig-online-api")).toBeNull();
    lib.savePanelAdminToken("license-admin", "vencido", Date.now() - 1);
    expect(lib.resolveAdminTokenFor("license-admin")).toBeNull();
    expect(lib.functionNameFromUrl("https://site.com/functions/v1/promo33-admin?action=x")).toBe("promo33-admin");
  });
});

import { describe as describeClient, test as testClient, expect as expectClient } from "bun:test";

describeClient("sessão de cliente (Promo33)", () => {
  testClient("comprovante vale só para o e-mail que fez login", async () => {
    const previous = process.env.MRO_ADMIN_SESSION_SECRET;
    process.env.MRO_ADMIN_SESSION_SECRET = "segredo-de-teste-apenas";
    (globalThis as any).Deno ??= { env: { get: (key: string) => process.env[key] } };
    const { issueClientSession, isClientSession } = await import("../supabase/functions/_shared/client-session");
    const token = await issueClientSession("promo33", "Dono@Teste.com");
    expectClient(await isClientSession(token, "promo33", "dono@teste.com")).toBe(true);
    expectClient(await isClientSession(token, "promo33", "outro@teste.com")).toBe(false);
    expectClient(await isClientSession(token, "ads", "dono@teste.com")).toBe(false);
    expectClient(await isClientSession("", "promo33", "dono@teste.com")).toBe(false);
    expectClient(await isClientSession(undefined, "promo33", "dono@teste.com")).toBe(false);
    process.env.MRO_ADMIN_SESSION_SECRET = previous;
  });
});
