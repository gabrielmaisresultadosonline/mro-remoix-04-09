import crypto from "node:crypto";
import type { Request, Response } from "express";
import { adminQuery } from "../db.js";
import { hasValidAdminSession } from "../admin-session.js";

const VALID_EVENTS = new Set([
  "visit",
  "click_instagram",
  "click_whatsapp",
  "site_instagram",
  "site_whatsapp",
]);

const FALLBACK_ADMIN_SESSION_SECRET = "mro-admin-session-fallback-secret";
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const geoCache = new Map<string, { country: string | null; region: string | null; city: string | null; at: number }>();

interface SettingsRow {
  id: string;
  pixel_id: string;
  pixel_enabled: boolean;
  updated_at: string;
}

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

function parseBody(body: unknown): Record<string, unknown> {
  try {
    if (Buffer.isBuffer(body)) return JSON.parse(body.toString("utf8")) as Record<string, unknown>;
    if (typeof body === "string") return JSON.parse(body) as Record<string, unknown>;
    if (body && typeof body === "object") return body as Record<string, unknown>;
  } catch {
    // ignora corpo inválido
  }
  return {};
}

function clip(value: unknown, max: number): string | null {
  if (value == null) return null;
  const cleaned = String(value).replace(/[<>]/g, "").trim().slice(0, max);
  return cleaned || null;
}

function verifyTokenString(token: string | null | undefined): boolean {
  if (!token) return false;
  const secret = process.env.MRO_ADMIN_SESSION_SECRET?.trim() || FALLBACK_ADMIN_SESSION_SECRET;
  const parts = token.trim().split(".");
  if (parts.length !== 2) return false;
  try {
    const payloadBytes = Buffer.from(parts[0].replace(/-/g, "+").replace(/_/g, "/"), "base64");
    const suppliedSig = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64");
    const expectedSig = crypto.createHmac("sha256", secret).update(payloadBytes).digest();
    if (suppliedSig.length !== expectedSig.length || !crypto.timingSafeEqual(suppliedSig, expectedSig)) {
      return false;
    }
    const payload = JSON.parse(payloadBytes.toString("utf8")) as { scope?: string; email?: string; exp?: number };
    return (
      (payload.scope === "mro-main-admin" || payload.scope === "instagram-admin") &&
      typeof payload.email === "string" &&
      typeof payload.exp === "number" &&
      payload.exp >= Date.now()
    );
  } catch {
    return false;
  }
}

function isAuthorizedAdmin(req: Request, body: Record<string, unknown>): boolean {
  if (hasValidAdminSession(req)) return true;
  const bodyToken = typeof body.admin_token === "string" ? body.admin_token : null;
  return verifyTokenString(bodyToken);
}

function extractIp(req: Request): string | null {
  const raw =
    req.header("cf-connecting-ip") ||
    req.header("x-real-ip") ||
    req.header("x-forwarded-for")?.split(",")[0] ||
    req.ip ||
    "";
  return clip(raw.replace(/^::ffff:/, ""), 64);
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip.startsWith("fc") ||
    ip.startsWith("fd") ||
    ip.startsWith("fe80:")
  );
}

async function resolveGeo(
  req: Request,
  ip: string | null,
): Promise<{ country: string | null; region: string | null; city: string | null }> {
  let country = clip(req.header("cf-ipcountry") || req.header("x-vercel-ip-country"), 64);
  let region = clip(req.header("cf-region") || req.header("x-vercel-ip-country-region"), 100);
  let city = clip(req.header("cf-ipcity") || req.header("x-vercel-ip-city"), 100);

  if (country === "XX" || country === "T1") country = null;
  if ((region && city) || !ip || isPrivateIp(ip)) {
    return { country, region, city };
  }

  const cached = geoCache.get(ip);
  if (cached && Date.now() - cached.at < GEO_CACHE_TTL_MS) {
    return {
      country: country || cached.country,
      region: region || cached.region,
      city: city || cached.city,
    };
  }

  try {
    const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: AbortSignal.timeout(1500),
    });
    if (response.ok) {
      const data = (await response.json()) as {
        success?: boolean;
        country?: string;
        country_code?: string;
        region?: string;
        city?: string;
      };
      if (data.success) {
        const resolved = {
          country: clip(data.country_code || data.country, 64),
          region: clip(data.region, 100),
          city: clip(data.city, 100),
          at: Date.now(),
        };
        geoCache.set(ip, resolved);
        return {
          country: country || resolved.country,
          region: region || resolved.region,
          city: city || resolved.city,
        };
      }
    }
  } catch {
    // falha de geolocalização não bloqueia o registro do acesso
  }

  return { country, region, city };
}

