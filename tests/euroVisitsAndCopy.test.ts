import { describe, expect, it } from "bun:test";
import { buildEuroVisitsSummary } from "../supabase/functions/_shared/euro-visits";
import { contentAutomationCopy, contentGenerationCopy, serviceBonusCopy } from "../src/lib/salesCopy";

describe("Aba Euro no /admin — resumo em tempo real de visitas, IPs e regiões", () => {
  it("calcula totais, IPs únicos, ativos nos últimos 5 minutos, ranking de regiões e agrupamento por IP", () => {
    const now = Date.parse("2026-12-03T15:00:00.000Z");
    const summary = buildEuroVisitsSummary(
      [
        {
          id: "1",
          ip: "88.12.34.56",
          country: "ES",
          region: "Madrid",
          city: "Madrid",
          path: "/instagram-nova-euro",
          user_agent: "Mozilla/5.0",
          created_at: "2026-12-03T14:58:00.000Z",
        },
        {
          id: "2",
          ip: "88.12.34.56",
          country: "ES",
          region: "Madrid",
          city: "Madrid",
          path: "/instagram-nova-euro",
          user_agent: "Mozilla/5.0",
          created_at: "2026-12-03T14:56:00.000Z",
        },
        {
          id: "3",
          ip: "51.10.20.30",
          country: "GB",
          region: "England",
          city: "London",
          path: "/instagram-nova-euro",
          user_agent: "Mozilla/5.0",
          created_at: "2026-12-03T13:00:00.000Z",
        },
        {
          id: "4",
          ip: null,
          country: null,
          region: null,
          city: null,
          path: null,
          user_agent: null,
          created_at: "2026-12-02T10:00:00.000Z",
        },
      ],
      now,
    );

    expect(summary.totals.visits).toBe(4);
    expect(summary.totals.uniqueIps).toBe(3);
    expect(summary.totals.activeLast5Min).toBe(2);
    expect(summary.totals.activeLast5MinIps).toBe(1);
    expect(summary.totals.todayVisits).toBe(3);
    expect(summary.totals.topRegion?.region).toBe("Madrid · ES");
    expect(summary.totals.topRegion?.visits).toBe(2);
    expect(summary.visitors[0]?.ip).toBe("88.12.34.56");
    expect(summary.visitors[0]?.visits).toBe(2);
    expect(summary.visitors[0]?.activeNow).toBe(true);
    expect(summary.recentVisits[0]?.id).toBe("1");
    expect(summary.recentVisits[3]?.regionLabel).toBe("Região não identificada");
  });
});

describe("Conteúdo em espanhol da /instagram-nova-euro mantendo português intacto", () => {
  it("inclui as 6 funções novas de conteúdo e agendamento, vídeo IA e bônus de renda extra em espanhol", () => {
    expect(contentGenerationCopy.es).toHaveLength(6);
    expect(contentGenerationCopy.pt).toHaveLength(6);
    expect(contentGenerationCopy.es[0]?.title).toBe("Genera el contenido de todo el mes");
    expect(contentGenerationCopy.pt[0]?.title).toBe("Gera o conteúdo do mês inteiro");

    expect(contentAutomationCopy.es).not.toBeNull();
    expect(contentAutomationCopy.es?.steps).toHaveLength(4);
    expect(contentAutomationCopy.es?.title1).toBe("Creación de contenido");
    expect(contentAutomationCopy.pt?.title1).toBe("Criação de conteúdo");

    expect(serviceBonusCopy.es.titleHighlight).toBe("€1.000");
    expect(serviceBonusCopy.es.services).toHaveLength(5);
    expect(serviceBonusCopy.pt.titleHighlight).toBe("R$ 5 mil");
    expect(serviceBonusCopy.pt.services).toHaveLength(5);
  });
});