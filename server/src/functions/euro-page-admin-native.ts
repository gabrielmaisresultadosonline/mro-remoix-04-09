import crypto from "node:crypto";
import type { Request, Response } from "express";
import { adminQuery } from "../db.js";
import { hasValidAdminSession } from "../admin-session.js";

const ADMIN_EMAIL = "mro@gmail.com";
const ADMIN_PASSWORD = "Ga145523@";
const RETENTION_DAYS = 90;
const ACTIVE_WINDOW_MS = 5 * 60 * 1000;
const FALLBACK_ADMIN_SESSION_SECRET = "mro-admin-session-fallback-secret";
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const geoCache = new Map<string, { country: string | null; region: string | null; city: string | null; at: number }>();

interface EuroVisitRow {
  id: string;
  ip: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  path: string | null;
  user_agent: string | null;
  created_at: string;
}

function formatRegionLabel(region: string | null, city: string | null, country: string | null): string {
  const parts = [city, region, country].map((p) => (p ?? "").trim()).filter(Boolean);
  return parts.length ? parts.join(", ") : "Região não identificada";
}

function formatRegionGroup(region: string | null, city: string | null, country: string | null): string {
  const parts = [region, country].map((p) => (p ?? "").trim()).filter(Boolean);
  if (parts.length) return parts.join(" · ");
  if (city?.trim()) return city.trim();
  return "Região não identificada";
}

function brazilDayKey(isoOrMs: string | number): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(isoOrMs));
  } catch {
    return new Date(isoOrMs).toISOString().slice(0, 10);
  }
}

function buildEuroVisitsSummary(visits: EuroVisitRow[], nowMs = Date.now()) {
  const sorted = [...visits].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const activeCutoff = nowMs - ACTIVE_WINDOW_MS;
  const todayKey = brazilDayKey(nowMs);

  const uniqueIps = new Set<string>();
  const activeIps = new Set<string>();
  let activeLast5Min = 0;
  let todayVisits = 0;

  const regionMap = new Map<string, { region: string; visits: number; ips: Set<string>; lastAccess: string }>();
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
      firstAccess: string;
      lastAccess: string;
      lastPath: string;
      activeNow: boolean;
    }
  >();
  const recentVisits: Array<{
    id: string;
    ip: string;
    country: string | null;
    region: string | null;
    city: string | null;
    regionLabel: string;
    path: string;
    user_agent: string | null;
    created_at: string;
    activeNow: boolean;
  }> = [];

  for (const row of sorted) {
    const ip = row.ip?.trim() || "Não identificado";
    const personKey = row.ip?.trim() || `anon:${row.id}`;
    const ts = Date.parse(row.created_at);
    const activeNow = Number.isFinite(ts) && ts >= activeCutoff;
    const regionLabel = formatRegionLabel(row.region, row.city, row.country);
    const regionGroup = formatRegionGroup(row.region, row.city, row.country);
    const path = row.path?.trim() || "/instagram-nova-euro";

    uniqueIps.add(personKey);
    if (activeNow) {
      activeLast5Min++;
      activeIps.add(personKey);
    }
    if (Number.isFinite(ts) && brazilDayKey(ts) === todayKey) todayVisits++;

    if (recentVisits.length < 200) {
      recentVisits.push({
        id: row.id,
        ip,
        country: row.country,
        region: row.region,
        city: row.city,
        regionLabel,
        path,
        user_agent: row.user_agent,
        created_at: row.created_at,
        activeNow,
      });
    }

    const reg = regionMap.get(regionGroup) ?? { region: regionGroup, visits: 0, ips: new Set<string>(), lastAccess: row.created_at };
    reg.visits++;
    reg.ips.add(personKey);
    if (row.created_at > reg.lastAccess) reg.lastAccess = row.created_at;
    regionMap.set(regionGroup, reg);

    const existing = visitorMap.get(personKey);
    if (!existing) {
      visitorMap.set(personKey, {
        key: personKey,
        ip,
        country: row.country,
        region: row.region,
        city: row.city,
        regionLabel,
        visits: 1,
        firstAccess: row.created_at,
        lastAccess: row.created_at,
        lastPath: path,
        activeNow,
      });
    } else {
      existing.visits++;
      if (activeNow) existing.activeNow = true;
      if (row.created_at > existing.lastAccess) {
        existing.lastAccess = row.created_at;
        existing.lastPath = path;
      }
      if (row.created_at < existing.firstAccess) existing.firstAccess = row.created_at;
      if ((!existing.region || !existing.city) && (row.region || row.city || row.country)) {
        existing.country = existing.country || row.country;
        existing.region = existing.region || row.region;
        existing.city = existing.city || row.city;
        existing.regionLabel = formatRegionLabel(existing.region, existing.city, existing.country);
      }
    }
  }

  const regions = [...regionMap.values()]
    .map((r) => ({ region: r.region, visits: r.visits, uniqueIps: r.ips.size, lastAccess: r.lastAccess }))
    .sort((a, b) => b.visits - a.visits || b.uniqueIps - a.uniqueIps);
  const visitors = [...visitorMap.values()].sort((a, b) => (a.lastAccess < b.lastAccess ? 1 : -1));

  return {
    totals: {
      visits: sorted.length,
      uniqueIps: uniqueIps.size,
      activeLast5Min,
      activeLast5MinIps: activeIps.size,
      todayVisits,
      topRegion: regions[0] ?? null,
      lastAccess: sorted[0]?.created_at ?? null,
    },
    regions: regions.slice(0, 30),
    visitors: visitors.slice(0, 300),
    recentVisits,
  };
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
  if (verifyTokenString(bodyToken)) return true;
  return (
    String(body.email || "").trim().toLowerCase() === ADMIN_EMAIL &&
    String(body.password || "") === ADMIN_PASSWORD
  );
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
  if ((region && city) || !ip || isPrivateIp(ip)) return { country, region, city };

  const cached = geoCache.get(ip);
  if (cached && Date.now() - cached.at < GEO_CACHE_TTL_MS) {
    return { country: country || cached.country, region: region || cached.region, city: city || cached.city };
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
        return { country: country || resolved.country, region: region || resolved.region, city: city || resolved.city };
      }
    }
  } catch {
    // falha externa não bloqueia registro de visita
  }

  return { country, region, city };
}

