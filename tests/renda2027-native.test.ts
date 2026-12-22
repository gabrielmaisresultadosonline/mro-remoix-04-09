import { expect, mock, test } from "bun:test";
import type { Request, Response } from "express";

mock.module("../server/src/db.js", () => ({
  adminQuery: async (sql: string) => {
    if (sql.includes("SELECT group_link")) return [{ group_link: "https://chat.whatsapp.com/ABC123" }];
    // PostgreSQL devolve a resposta inicial Não, mesmo com um novo envio Sim.
    if (sql.includes("INSERT INTO public.renda2027_leads AS l")) return [{ tem_computador: false, group_released: false }];
    return [];
  },
}));
mock.module("../server/src/functions/ferramentass-visitors-native.js", () => ({
  clip: (value: unknown) => value ?? null,
  extractIp: () => "127.0.0.1",
  formatRegionLabel: () => "",
  isAuthorizedAdmin: () => false,
  parseBody: (body: unknown) => body,
  resolveGeo: async () => ({ country: null, region: null, city: null }),
}));

const { handleNativeRenda2027 } = await import("../server/src/functions/renda2027-native");

test("reenvio Sim não libera o grupo quando a resposta salva do cadastro é Não", async () => {
  let response: any;
  const req = {
    method: "POST",
    body: { action: "register", nome: "Ana Teste", email: "ana@example.com", whatsapp: "11912345678", tem_computador: true },
    header: () => "test",
  } as unknown as Request;
  const res = {
    json: (body: unknown) => { response = body; },
    status: () => res,
  } as unknown as Response;
  expect(await handleNativeRenda2027(req, res)).toBe(true);
  expect(response).toEqual({ success: true, tem_computador: false, group_link: "" });
});
