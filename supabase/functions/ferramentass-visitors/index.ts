import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { isAdminRequest } from "../_shared/require-admin.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VALID_EVENTS = new Set([
  "visit",
  "click_instagram",
  "click_whatsapp",
  "site_instagram",
  "site_whatsapp",
]);

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const clip = (value: unknown, max: number): string | null => {
  if (value == null) return null;
  const cleaned = String(value).replace(/[<>]/g, "").trim().slice(0, max);
  return cleaned || null;
};

const isPrivateIp = (ip: string) =>
  ip === "127.0.0.1" ||
  ip === "::1" ||
  ip.startsWith("10.") ||
  ip.startsWith("192.168.") ||
  /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
  ip.startsWith("fc") ||
  ip.startsWith("fd") ||
  ip.startsWith("fe80:");

interface EventRow {
  id: string;
  visitor_id: string;
  event_type: string;
  ip: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  path: string | null;
  user_agent: string | null;
  created_at: string;
}

function formatRegionLabel(region: string | null, city: string | null, country: string | null): string {
  const parts = [region, country].filter(Boolean);
  if (parts.length) return parts.join(" · ");
  if (city) return city;
  return "Região não identificada";
}

async function resolveGeo(headers: Headers, ip: string | null) {
  let country = clip(headers.get("cf-ipcountry") || headers.get("x-vercel-ip-country"), 64);
  let region = clip(headers.get("cf-region") || headers.get("x-vercel-ip-country-region"), 100);
  let city = clip(headers.get("cf-ipcity") || headers.get("x-vercel-ip-city"), 100);
  if (country === "XX" || country === "T1") country = null;
  if ((region && city) || !ip || isPrivateIp(ip)) return { country, region, city };

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1500),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.success) {
        country = country || clip(data.country_code || data.country, 64);
        region = region || clip(data.region, 100);
        city = city || clip(data.city, 100);
      }
    }
  } catch {
    // ignora falha externa de geolocalização
  }
  return { country, region, city };
}