async function ensureTables(): Promise<void> {
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.ferramentass_settings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      pixel_id text NOT NULL DEFAULT '',
      pixel_enabled boolean NOT NULL DEFAULT false,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.ferramentass_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      visitor_id text NOT NULL DEFAULT '',
      event_type text NOT NULL,
      ip text,
      country text,
      region text,
      city text,
      path text,
      user_agent text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `);
}

function formatRegionLabel(region: string | null, city: string | null, country: string | null): string {
  const parts = [region, country].filter(Boolean);
  if (parts.length) return parts.join(" · ");
  if (city) return city;
  return "Região não identificada";
}

function buildSummary(events: EventRow[]) {
  let totalVisits = 0;
  let totalInstagramClicks = 0;
  let totalWhatsappClicks = 0;
  let totalInstagramSiteClicks = 0;
  let totalWhatsappSiteClicks = 0;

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
      totalVisits++;
      uniqueVisitKeys.add(personKey);
    } else if (ev.event_type === "click_instagram") {
      totalInstagramClicks++;
      uniqueIgKeys.add(personKey);
    } else if (ev.event_type === "site_instagram") {
      totalInstagramSiteClicks++;
      uniqueIgKeys.add(personKey);
    } else if (ev.event_type === "click_whatsapp") {
      totalWhatsappClicks++;
      uniqueWaKeys.add(personKey);
    } else if (ev.event_type === "site_whatsapp") {
      totalWhatsappSiteClicks++;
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
    if (ev.created_at < visitor.firstAccess) {
      visitor.firstAccess = ev.created_at;
    }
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
      visits: totalVisits,
      uniqueVisitors: uniqueVisitKeys.size,
      instagramPeople: uniqueIgKeys.size,
      instagramClicks: totalInstagramClicks,
      instagramSiteClicks: totalInstagramSiteClicks,
      whatsappPeople: uniqueWaKeys.size,
      whatsappClicks: totalWhatsappClicks,
      whatsappSiteClicks: totalWhatsappSiteClicks,
      topRegion: regions[0] ?? null,
      lastAccess: events[0]?.created_at ?? null,
    },
    regions: regions.slice(0, 30),
    visitors: visitors.slice(0, 300),
  };
}

export async function handleNativeFerramentassVisitors(req: Request, res: Response): Promise<boolean> {
  if (req.method !== "POST") return false;
  const body = parseBody(req.body);
  const action = String(body.action ?? "");

  try {
    await ensureTables();

    if (action === "public_settings") {
      const rows = await adminQuery<SettingsRow>(
        "SELECT id, pixel_id, pixel_enabled, updated_at FROM public.ferramentass_settings ORDER BY updated_at DESC LIMIT 1",
      );
      const row = rows[0];
      res.json({
        success: true,
        pixel_id: row?.pixel_id ?? "",
        pixel_enabled: row?.pixel_enabled === true,
      });
      return true;
    }

    if (action === "track") {
      const eventType = String(body.event_type ?? "visit");
      if (!VALID_EVENTS.has(eventType)) {
        res.status(400).json({ success: false, error: "Evento inválido" });
        return true;
      }
      const visitorId = clip(body.visitor_id, 80) ?? "";
      const path = clip(body.path, 200) ?? "/ferramentass";
      const userAgent = clip(req.header("user-agent"), 300);
      const ip = extractIp(req);
      const geo = await resolveGeo(req, ip);

      await adminQuery(
        `INSERT INTO public.ferramentass_events
          (visitor_id, event_type, ip, country, region, city, path, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [visitorId, eventType, ip, geo.country, geo.region, geo.city, path, userAgent],
      );

      res.json({ success: true });
      return true;
    }

    if (!isAuthorizedAdmin(req, body)) {
      res.status(401).json({ success: false, error: "Não autorizado" });
      return true;
    }

    if (action === "admin_stats") {
      const [settingsRows, eventRows] = await Promise.all([
        adminQuery<SettingsRow>(
          "SELECT id, pixel_id, pixel_enabled, updated_at FROM public.ferramentass_settings ORDER BY updated_at DESC LIMIT 1",
        ),
        adminQuery<EventRow>(
          `SELECT id, visitor_id, event_type, ip, country, region, city, path, user_agent, created_at
           FROM public.ferramentass_events
           ORDER BY created_at DESC
           LIMIT 5000`,
        ),
      ]);

      const settings = settingsRows[0];
      const summary = buildSummary(eventRows);
      res.json({
        success: true,
        pixel_id: settings?.pixel_id ?? "",
        pixel_enabled: settings?.pixel_enabled === true,
        ...summary,
      });
      return true;
    }

    if (action === "save_pixel") {
      const pixelId = clip(body.pixel_id, 30) ?? "";
      const pixelEnabled = body.pixel_enabled === true;
      if ((pixelId && !/^\d{5,30}$/.test(pixelId)) || (pixelEnabled && !pixelId)) {
        res.status(400).json({ success: false, error: "Informe um ID de Meta Pixel válido (somente números)." });
        return true;
      }

      const existing = await adminQuery<{ id: string }>(
        "SELECT id FROM public.ferramentass_settings ORDER BY updated_at DESC LIMIT 1",
      );
      if (existing[0]?.id) {
        await adminQuery(
          "UPDATE public.ferramentass_settings SET pixel_id = $1, pixel_enabled = $2, updated_at = now() WHERE id = $3",
          [pixelId, pixelEnabled, existing[0].id],
        );
      } else {
        await adminQuery(
          "INSERT INTO public.ferramentass_settings (pixel_id, pixel_enabled) VALUES ($1, $2)",
          [pixelId, pixelEnabled],
        );
      }

      res.json({ success: true, pixel_id: pixelId, pixel_enabled: pixelEnabled });
      return true;
    }

    res.status(400).json({ success: false, error: "Ação inválida" });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno";
    console.error("[ferramentass-visitors-native]", message);
    res.status(500).json({ success: false, error: message });
    return true;
  }
}