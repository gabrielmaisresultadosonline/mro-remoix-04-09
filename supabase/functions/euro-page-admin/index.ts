import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";
import { isAdminRequest } from "../_shared/require-admin.ts";
import { buildEuroVisitsSummary, type EuroVisitRow } from "../_shared/euro-visits.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Mesmas credenciais administrativas usadas pelos demais painéis (validadas só no servidor).
import { resolveMroAdminCredentials } from "../_shared/mro-admin-credentials.ts";
// Credenciais lidas somente do ambiente do servidor; nunca ficam no código.
const { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } = resolveMroAdminCredentials();
const RETENTION_DAYS = 90;
const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const geoCache = new Map<string, { country: string | null; region: string | null; city: string | null; at: number }>();

const clip = (v: unknown, n: number) => (v == null ? null : String(v).slice(0, n) || null);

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
  h: Headers,
  ip: string,
): Promise<{ country: string | null; region: string | null; city: string | null }> {
  let country = clip(h.get("cf-ipcountry") || h.get("x-vercel-ip-country"), 64);
  let region = clip(h.get("cf-region") || h.get("x-vercel-ip-country-region"), 100);
  let city = clip(h.get("cf-ipcity") || h.get("x-vercel-ip-city"), 100);
  if (country === "XX" || country === "T1") country = null;
  if ((region && city) || !ip || isPrivateIp(ip)) return { country, region, city };

  const cached = geoCache.get(ip);
  if (cached && Date.now() - cached.at < GEO_CACHE_TTL_MS) {
    return { country: country || cached.country, region: region || cached.region, city: city || cached.city };
  }

  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      const data = await res.json();
      if (data?.success) {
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

/** Preenche região/cidade em memória para visitas antigas gravadas sem geolocalização (com cache de 24h). */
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

  const resolvedMap = new Map<string, { country: string | null; region: string | null; city: string | null }>();
  await Promise.all(
    missingIps.map(async (ip) => {
      const geo = await resolveGeo(new Headers(), ip);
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

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const json = (d: unknown, status = 200) =>
    new Response(JSON.stringify(d), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const hasLegacyCreds = () =>
      String(body.email || "").trim().toLowerCase() === ADMIN_EMAIL && String(body.password || "") === ADMIN_PASSWORD;
    const isAdmin = async () => hasLegacyCreds() || (await isAdminRequest(req, body));

    const pageKey = body.page === "renddx" ? "renddx" : body.page === "descontoalunos" ? "descontoalunos" : "euro";

    if (action === "admin_login") return (await isAdmin()) ? json({ success: true }) : json({ success: false }, 401);

    if (action === "get_video") {
      const { data } = await supabase.from("euro_page_settings").select("video_url, hls_url, video_title")
        .eq("page_key", pageKey).order("updated_at", { ascending: false }).limit(1).maybeSingle();
      return json({ video_url: data?.video_url || null, hls_url: data?.hls_url || null, video_title: data?.video_title || null });
    }

    if (action === "set_video") {
      if (!(await isAdmin())) return json({ success: false, error: "Não autorizado" }, 401);
      const row = {
        video_url: clip(body.video_url, 500), hls_url: clip(body.hls_url, 500),
        video_title: clip(body.video_title, 200), updated_at: new Date().toISOString(), page_key: pageKey,
      };
      const { data: existing } = await supabase.from("euro_page_settings").select("id")
        .eq("page_key", pageKey).order("updated_at", { ascending: false }).limit(1).maybeSingle();
      const { error } = existing
        ? await supabase.from("euro_page_settings").update(row).eq("id", existing.id)
        : await supabase.from("euro_page_settings").insert(row);
      return error ? json({ success: false, error: error.message }, 500) : json({ success: true });
    }

    if (action === "track_visit") {
      const h = req.headers;
      const ip = (h.get("cf-connecting-ip") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "")
        .replace(/^::ffff:/, "")
        .trim();
      const geo = await resolveGeo(h, ip);
      await supabase.from("euro_page_visits").insert({
        ip: clip(ip, 64),
        country: geo.country,
        region: geo.region,
        city: geo.city,
        path: clip(body.path, 200) || "/instagram-nova-euro",
        user_agent: clip(h.get("user-agent"), 300),
      });
      // Retenção: apaga registros antigos.
      await supabase.from("euro_page_visits").delete()
        .lt("created_at", new Date(Date.now() - RETENTION_DAYS * 86400000).toISOString());
      return json({ success: true });
    }

    if (action === "list_visits") {
      if (!(await isAdmin())) return json({ success: false, error: "Não autorizado" }, 401);
      const { data, error } = await supabase.from("euro_page_visits")
        .select("id, ip, country, region, city, path, user_agent, created_at")
        .order("created_at", { ascending: false }).limit(500);
      if (error) return json({ success: false, error: error.message }, 500);
      return json({ success: true, visits: data || [] });
    }

    if (action === "visit_stats") {
      if (!(await isAdmin())) return json({ success: false, error: "Não autorizado" }, 401);
      const { data, error } = await supabase.from("euro_page_visits")
        .select("id, ip, country, region, city, path, user_agent, created_at")
        .order("created_at", { ascending: false }).limit(5000);
      if (error) return json({ success: false, error: error.message }, 500);
      const enriched = await enrichVisitsGeo((data || []) as EuroVisitRow[]);
      const summary = buildEuroVisitsSummary(enriched);
      return json({ success: true, ...summary });
    }

    if (action === "list_orders") {
      if (!(await isAdmin())) return json({ success: false, error: "Não autorizado" }, 401);
      const { data, error } = await supabase.from("mro_euro_orders")
        .select("*").order("created_at", { ascending: false }).limit(2000);
      if (error) return json({ success: false, error: error.message }, 500);
      return json({ success: true, orders: data || [] });
    }

    if (action === "delete_order") {
      if (!(await isAdmin())) return json({ success: false, error: "Não autorizado" }, 401);
      const id = clip(body.id, 64);
      if (!id) return json({ success: false, error: "ID inválido" }, 400);
      const { error } = await supabase.from("mro_euro_orders").delete().eq("id", id);
      if (error) return json({ success: false, error: error.message }, 500);
      return json({ success: true });
    }

    return json({ success: false, error: "Ação inválida" }, 400);
  } catch (e) {
    return json({ success: false, error: e instanceof Error ? e.message : "Erro" }, 500);
  }
});
