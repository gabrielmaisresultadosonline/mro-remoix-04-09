import { supabase } from "@/integrations/supabase/client";

const VISITOR_KEY = "mro_renda2027_visitor_id";

function visitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = `r27_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return `r27_${Date.now().toString(36)}`;
  }
}

/** Conta a visita na /extraoficialrend; nunca interrompe a página. */
export function trackRenda2027Visit(): void {
  try {
    void supabase.functions
      .invoke("renda2027-api", { body: { action: "visit", visitor_id: visitorId() } })
      .catch(() => {});
  } catch {
    // contagem é opcional
  }
}

/** Salva o cadastro; devolve o link do grupo (vazio para quem não tem computador) ou null se não salvou. */
export async function registerRenda2027(lead: {
  nome: string;
  email: string;
  whatsapp: string;
  tem_computador: boolean;
}): Promise<{ groupLink: string; hasComputer: boolean } | null> {
  try {
    const { data, error } = await supabase.functions.invoke("renda2027-api", {
      body: { action: "register", ...lead },
    });
    if (error || data?.success !== true) return null;
    return {
      groupLink: typeof data.group_link === "string" ? data.group_link : "",
      hasComputer: typeof data.tem_computador === "boolean" ? data.tem_computador : lead.tem_computador,
    };
  } catch {
    return null;
  }
}
