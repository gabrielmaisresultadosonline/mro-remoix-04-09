export interface EuroVisitRow {
  id: string;
  ip: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  path: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface EuroRegionMetric {
  region: string;
  visits: number;
  uniqueIps: number;
  lastAccess: string;
}

export interface EuroVisitorMetric {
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

export interface EuroRecentVisit {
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
}

export interface EuroVisitsSummary {
  totals: {
    visits: number;
    uniqueIps: number;
    activeLast5Min: number;
    activeLast5MinIps: number;
    todayVisits: number;
    topRegion: EuroRegionMetric | null;
    lastAccess: string | null;
  };
  regions: EuroRegionMetric[];
  visitors: EuroVisitorMetric[];
  recentVisits: EuroRecentVisit[];
}

export const EURO_ACTIVE_WINDOW_MS = 5 * 60 * 1000;

export function formatEuroRegionLabel(
  region: string | null | undefined,
  city: string | null | undefined,
  country: string | null | undefined,
): string {
  const parts = [city, region, country].map((p) => (p ?? "").trim()).filter(Boolean);
  if (parts.length) return parts.join(", ");
  return "Região não identificada";
}

export function formatEuroRegionGroup(
  region: string | null | undefined,
  city: string | null | undefined,
  country: string | null | undefined,
): string {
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

export function buildEuroVisitsSummary(
  visits: EuroVisitRow[],
  nowMs = Date.now(),
): EuroVisitsSummary {
  const sorted = [...visits].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const activeCutoff = nowMs - EURO_ACTIVE_WINDOW_MS;
  const todayKey = brazilDayKey(nowMs);

  const uniqueIps = new Set<string>();
  const activeIps = new Set<string>();
  let activeLast5Min = 0;
  let todayVisits = 0;

  const regionMap = new Map<
    string,
    { region: string; visits: number; ips: Set<string>; lastAccess: string }
  >();

  const visitorMap = new Map<string, EuroVisitorMetric>();
  const recentVisits: EuroRecentVisit[] = [];

  for (const row of sorted) {
    const ip = row.ip?.trim() || "Não identificado";
    const personKey = row.ip?.trim() || `anon:${row.id}`;
    const ts = Date.parse(row.created_at);
    const activeNow = Number.isFinite(ts) && ts >= activeCutoff;
    const regionLabel = formatEuroRegionLabel(row.region, row.city, row.country);
    const regionGroup = formatEuroRegionGroup(row.region, row.city, row.country);
    const path = row.path?.trim() || "/instagram-nova-euro";

    uniqueIps.add(personKey);
    if (activeNow) {
      activeLast5Min++;
      activeIps.add(personKey);
    }
    if (Number.isFinite(ts) && brazilDayKey(ts) === todayKey) {
      todayVisits++;
    }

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

    const reg = regionMap.get(regionGroup) ?? {
      region: regionGroup,
      visits: 0,
      ips: new Set<string>(),
      lastAccess: row.created_at,
    };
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
      if (row.created_at < existing.firstAccess) {
        existing.firstAccess = row.created_at;
      }
      if ((!existing.region || !existing.city) && (row.region || row.city || row.country)) {
        existing.country = existing.country || row.country;
        existing.region = existing.region || row.region;
        existing.city = existing.city || row.city;
        existing.regionLabel = formatEuroRegionLabel(existing.region, existing.city, existing.country);
      }
    }
  }

  const regions: EuroRegionMetric[] = [...regionMap.values()]
    .map((r) => ({
      region: r.region,
      visits: r.visits,
      uniqueIps: r.ips.size,
      lastAccess: r.lastAccess,
    }))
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