function buildSummary(events: EventRow[]) {
  let visits = 0;
  let instagramClicks = 0;
  let whatsappClicks = 0;
  let instagramSiteClicks = 0;
  let whatsappSiteClicks = 0;

  const uniqueVisitKeys = new Set<string>();
  const uniqueIgKeys = new Set<string>();
  const uniqueWaKeys = new Set<string>();

  const regionMap = new Map<
    string,
    { region: string; visits: number; instagramClicks: number; whatsappClicks: number; ips: Set<string>; lastAccess: string }
  >();

  const visitorMap = new Map<
    string,
    {
      key: string;
      ip: string;
      country: string | null;
      region: string | null;
      city: string | null;
      regionLabel: string;
      visits: number;
      instagramClicks: number;
      whatsappClicks: number;
      instagramSiteClicks: number;
      whatsappSiteClicks: number;
      lastAccess: string;
      firstAccess: string;
      lastEvent: string;
    }
  >();

  for (const ev of events) {
    const personKey = ev.ip || ev.visitor_id || ev.id;
    const regionLabel = formatRegionLabel(ev.region, ev.city, ev.country);

    if (ev.event_type === "visit") {
      visits++;
      uniqueVisitKeys.add(personKey);
    } else if (ev.event_type === "click_instagram") {
      instagramClicks++;
      uniqueIgKeys.add(personKey);
    } else if (ev.event_type === "site_instagram") {
      instagramSiteClicks++;
      uniqueIgKeys.add(personKey);
    } else if (ev.event_type === "click_whatsapp") {
      whatsappClicks++;
      uniqueWaKeys.add(personKey);
    } else if (ev.event_type === "site_whatsapp") {
      whatsappSiteClicks++;
      uniqueWaKeys.add(personKey);
    }

    const reg = regionMap.get(regionLabel) ?? {
      region: regionLabel,
      visits: 0,
      instagramClicks: 0,
      whatsappClicks: 0,
      ips: new Set<string>(),
      lastAccess: ev.created_at,
    };
    if (ev.event_type === "visit") reg.visits++;
    if (ev.event_type === "click_instagram" || ev.event_type === "site_instagram") reg.instagramClicks++;
    if (ev.event_type === "click_whatsapp" || ev.event_type === "site_whatsapp") reg.whatsappClicks++;
    if (ev.ip) reg.ips.add(ev.ip);
    if (ev.created_at > reg.lastAccess) reg.lastAccess = ev.created_at;
    regionMap.set(regionLabel, reg);

    const visitor = visitorMap.get(personKey) ?? {
      key: personKey,
      ip: ev.ip || "Não identificado",
      country: ev.country,
      region: ev.region,
      city: ev.city,
      regionLabel,
      visits: 0,
      instagramClicks: 0,
      whatsappClicks: 0,
      instagramSiteClicks: 0,
      whatsappSiteClicks: 0,
      lastAccess: ev.created_at,
      firstAccess: ev.created_at,
      lastEvent: ev.event_type,
    };
    if (ev.event_type === "visit") visitor.visits++;
    if (ev.event_type === "click_instagram") visitor.instagramClicks++;
    if (ev.event_type === "click_whatsapp") visitor.whatsappClicks++;
    if (ev.event_type === "site_instagram") visitor.instagramSiteClicks++;
    if (ev.event_type === "site_whatsapp") visitor.whatsappSiteClicks++;
    if (!visitor.region && ev.region) {
      visitor.region = ev.region;
      visitor.city = ev.city;
      visitor.country = ev.country;
      visitor.regionLabel = regionLabel;
    }
    if (ev.created_at > visitor.lastAccess) {
      visitor.lastAccess = ev.created_at;
      visitor.lastEvent = ev.event_type;
    }
    if (ev.created_at < visitor.firstAccess) visitor.firstAccess = ev.created_at;
    visitorMap.set(personKey, visitor);
  }

  const regions = [...regionMap.values()]
    .map((r) => ({
      region: r.region,
      visits: r.visits,
      uniqueIps: r.ips.size,
      instagramClicks: r.instagramClicks,
      whatsappClicks: r.whatsappClicks,
      lastAccess: r.lastAccess,
    }))
    .sort((a, b) => b.visits - a.visits || b.uniqueIps - a.uniqueIps);

  const visitors = [...visitorMap.values()].sort((a, b) => (a.lastAccess < b.lastAccess ? 1 : -1));

  return {
    totals: {
      visits,
      uniqueVisitors: uniqueVisitKeys.size,
      instagramPeople: uniqueIgKeys.size,
      instagramClicks,
      instagramSiteClicks,
      whatsappPeople: uniqueWaKeys.size,
      whatsappClicks,
      whatsappSiteClicks,
      topRegion: regions[0] ?? null,
      lastAccess: events[0]?.created_at ?? null,
    },
    regions: regions.slice(0, 30),
    visitors: visitors.slice(0, 300),
  };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action ?? "");

    if (action === "public_settings") {
      const { data } = await db
        .from("ferramentass_settings")
        .select("pixel_id, pixel_enabled")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return json({
        success: true,
        pixel_id: data?.pixel_id ?? "",
        pixel_enabled: data?.pixel_enabled === true,
      });
    }

    if (action === "track") {
      const eventType = String(body.event_type ?? "visit");
      if (!VALID_EVENTS.has(eventType)) return json({ success: false, error: "Evento inválido" }, 400);
      const ipRaw =
        req.headers.get("cf-connecting-ip") ||
        req.headers.get("x-real-ip") ||
        req.headers.get("x-forwarded-for")?.split(",")[0] ||
        "";
      const ip = clip(ipRaw.replace(/^::ffff:/, ""), 64);
      const geo = await resolveGeo(req.headers, ip);
      const { error } = await db.from("ferramentass_events").insert({
        visitor_id: clip(body.visitor_id, 80) ?? "",
        event_type: eventType,
        ip,
        country: geo.country,
        region: geo.region,
        city: geo.city,
        path: clip(body.path, 200) ?? "/ferramentass",
        user_agent: clip(req.headers.get("user-agent"), 300),
      });
      if (error) return json({ success: false, error: error.message }, 500);
      return json({ success: true });
    }

    if (!(await isAdminRequest(req, body))) {
      return json({ success: false, error: "Não autorizado" }, 401);
    }

    if (action === "admin_stats") {
      const [{ data: settings }, { data: events, error }] = await Promise.all([
        db.from("ferramentass_settings").select("pixel_id, pixel_enabled").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
        db
          .from("ferramentass_events")
          .select("id, visitor_id, event_type, ip, country, region, city, path, user_agent, created_at")
          .order("created_at", { ascending: false })
          .limit(5000),
      ]);
      if (error) return json({ success: false, error: error.message }, 500);
      return json({
        success: true,
        pixel_id: settings?.pixel_id ?? "",
        pixel_enabled: settings?.pixel_enabled === true,
        ...buildSummary((events ?? []) as EventRow[]),
      });
    }

    if (action === "save_pixel") {
      const pixelId = clip(body.pixel_id, 30) ?? "";
      const pixelEnabled = body.pixel_enabled === true;
      if ((pixelId && !/^\d{5,30}$/.test(pixelId)) || (pixelEnabled && !pixelId)) {
        return json({ success: false, error: "Informe um ID de Meta Pixel válido (somente números)." }, 400);
      }
      const { data: existing } = await db
        .from("ferramentass_settings")
        .select("id")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const values = { pixel_id: pixelId, pixel_enabled: pixelEnabled, updated_at: new Date().toISOString() };
      const { error } = existing?.id
        ? await db.from("ferramentass_settings").update(values).eq("id", existing.id)
        : await db.from("ferramentass_settings").insert(values);
      if (error) return json({ success: false, error: error.message }, 500);
      return json({ success: true, pixel_id: pixelId, pixel_enabled: pixelEnabled });
    }

    return json({ success: false, error: "Ação inválida" }, 400);
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message : "Erro interno" }, 500);
  }
});