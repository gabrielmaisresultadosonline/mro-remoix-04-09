import { describe, expect, test } from "bun:test";
import {
  matchLeadOrder,
  normalizeInstagramHandle,
  normalizeWhatsappNumber,
  parseSiteOficialLead,
} from "../server/src/siteoficial/rules";

describe("site oficial: quiz do grupo", () => {
  test("quem não tem computador não é cadastrado nem libera o grupo", () => {
    expect(parseSiteOficialLead({ has_computer: false, has_business: true, instagram: "@loja", whatsapp: "11912345678" })).toBeNull();
  });

  test("com computador, tendo empresa ou não, o cadastro precisa de Instagram e WhatsApp", () => {
    expect(parseSiteOficialLead({ has_computer: true, has_business: false, instagram: "https://www.instagram.com/Minha.Loja/?hl=pt", whatsapp: "+55 (11) 91234-5678" }))
      .toEqual({ has_business: false, instagram: "minha.loja", whatsapp: "11912345678" });
    expect(parseSiteOficialLead({ has_computer: true, has_business: true, instagram: "", whatsapp: "11912345678" })).toBeNull();
    expect(parseSiteOficialLead({ has_computer: true, has_business: true, instagram: "@loja", whatsapp: "1234" })).toBeNull();
  });

  test("Instagram aceita link, @nome ou nome", () => {
    expect(normalizeInstagramHandle("@Loja_01")).toBe("loja_01");
    expect(normalizeInstagramHandle("loja")).toBe("loja");
    expect(normalizeInstagramHandle("tem espaço")).toBeNull();
    expect(normalizeWhatsappNumber("5511912345678")).toBe("11912345678");
  });
});

describe("site oficial: cadastro vira compra aprovada", () => {
  const orders = [
    { email: "a@x.com", phone: "5511912345678", status: "pending" },
    { email: "b@x.com", phone: "2133334444", status: "completed" },
    { email: "c@x.com", phone: null, status: "paid" },
  ];

  test("pedido pago com o mesmo WhatsApp marca compra aprovada", () => {
    expect(matchLeadOrder({ whatsapp: "21933334444", checkoutEmails: [] }, orders).status).toBe("purchased");
  });

  test("pedido pago com o e-mail usado no checkout do mesmo navegador marca compra aprovada", () => {
    expect(matchLeadOrder({ whatsapp: "31999990000", checkoutEmails: ["C@x.com"] }, orders).status).toBe("purchased");
  });

  test("pedido ainda não pago fica só como checkout iniciado; sem pedido fica como cadastro", () => {
    expect(matchLeadOrder({ whatsapp: "11912345678", checkoutEmails: [] }, orders).status).toBe("checkout");
    expect(matchLeadOrder({ whatsapp: "47988887777", checkoutEmails: [] }, orders).status).toBe("lead");
  });
});
