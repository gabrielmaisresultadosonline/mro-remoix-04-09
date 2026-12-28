import { describe, it, expect } from "bun:test";
import { visitorUploadProblem } from "../server/src/storage/upload-validation";

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const html = Buffer.from("<html><script>alert(1)</script></html>");

describe("arquivos enviados por visitantes", () => {
  it("aceita imagem de verdade", () => {
    expect(visitorUploadProblem("fulano/print.png", png)).toBeNull();
  });
  it("recusa página e script", () => {
    expect(visitorUploadProblem("fulano/pagina.html", html)).not.toBeNull();
    expect(visitorUploadProblem("fulano/codigo.js", Buffer.from("alert(1)"))).not.toBeNull();
    expect(visitorUploadProblem("fulano/logo.svg", Buffer.from("<svg onload=alert(1)>"))).not.toBeNull();
    expect(visitorUploadProblem("fulano/semextensao", png)).not.toBeNull();
  });
  it("recusa página disfarçada de imagem ou PDF", () => {
    expect(visitorUploadProblem("fulano/print.png", html)).not.toBeNull();
    expect(visitorUploadProblem("fulano/contrato.pdf", html)).not.toBeNull();
  });
  it("aceita dados em texto simples", () => {
    expect(visitorUploadProblem("fulano/dados.json", Buffer.from('{"ok":true}'))).toBeNull();
  });
});
