import { backend } from "@/integrations/backend/client";
import { isExtraRendzLeadEligible, isValidExtraRendzPixelId } from "../../server/src/extrarendz/rules";

export { isExtraRendzLeadEligible } from "../../server/src/extrarendz/rules";

const RESTRICTED_REGIONS = new Set("AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE GB CH BR CA".split(" "));
export const EXTRA_RENDZ_REFUSAL_KEY = "extrarendz_advertising_refusal";
export const EXTRA_RENDZ_PRIVACY_NOTICE_VERSION = "2026-12-12.v1";

interface PixelSettings {
  pixel_id: string;
  pixel_enabled: boolean;
}

interface ChoiceEvidence {
  actor: "visitor";
  choice: "refused";
  chosen_at: string;
  notice_version: string;
  region: string | null;
  purposes: string[];
  recipient: "Meta";
}

let regionPromise: Promise<string | null> | undefined;
let lastKnownRegion: string | null = null;
let configuration: Promise<PixelSettings | null> | undefined;
let initializedPixelId: string | null = null;
let pageViewSent = false;

export function isExtraRendzRegionAllowed(country: string | null): boolean {
  return Boolean(country && /^[A-Z]{2}$/.test(country) && !["XX", "T1"].includes(country) && !RESTRICTED_REGIONS.has(country));
}

export function hasExtraRendzOptOut(): boolean {
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return true;
  try {
    return Boolean(localStorage.getItem(EXTRA_RENDZ_REFUSAL_KEY));
  } catch {
    return false;
  }
}

async function resolveRegion(): Promise<string | null> {
  regionPromise ??= (async () => {
    try {
      const response = await fetch("/cdn-cgi/trace", { signal: AbortSignal.timeout(2000) });
      if (!response.ok) return null;
      const fields = Object.fromEntries((await response.text()).trim().split("\n").map((line) => line.split("=")));
      return fields.h === location.hostname && typeof fields.loc === "string" ? fields.loc : null;
    } catch {
      return null;
    }
  })();
  lastKnownRegion = await regionPromise;
  return lastKnownRegion;
}

async function canSend(): Promise<boolean> {
  if (hasExtraRendzOptOut()) return false;
  const region = await resolveRegion();
  return isExtraRendzRegionAllowed(region) && !hasExtraRendzOptOut();
}

export async function allowExtraRendzAdvertising(): Promise<boolean> {
  try {
    localStorage.setItem("extrarendz_advertising_acceptance", JSON.stringify({
      actor: "visitor",
      choice: "accepted",
      chosen_at: new Date().toISOString(),
      notice_version: EXTRA_RENDZ_PRIVACY_NOTICE_VERSION,
      region: lastKnownRegion,
      purposes: ["medição e otimização de publicidade"],
      recipient: "Meta",
    }));
    localStorage.removeItem(EXTRA_RENDZ_REFUSAL_KEY);
  } catch {
    // A região e a proteção global do navegador continuam sendo verificadas.
  }
  return Boolean(await initializeExtraRendzPixel());
}

export function refuseExtraRendzAdvertising(): void {
  const evidence: ChoiceEvidence = {
    actor: "visitor",
    choice: "refused",
    chosen_at: new Date().toISOString(),
    notice_version: EXTRA_RENDZ_PRIVACY_NOTICE_VERSION,
    region: lastKnownRegion,
    purposes: ["medição e otimização de publicidade"],
    recipient: "Meta",
  };
  try {
    localStorage.setItem(EXTRA_RENDZ_REFUSAL_KEY, JSON.stringify(evidence));
  } catch {
    // A revogação na aba atual ainda acontece quando o armazenamento está bloqueado.
  }
  window.fbq?.("consent", "revoke");
}

function saveLeadEvidence(eventId: string, region: string | null): void {
  try {
    const key = "extrarendz_lead_measurement_evidence";
    const previous = JSON.parse(localStorage.getItem(key) || "[]") as unknown[];
    const evidence = {
      event_id: eventId,
      event_name: "Lead",
      recorded_at: new Date().toISOString(),
      region,
      permission_basis: "região sem exigência de consentimento prévio e sem recusa",
      notice_version: EXTRA_RENDZ_PRIVACY_NOTICE_VERSION,
      recipient: "Meta",
      matching: false,
    };
    localStorage.setItem(key, JSON.stringify([...previous.slice(-19), evidence]));
  } catch {
    // A falha do recibo local não altera o cadastro nem provoca uma segunda conversão.
  }
}

export async function initializeExtraRendzPixel(): Promise<string | false> {
  if (!await canSend()) return false;
  configuration ??= (async () => {
    try {
      const { data, error } = await backend.functions.invoke("extrarendz-api", { body: { action: "public_settings" } });
      return !error && data?.success === true
        ? { pixel_id: String(data.pixel_id ?? ""), pixel_enabled: data.pixel_enabled === true }
        : null;
    } catch {
      return null;
    }
  })();
  const settings = await configuration;
  if (!settings) configuration = undefined;
  if (!settings?.pixel_enabled || !isValidExtraRendzPixelId(settings.pixel_id) || !await canSend()) return false;

  if (initializedPixelId !== settings.pixel_id) {
    if (!window.fbq) {
      const fbq = Object.assign(function (...args: unknown[]) {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
        else fbq.queue.push(args);
      }, {
        queue: [] as unknown[][],
        callMethod: undefined as ((...args: unknown[]) => void) | undefined,
        push: undefined as unknown,
        loaded: true,
        version: "2.0",
      });
      fbq.push = fbq;
      window.fbq = fbq;
      (window as Window & { _fbq?: typeof fbq })._fbq = fbq;
      const script = document.createElement("script");
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      script.async = true;
      document.head.appendChild(script);
    }
    window.fbq("init", settings.pixel_id, {}, { agent: "lovable" });
    initializedPixelId = settings.pixel_id;
  }
  window.fbq("consent", "grant");

  if (!pageViewSent && await canSend()) {
    pageViewSent = true;
    window.fbq("trackSingle", settings.pixel_id, "PageView", {}, { eventID: `extrarendz_pageview_${crypto.randomUUID()}` });
  }
  return settings.pixel_id;
}

export async function reportExtraRendzLead(eventId: string): Promise<boolean> {
  const pixelId = await initializeExtraRendzPixel();
  if (!pixelId || !await canSend()) return false;
  const region = await resolveRegion();
  if (hasExtraRendzOptOut()) return false;
  window.fbq("trackSingle", pixelId, "Lead", { content_name: "Extra Rendz — cadastro com computador" }, { eventID: eventId });
  saveLeadEvidence(eventId, region);
  return true;
}
