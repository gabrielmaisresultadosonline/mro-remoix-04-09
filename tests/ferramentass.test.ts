import { describe, expect, test } from "bun:test";
import { FERRAMENTASS_LOGO_URL, INSTAGRAM_TOOL, WHATSAPP_TOOL } from "../src/lib/ferramentassData";
import { isValidPixelId } from "../src/lib/ferramentassTracking";

describe("ferramentass data and pixel rules", () => {
  test("uses the exact logo URL and full site destinations", () => {
    expect(FERRAMENTASS_LOGO_URL).toBe("https://maisresultadosonline.com.br/assets/logo-mro-Cqe3By7y.png");
    expect(INSTAGRAM_TOOL.fullSiteHref).toBe("/ferramentamropromo");
    expect(INSTAGRAM_TOOL.fullSiteExternal).toBe(false);
    expect(WHATSAPP_TOOL.fullSiteHref).toBe("https://zapmro.com.br");
    expect(WHATSAPP_TOOL.fullSiteExternal).toBe(true);
  });

  test("contains all 14 Instagram features and all 12 WhatsApp features", () => {
    expect(INSTAGRAM_TOOL.features).toHaveLength(14);
    expect(INSTAGRAM_TOOL.features[0]?.title).toBe("Prospecção inteligente de públicos");
    expect(INSTAGRAM_TOOL.features[13]?.title).toBe("Publicação automática");
    expect(WHATSAPP_TOOL.features).toHaveLength(12);
    expect(WHATSAPP_TOOL.features[0]?.title).toBe("WhatsApp API Oficial da Meta");
    expect(WHATSAPP_TOOL.features[11]?.title).toBe("Controle das janelas de atendimento da Meta");
  });

  test("validates Meta Pixel IDs strictly as 5 to 30 digits", () => {
    expect(isValidPixelId("569414052132145")).toBe(true);
    expect(isValidPixelId("1234")).toBe(false);
    expect(isValidPixelId("abc123456")).toBe(false);
    expect(isValidPixelId("")).toBe(false);
  });
});