import { supabase } from "@/integrations/supabase/client";
import type { SiteOficialEvent } from "../../server/src/siteoficial/rules";

const VISITOR_KEY = "mro_site_oficial_visitor_id";

export function getSiteOficialVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created = `so_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return `so_${Date.now().toString(36)}`;
  }
}

/** Registra um passo do visitante no Site Oficial; nunca interrompe a navegação. */
export function trackSiteOficial(event: SiteOficialEvent, extra?: { email?: string; phone?: string }): void {
  try {
    void supabase.functions
      .invoke("site-oficial-api", {
        body: { action: "track", event_type: event, visitor_id: getSiteOficialVisitorId(), ...(extra ?? {}) },
      })
      .catch(() => {});
  } catch {
    // rastreamento é opcional
  }
}

export async function registerSiteOficialLead(lead: {
  has_business: boolean;
  instagram: string;
  whatsapp: string;
}): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke("site-oficial-api", {
      body: { action: "register", has_computer: true, visitor_id: getSiteOficialVisitorId(), ...lead },
    });
    return !error && data?.success === true;
  } catch {
    return false;
  }
}
