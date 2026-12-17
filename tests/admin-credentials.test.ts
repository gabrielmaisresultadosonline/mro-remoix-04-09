import { afterEach, describe, expect, test } from "bun:test";
import crypto from "node:crypto";
import type { Request } from "express";
import { matchesConfiguredAdminLogin } from "../server/src/admin-credentials";
import { createAdminSession, hasValidAdminSession } from "../server/src/admin-session";

const saved = { ...process.env };
afterEach(() => {
  for (const key of ["MRO_ADMIN_EMAIL", "MRO_ADMIN_PASSWORD", "MRO_ADMIN_SESSION_SECRET"]) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

const requestWith = (token: string) => ({ header: (name: string) => (name === "x-admin-token" ? token : undefined) }) as unknown as Request;

function forge(secret: string): string {
  const payload = Buffer.from(JSON.stringify({ email: "x@x.com", scope: "mro-main-admin", exp: Date.now() + 60_000 }));
  const signature = crypto.createHmac("sha256", secret).update(payload).digest();
  return `${payload.toString("base64url")}.${signature.toString("base64url")}`;
}

describe("Senha do admin fica só no servidor", () => {
  test("sem senha no ambiente, nenhuma senha digitada entra", () => {
    delete process.env.MRO_ADMIN_PASSWORD;
    expect(matchesConfiguredAdminLogin("mro@gmail.com", "qualquer-senha")).toBe(false);
    expect(matchesConfiguredAdminLogin("mro@gmail.com", "")).toBe(false);
  });

  test("só a senha definida no ambiente do servidor é aceita", () => {
    process.env.MRO_ADMIN_EMAIL = "Dono@Exemplo.com";
    process.env.MRO_ADMIN_PASSWORD = "senha-do-servidor";
    expect(matchesConfiguredAdminLogin(" dono@exemplo.com ", "senha-do-servidor")).toBe(true);
    expect(matchesConfiguredAdminLogin("dono@exemplo.com", "outra")).toBe(false);
    expect(matchesConfiguredAdminLogin("outro@exemplo.com", "senha-do-servidor")).toBe(false);
  });

  test("sem segredo no ambiente, um token assinado com segredo conhecido é recusado", () => {
    delete process.env.MRO_ADMIN_SESSION_SECRET;
    expect(hasValidAdminSession(requestWith(forge("mro-admin-session-fallback-secret")))).toBe(false);
    expect(hasValidAdminSession(requestWith(forge("")))).toBe(false);
  });

  test("a sessão emitida pelo servidor continua válida e só com o segredo certo", () => {
    process.env.MRO_ADMIN_SESSION_SECRET = "segredo-real-do-servidor";
    const { token } = createAdminSession("mro@gmail.com");
    expect(hasValidAdminSession(requestWith(token))).toBe(true);
    expect(hasValidAdminSession(requestWith(forge("segredo-errado")))).toBe(false);
  });

  test("nenhuma página do site compara a senha no navegador", async () => {
    const offenders: string[] = [];
    const pattern = /(password|senha|pass|pwd)\w*\s*(===|!==)\s*['"`][^'"`]+['"`]|const\s+\w*(PASSWORD|SENHA|_PASS)\w*\s*=\s*['"`][^'"`]+['"`]/i;
    for await (const file of new Bun.Glob("src/**/*.{ts,tsx}").scan(".")) {
      if (file.includes(".test.")) continue;
      const text = await Bun.file(file).text();
      if (text.split("\n").some((line) => pattern.test(line) && !/typeof|type\s*===|=== ['"]password['"]/.test(line))) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
