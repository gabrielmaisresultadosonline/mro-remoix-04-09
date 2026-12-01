import { supabase } from "@/integrations/supabase/client";

export type FerramentassEventType =
  | "visit"
  | "click_instagram"
  | "click_whatsapp"
  | "site_instagram"
  | "site_whatsapp";

export interface FerramentassPixelConfig {
  pixel_id: string;
  pixel_enabled: boolean;
}

const VISITOR_STORAGE_KEY = "mro_ferramentass_visitor_id";
let initializedPixelId: string | null = null;

export function isValidPixelId(pixelId: string): boolean {
  return /^\d{5,30}$/.test(pixelId.trim());
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing) return existing;
    const created = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_STORAGE_KEY, created);
    return created;
  } catch {
    return `v_${Date.now().toString(36)}`;
  }
}

export function initFerramentassPixel(config: FerramentassPixelConfig | null): boolean {
  if (!config || !config.pixel_enabled || !isValidPixelId(config.pixel_id)) return false;
  if (typeof window === "undefined") return false;
  const cleanId = config.pixel_id.trim();

  if (!window.fbq) {
    const fbq = Object.assign(
      function (...args: unknown[]) {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
        else fbq.queue.push(args);
      },
      {
        queue: [] as unknown[][],
        callMethod: undefined as ((...args: unknown[]) => void) | undefined,
        push: undefined as unknown,
        loaded: true,
        version: "2.0",
      },
    );
    fbq.push = fbq;
    window.fbq = fbq;
    (window as Window & { _fbq?: typeof fbq })._fbq = fbq;
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.async = true;
    document.head.appendChild(script);
  }

  if (initializedPixelId !== cleanId) {
    window.fbq("init", cleanId);
    initializedPixelId = cleanId;
  }
  return true;
}

export function fireFerramentassPixelEvent(
  config: FerramentassPixelConfig | null,
  eventName: "PageView" | "ViewContent" | "Lead",
  params?: Record<string, string>,
) {
  if (!initFerramentassPixel(config) || !window.fbq) return;
  if (params) window.fbq("track", eventName, params);
  else window.fbq("track", eventName);
}

export async function fetchFerramentassPixelConfig(): Promise<FerramentassPixelConfig> {
  try {
    const { data, error } = await supabase.functions.invoke("ferramentass-visitors", {
      body: { action: "public_settings" },
    });
    if (error || !data?.success) return { pixel_id: "", pixel_enabled: false };
    return {
      pixel_id: String(data.pixel_id ?? ""),
      pixel_enabled: data.pixel_enabled === true,
    };
  } catch {
    return { pixel_id: "", pixel_enabled: false };
  }
}

export async function trackFerramentassEvent(eventType: FerramentassEventType, path = "/ferramentass"): Promise<void> {
  const visitorId = getOrCreateVisitorId();
  try {
    await supabase.functions.invoke("ferramentass-visitors", {
      body: {
        action: "track",
        event_type: eventType,
        visitor_id: visitorId,
        path,
      },
    });
  } catch {
    // não interrompe a navegação do usuário
  }
}