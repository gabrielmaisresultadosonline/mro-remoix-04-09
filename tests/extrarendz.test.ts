import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Request, Response } from "express";
import { createAdminSession } from "../server/src/admin-session";
import {
  EXTRA_RENDZ_DEFAULT_EVENT_DATE,
  EXTRA_RENDZ_LOGO_URL,
  formatExtraRendzEventDate,
  isValidExtraRendzEventDate,
  isValidExtraRendzGroupLink,
  isValidExtraRendzPixelId,
  isExtraRendzLeadEligible,
  parseExtraRendzRegistration,
} from "../server/src/extrarendz/rules";

describe("Extra Rendz", () => {
  test("começa com a live gratuita na terça-feira 15/12/2026", () => {
    expect(EXTRA_RENDZ_DEFAULT_EVENT_DATE).toBe("2026-12-15");
    expect(formatExtraRendzEventDate(EXTRA_RENDZ_DEFAULT_EVENT_DATE)).toBe("Terça-feira, 15/12/2026");
  });

  test("aceita outra data real e rejeita datas impossíveis", () => {
    expect(isValidExtraRendzEventDate("2027-01-20")).toBe(true);
    expect(formatExtraRendzEventDate("2027-01-20")).toBe("Quarta-feira, 20/01/2027");
    expect(isValidExtraRendzEventDate("2026-02-30")).toBe(false);
    expect(isValidExtraRendzEventDate("15/12/2026")).toBe(false);
  });

  test("o grupo começa vazio e só aceita endereço HTTPS sem credenciais", () => {
    expect(isValidExtraRendzGroupLink("")).toBe(true);
    expect(isValidExtraRendzGroupLink("https://chat.whatsapp.com/exemplo")).toBe(true);
    expect(isValidExtraRendzGroupLink("http://chat.whatsapp.com/exemplo")).toBe(false);
    expect(isValidExtraRendzGroupLink("javascript:alert(1)")).toBe(false);
    expect(isValidExtraRendzGroupLink("https://usuario:senha@exemplo.com")).toBe(false);
  });

  test("valida o quiz completo sem alterar os dados válidos", () => {
    expect(parseExtraRendzRegistration({
      nome: "  Maria   Silva  ",
      email: "MARIA@EXEMPLO.COM",
      whatsapp: "(51) 99999-8888",
      tem_computador: true,
    })).toEqual({
      nome: "Maria Silva",
      email: "maria@exemplo.com",
      whatsapp: "(51) 99999-8888",
      tem_computador: true,
    });
  });

  test("não salva cadastro incompleto ou sem resposta sobre o computador", () => {
    const valid = { nome: "Maria Silva", email: "maria@exemplo.com", whatsapp: "51999998888", tem_computador: true };
    expect(parseExtraRendzRegistration({ ...valid, nome: "Maria" })).toBeNull();
    expect(parseExtraRendzRegistration({ ...valid, email: "invalido" })).toBeNull();
    expect(parseExtraRendzRegistration({ ...valid, whatsapp: "999" })).toBeNull();
    expect(parseExtraRendzRegistration({ ...valid, tem_computador: "sim" })).toBeNull();
  });

  test("o Lead exige cadastro salvo e computador, sem depender do link do grupo", () => {
    expect(isExtraRendzLeadEligible(true, true)).toBe(true);
    expect(isExtraRendzLeadEligible(false, true)).toBe(false);
    expect(isExtraRendzLeadEligible(true, false)).toBe(false);
  });

  test("valida o Pixel da Meta com 5 a 30 números", () => {
    expect(isValidExtraRendzPixelId("569414052132145")).toBe(true);
    expect(isValidExtraRendzPixelId("1234")).toBe(false);
    expect(isValidExtraRendzPixelId("pixel12345")).toBe(false);
  });

  test("usa exatamente a logo informada", () => {
    expect(EXTRA_RENDZ_LOGO_URL).toBe("https://maisresultadosonline.com.br/assets/logo-mro-Cqe3By7y.png");
  });
});

let settings = { event_date: EXTRA_RENDZ_DEFAULT_EVENT_DATE, group_link: "https://chat.whatsapp.com/teste", pixel_id: "569414052132145", pixel_enabled: true };
let sqlCalls: Array<{ sql: string; params: unknown[] }> = [];
const adminQuery = mock(async (sql: string, params: unknown[] = []) => {
  sqlCalls.push({ sql, params });
  if (sql.startsWith("SELECT event_date::text")) return [settings];
  if (sql.includes("count(*)::int AS leads")) return [{ leads: 0, leads_today: 0, with_computer: 0, group_released: 0 }];
  if (sql.includes("count(*)::int AS visits")) return [{ visits: 0, unique_visitors: 0, visits_today: 0 }];
  return [];
});
mock.module("../server/src/db.js", () => ({ adminQuery }));
const { handleNativeExtraRendz } = await import("../server/src/functions/extrarendz-native");

