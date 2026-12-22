import { describe, expect, test } from "bun:test";
import {
  isValidRenda2027GroupLink,
  ordersAfterRegistration,
  parseRenda2027Registration,
  renda2027GroupLinkFor,
  renda2027PixelEvent,
  renda2027CompletionStep,
} from "../server/src/renda2027/rules";

const LINK = "https://chat.whatsapp.com/ABC123";

describe("renda 2027: cadastro e grupo", () => {
  test("cadastro pede nome, e-mail e WhatsApp com DDD válidos", () => {
    expect(parseRenda2027Registration({ nome: "  Ana  Lima ", email: "Ana@X.com", whatsapp: "+55 (11) 91234-5678", tem_computador: true }))
      .toEqual({ nome: "Ana Lima", email: "ana@x.com", whatsapp: "11912345678", tem_computador: true });
    expect(parseRenda2027Registration({ nome: "A", email: "ana@x.com", whatsapp: "11912345678", tem_computador: true })).toBeNull();
    expect(parseRenda2027Registration({ nome: "Ana", email: "ana@", whatsapp: "11912345678", tem_computador: true })).toBeNull();
    expect(parseRenda2027Registration({ nome: "Ana", email: "ana@x.com", whatsapp: "1234", tem_computador: true })).toBeNull();
    expect(parseRenda2027Registration({ nome: "Ana", email: "ana@x.com", whatsapp: "11912345678", tem_computador: "sim" })).toBeNull();
  });

  test("só quem tem notebook, computador de mesa ou MacBook recebe o link do grupo", () => {
    expect(renda2027GroupLinkFor({ tem_computador: true }, LINK)).toBe(LINK);
    expect(renda2027GroupLinkFor({ tem_computador: false }, LINK)).toBe("");
  });

  test("quem não tem computador continua cadastrado, sem o link", () => {
    const reg = parseRenda2027Registration({ nome: "Ana", email: "ana@x.com", whatsapp: "11912345678", tem_computador: false });
    expect(reg?.tem_computador).toBe(false);
  });

  test("primeira resposta Não encerra o quiz sem voltar às perguntas", () => {
    expect(renda2027CompletionStep(false)).toBe("blocked");
    expect(renda2027GroupLinkFor({ tem_computador: false }, LINK)).toBe("");
    expect(renda2027CompletionStep(true)).toBe("done");
  });

  test("o link configurado no admin precisa ser do WhatsApp", () => {
    expect(isValidRenda2027GroupLink(LINK)).toBe(true);
    expect(isValidRenda2027GroupLink("")).toBe(true);
    expect(isValidRenda2027GroupLink("http://chat.whatsapp.com/ABC")).toBe(false);
    expect(isValidRenda2027GroupLink("https://outrosite.com/grupo")).toBe(false);
  });

  test("compra só vincula ao cadastro quando foi feita depois dele", () => {
    const orders = [{ created_at: "2026-12-01T10:00:00Z" }, { created_at: "2026-12-25T10:00:00Z" }];
    expect(ordersAfterRegistration("2026-12-21T00:00:00Z", orders)).toEqual([orders[1]]);
  });

  test("Pixel: Lead para quem recebe o link do grupo, cadastro concluído para quem não recebe", () => {
    expect(renda2027PixelEvent(LINK)).toBe("Lead");
    expect(renda2027PixelEvent("")).toBe("CompleteRegistration");
  });
});