async function enrichVisitsGeo(rows: EuroVisitRow[]): Promise<EuroVisitRow[]> {
  const missingIps: string[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const ip = r.ip?.trim() || "";
    if (!ip || isPrivateIp(ip) || (r.country && (r.region || r.city)) || seen.has(ip)) continue;
    seen.add(ip);
    missingIps.push(ip);
    if (missingIps.length >= 15) break;
  }
  if (missingIps.length === 0) return rows;

  const emptyReq = { header: () => undefined } as unknown as Request;
  const resolvedMap = new Map<string, { country: string | null; region: string | null; city: string | null }>();
  await Promise.all(
    missingIps.map(async (ip) => {
      const geo = await resolveGeo(emptyReq, ip);
      if (geo.country || geo.region || geo.city) resolvedMap.set(ip, geo);
    }),
  );
  if (resolvedMap.size === 0) return rows;

  return rows.map((r) => {
    const ip = r.ip?.trim() || "";
    const geo = ip ? resolvedMap.get(ip) : undefined;
    if (!geo) return r;
    return {
      ...r,
      country: r.country || geo.country,
      region: r.region || geo.region,
      city: r.city || geo.city,
    };
  });
}

async function ensureTables(): Promise<void> {
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.euro_page_settings (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      page_key text NOT NULL DEFAULT 'euro',
      video_url text,
      hls_url text,
      video_title text,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);
  await adminQuery(`
    ALTER TABLE public.euro_page_settings
      ADD COLUMN IF NOT EXISTS page_key text NOT NULL DEFAULT 'euro';
  `);
  await adminQuery(`
    CREATE TABLE IF NOT EXISTS public.euro_page_visits (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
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

export async function handleNativeEuroPageAdmin(req: Request, res: Response): Promise<boolean> {
  if (req.method !== "POST") return false;
  const body = parseBody(req.body);
  const action = String(body.action ?? "");
  const pageKey = body.page === "renddx" ? "renddx" : "euro";

  try {
    await ensureTables();

    if (action === "admin_login") {
      res.status(isAuthorizedAdmin(req, body) ? 200 : 401).json({ success: isAuthorizedAdmin(req, body) });
      return true;
    }

    if (action === "get_video") {
      const rows = await adminQuery<{ video_url: string | null; hls_url: string | null; video_title: string | null }>(
        `SELECT video_url, hls_url, video_title
         FROM public.euro_page_settings
         WHERE page_key = $1
         ORDER BY updated_at DESC
         LIMIT 1`,
        [pageKey],
      );
      const row = rows[0];
      res.json({
        video_url: row?.video_url ?? null,
        hls_url: row?.hls_url ?? null,
        video_title: row?.video_title ?? null,
      });
      return true;
    }

    if (action === "track_visit") {
      const ip = extractIp(req);
      const geo = await resolveGeo(req, ip);
      const path = clip(body.path, 200) || "/instagram-nova-euro";
      const userAgent = clip(req.header("user-agent"), 300);

      await adminQuery(
        `INSERT INTO public.euro_page_visits (ip, country, region, city, path, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [ip, geo.country, geo.region, geo.city, path, userAgent],
      );
      await adminQuery(
        `DELETE FROM public.euro_page_visits WHERE created_at < now() - ($1 || ' days')::interval`,
        [RETENTION_DAYS],
      );
      res.json({ success: true });
      return true;
    }

    if (!isAuthorizedAdmin(req, body)) {
      res.status(401).json({ success: false, error: "Não autorizado" });
      return true;
    }

    if (action === "set_video") {
      const videoUrl = clip(body.video_url, 500);
      const hlsUrl = clip(body.hls_url, 500);
      const videoTitle = clip(body.video_title, 200);
      const existing = await adminQuery<{ id: string }>(
        `SELECT id FROM public.euro_page_settings WHERE page_key = $1 ORDER BY updated_at DESC LIMIT 1`,
        [pageKey],
      );
      if (existing[0]?.id) {
        await adminQuery(
          `UPDATE public.euro_page_settings
           SET video_url = $1, hls_url = $2, video_title = $3, updated_at = now()
           WHERE id = $4`,
          [videoUrl, hlsUrl, videoTitle, existing[0].id],
        );
      } else {
        await adminQuery(
          `INSERT INTO public.euro_page_settings (page_key, video_url, hls_url, video_title)
           VALUES ($1, $2, $3, $4)`,
          [pageKey, videoUrl, hlsUrl, videoTitle],
        );
      }
      res.json({ success: true });
      return true;
    }

    if (action === "list_visits") {
      const visits = await adminQuery<EuroVisitRow>(
        `SELECT id, ip, country, region, city, path, user_agent, created_at
         FROM public.euro_page_visits
         ORDER BY created_at DESC
         LIMIT 500`,
      );
      res.json({ success: true, visits });
      return true;
    }

    if (action === "visit_stats") {
      const visits = await adminQuery<EuroVisitRow>(
        `SELECT id, ip, country, region, city, path, user_agent, created_at
         FROM public.euro_page_visits
         ORDER BY created_at DESC
         LIMIT 5000`,
      );
      const enriched = await enrichVisitsGeo(visits);
      const summary = buildEuroVisitsSummary(enriched);
      res.json({ success: true, ...summary });
      return true;
    }

    if (action === "list_orders") {
      const orders = await adminQuery(
        `SELECT * FROM public.mro_euro_orders ORDER BY created_at DESC LIMIT 2000`,
      );
      res.json({ success: true, orders });
      return true;
    }

    if (action === "delete_order") {
      const id = clip(body.id, 64);
      if (!id) {
        res.status(400).json({ success: false, error: "ID inválido" });
        return true;
      }
      await adminQuery(`DELETE FROM public.mro_euro_orders WHERE id = $1`, [id]);
      res.json({ success: true });
      return true;
    }

    res.status(400).json({ success: false, error: "Ação inválida" });
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro interno";
    console.error("[euro-page-admin-native]", message);
    res.status(500).json({ success: false, error: message });
    return true;
  }
}