function request(body: unknown, token?: string): Request {
  return {
    method: "POST",
    body: Buffer.from(JSON.stringify(body)),
    ip: "127.0.0.1",
    header: (name: string) => name === "x-admin-token" ? token : undefined,
  } as unknown as Request;
}

function response() {
  const value = { status: 200, body: null as Record<string, unknown> | null };
  const res = {
    status: (status: number) => { value.status = status; return res; },
    json: (body: Record<string, unknown>) => { value.body = body; return res; },
  };
  return { res: res as unknown as Response, value };
}

const validRegistration = {
  action: "register",
  nome: "Maria Silva",
  email: "maria@exemplo.com",
  whatsapp: "51999998888",
  tem_computador: true,
};

describe("API nativa Extra Rendz", () => {
  beforeEach(() => {
    settings = { event_date: EXTRA_RENDZ_DEFAULT_EVENT_DATE, group_link: "https://chat.whatsapp.com/teste", pixel_id: "569414052132145", pixel_enabled: true };
    sqlCalls = [];
  });

  test("a configuração pública mostra a data, mas nunca expõe o link do grupo", async () => {
    const result = response();
    await handleNativeExtraRendz(request({ action: "public_settings" }), result.res);
    expect(result.value.status).toBe(200);
    expect(result.value.body).toEqual({ success: true, event_date: "2026-12-15", pixel_id: "569414052132145", pixel_enabled: true });
    expect(result.value.body).not.toHaveProperty("group_link");
  });

  test("quem tem computador recebe o grupo salvo e o cadastro registra a liberação", async () => {
    const result = response();
    await handleNativeExtraRendz(request(validRegistration), result.res);
    expect(result.value.body?.group_link).toBe("https://chat.whatsapp.com/teste");
    const insert = sqlCalls.find((call) => call.sql.includes("INSERT INTO public.extrarendz_leads"));
    expect(insert?.params[4]).toBe(true);
  });

  test("quem não tem computador fica cadastrado, mas não recebe o grupo", async () => {
    const result = response();
    await handleNativeExtraRendz(request({ ...validRegistration, tem_computador: false }), result.res);
    expect(result.value.body?.group_link).toBe("");
    const insert = sqlCalls.find((call) => call.sql.includes("INSERT INTO public.extrarendz_leads"));
    expect(insert?.params[3]).toBe(false);
    expect(insert?.params[4]).toBe(false);
  });

  test("com o grupo ainda vazio, salva o cadastro sem fingir que liberou o link", async () => {
    settings.group_link = "";
    const result = response();
    await handleNativeExtraRendz(request(validRegistration), result.res);
    expect(result.value.body).toEqual({ success: true, group_link: "" });
    const insert = sqlCalls.find((call) => call.sql.includes("INSERT INTO public.extrarendz_leads"));
    expect(insert?.params[4]).toBe(false);
  });

  test("o painel exige a sessão administrativa existente", async () => {
    const denied = response();
    await handleNativeExtraRendz(request({ action: "stats" }, "token-falso"), denied.res);
    expect(denied.value.status).toBe(401);
    expect(sqlCalls).toHaveLength(0);

    const accepted = response();
    await handleNativeExtraRendz(request({ action: "stats" }, createAdminSession("admin@exemplo.com").token), accepted.res);
    expect(accepted.value.status).toBe(200);
    expect(accepted.value.body?.success).toBe(true);
  });

  test("salvar data e grupo usa a sessão válida e grava os valores exatos", async () => {
    const result = response();
    await handleNativeExtraRendz(request({
      action: "save_settings",
      event_date: "2026-12-22",
      group_link: "https://chat.whatsapp.com/novo-grupo",
      pixel_id: "123456789",
      pixel_enabled: true,
    }, createAdminSession("admin@exemplo.com").token), result.res);
    expect(result.value.status).toBe(200);
    const save = sqlCalls.find((call) => call.sql.includes("ON CONFLICT (id) DO UPDATE"));
    expect(save?.params).toEqual(["2026-12-22", "https://chat.whatsapp.com/novo-grupo", "123456789", true]);
  });
});
