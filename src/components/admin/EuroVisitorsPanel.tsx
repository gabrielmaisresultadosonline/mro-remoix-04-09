import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAdminSessionToken } from "@/lib/adminConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Activity, Clock, ExternalLink, Eye, Globe, Loader2, MapPin, RefreshCw, Search, Users } from "lucide-react";
import type { EuroRecentVisit, EuroRegionMetric, EuroVisitorMetric, EuroVisitsSummary } from "../../../supabase/functions/_shared/euro-visits";

function formatBrDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function EuroVisitorsPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [live, setLive] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [totals, setTotals] = useState<EuroVisitsSummary["totals"] | null>(null);
  const [regions, setRegions] = useState<EuroRegionMetric[]>([]);
  const [visitors, setVisitors] = useState<EuroVisitorMetric[]>([]);
  const [recentVisits, setRecentVisits] = useState<EuroRecentVisit[]>([]);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"realtime" | "ips">("realtime");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const token = getAdminSessionToken();
      const { data, error: invokeError } = await supabase.functions.invoke("euro-page-admin", {
        headers: token ? { "x-admin-token": token } : undefined,
        body: { action: "visit_stats", admin_token: token },
      });
      if (invokeError || !data?.success) {
        throw new Error(data?.error || invokeError?.message || "Não foi possível carregar as visitas da página Euro");
      }
      setTotals(data.totals ?? null);
      setRegions(Array.isArray(data.regions) ? data.regions : []);
      setVisitors(Array.isArray(data.visitors) ? data.visitors : []);
      setRecentVisits(Array.isArray(data.recentVisits) ? data.recentVisits : []);
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar visitas Euro");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => void load(true), 10000);
    return () => clearInterval(timer);
  }, [live, load]);

  const query = search.trim().toLowerCase();
  const filteredRecent = recentVisits.filter((v) =>
    !query || `${v.ip} ${v.regionLabel} ${v.city ?? ""} ${v.country ?? ""} ${v.path}`.toLowerCase().includes(query),
  );
  const filteredIps = visitors.filter((v) =>
    !query || `${v.ip} ${v.regionLabel} ${v.city ?? ""} ${v.country ?? ""} ${v.lastPath}`.toLowerCase().includes(query),
  );

  return (
    <section className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Euro — /instagram-nova-euro</h2>
          <p className="text-sm text-muted-foreground">
            Visitas, IPs, regiões e acessos em tempo real da página Euro. Atualizado: {formatBrDateTime(lastSyncedAt)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant={live ? "default" : "outline"} onClick={() => setLive((v) => !v)}>
            <Activity className={`h-4 w-4 mr-1.5 ${live ? "animate-pulse" : ""}`} />
            {live ? "Tempo real (10s)" : "Tempo real pausado"}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href="/instagram-nova-euro" target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4 mr-1.5" />
              Abrir página
            </a>
          </Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>Acessos últimos 5 min</span>
            <Activity className="h-4 w-4 text-primary" />
          </div>
          <p className="text-3xl font-extrabold">{totals?.activeLast5MinIps ?? 0}</p>
          <p className="text-xs text-muted-foreground">
            IPs ativos agora · {totals?.activeLast5Min ?? 0} acessos recentes
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>Total de Visitas</span>
            <Eye className="h-4 w-4" />
          </div>
          <p className="text-3xl font-extrabold">{totals?.visits ?? 0}</p>
          <p className="text-xs text-muted-foreground">
            Hoje: {totals?.todayVisits ?? 0} · Último: {formatBrDateTime(totals?.lastAccess)}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>IPs Únicos</span>
            <Users className="h-4 w-4" />
          </div>
          <p className="text-3xl font-extrabold">{totals?.uniqueIps ?? 0}</p>
          <p className="text-xs text-muted-foreground">Retenção de 90 dias no PostgreSQL</p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>Região que mais acessou</span>
            <MapPin className="h-4 w-4" />
          </div>
          <p className="text-lg font-extrabold leading-snug truncate" title={totals?.topRegion?.region ?? "Sem acessos"}>
            {totals?.topRegion?.region ?? "Sem acessos ainda"}
          </p>
          <p className="text-xs text-muted-foreground">
            {totals?.topRegion
              ? `${totals.topRegion.visits} visitas · ${totals.topRegion.uniqueIps} IPs únicos`
              : "Aguardando primeiras visitas"}
          </p>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-primary" />
          <h3 className="text-base font-bold">Regiões com mais acessos (por IP)</h3>
        </div>
        {regions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma região registrada até o momento.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {regions.slice(0, 12).map((r, idx) => (
              <div key={r.region} className="rounded-lg border p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">#{idx + 1} {r.region}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.uniqueIps} IPs · Último: {formatBrDateTime(r.lastAccess)}
                  </p>
                </div>
                <Badge variant={idx === 0 ? "default" : "secondary"} className="shrink-0">
                  {r.visits} {r.visits === 1 ? "visita" : "visitas"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold">
            {viewMode === "realtime" ? "Acessos em tempo real" : "Visitantes agrupados por IP"}
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                aria-label="Buscar IP, país, região ou cidade"
                placeholder="Buscar IP, região ou cidade"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 w-56"
              />
            </div>
            <div className="flex gap-1">
              <Button type="button" size="sm" variant={viewMode === "realtime" ? "default" : "outline"} onClick={() => setViewMode("realtime")}>
                Tempo real ({filteredRecent.length})
              </Button>
              <Button type="button" size="sm" variant={viewMode === "ips" ? "default" : "outline"} onClick={() => setViewMode("ips")}>
                Por IP ({filteredIps.length})
              </Button>
            </div>
          </div>
        </div>

        {loading && recentVisits.length === 0 ? (
          <div className="py-8 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : viewMode === "realtime" ? (
          filteredRecent.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">Nenhum acesso registrado ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-muted-foreground text-left">
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">IP</th>
                    <th className="py-2.5 pr-4">Região / Cidade / País</th>
                    <th className="py-2.5 pr-4">Página</th>
                    <th className="py-2.5">Horário do acesso</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecent.map((v) => (
                    <tr key={v.id} className="border-b last:border-0">
                      <td className="py-3 pr-4">
                        <Badge variant={v.activeNow ? "default" : "secondary"}>
                          {v.activeNow ? "Agora" : "Recente"}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{v.ip}</td>
                      <td className="py-3 pr-4 font-medium">{v.regionLabel}</td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">{v.path}</td>
                      <td className="py-3 whitespace-nowrap text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          {formatBrDateTime(v.created_at)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filteredIps.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">Nenhum IP encontrado para este filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground text-left">
                  <th className="py-2.5 pr-4">IP</th>
                  <th className="py-2.5 pr-4">Região / Cidade / País</th>
                  <th className="py-2.5 pr-4">Visitas</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Último acesso</th>
                </tr>
              </thead>
              <tbody>
                {filteredIps.map((v) => (
                  <tr key={v.key} className="border-b last:border-0">
                    <td className="py-3 pr-4 font-mono text-xs">{v.ip}</td>
                    <td className="py-3 pr-4 font-medium">{v.regionLabel}</td>
                    <td className="py-3 pr-4 font-semibold">{v.visits}</td>
                    <td className="py-3 pr-4">
                      <Badge variant={v.activeNow ? "default" : "secondary"}>
                        {v.activeNow ? "Ativo (<5m)" : "Visitou"}
                      </Badge>
                    </td>
                    <td className="py-3 whitespace-nowrap text-xs">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        {formatBrDateTime(v.lastAccess)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}