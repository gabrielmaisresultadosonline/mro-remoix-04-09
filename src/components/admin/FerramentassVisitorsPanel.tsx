import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAdminSessionToken } from "@/lib/adminConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Clock,
  Eye,
  Globe,
  Instagram,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { isValidPixelId } from "@/lib/ferramentassTracking";

interface RegionMetric {
  region: string;
  visits: number;
  uniqueIps: number;
  instagramClicks: number;
  whatsappClicks: number;
  lastAccess: string;
}

interface VisitorMetric {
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

interface StatsTotals {
  visits: number;
  uniqueVisitors: number;
  instagramPeople: number;
  instagramClicks: number;
  instagramSiteClicks: number;
  whatsappPeople: number;
  whatsappClicks: number;
  whatsappSiteClicks: number;
  topRegion: RegionMetric | null;
  lastAccess: string | null;
}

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

export default function FerramentassVisitorsPanel() {
  const [loading, setLoading] = useState(true);
  const [savingPixel, setSavingPixel] = useState(false);
  const [error, setError] = useState("");

  const [pixelId, setPixelId] = useState("");
  const [pixelEnabled, setPixelEnabled] = useState(false);

  const [totals, setTotals] = useState<StatsTotals | null>(null);
  const [regions, setRegions] = useState<RegionMetric[]>([]);
  const [visitors, setVisitors] = useState<VisitorMetric[]>([]);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "instagram" | "whatsapp">("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = getAdminSessionToken();
      const { data, error: invokeError } = await supabase.functions.invoke("ferramentass-visitors", {
        headers: token ? { "x-admin-token": token } : undefined,
        body: { action: "admin_stats", admin_token: token },
      });
      if (invokeError || !data?.success) {
        throw new Error(data?.error || invokeError?.message || "Não foi possível carregar visitantes");
      }
      setPixelId(String(data.pixel_id ?? ""));
      setPixelEnabled(data.pixel_enabled === true);
      setTotals(data.totals ?? null);
      setRegions(Array.isArray(data.regions) ? data.regions : []);
      setVisitors(Array.isArray(data.visitors) ? data.visitors : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar visitantes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => clearInterval(timer);
  }, [load]);

  const handleSavePixel = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pixelId.trim();
    if ((trimmed && !isValidPixelId(trimmed)) || (pixelEnabled && !trimmed)) {
      toast.error("Informe um ID de Meta Pixel válido (apenas números, 5 a 30 dígitos).");
      return;
    }
    setSavingPixel(true);
    try {
      const token = getAdminSessionToken();
      const { data, error: invokeError } = await supabase.functions.invoke("ferramentass-visitors", {
        headers: token ? { "x-admin-token": token } : undefined,
        body: {
          action: "save_pixel",
          pixel_id: trimmed,
          pixel_enabled: pixelEnabled,
          admin_token: token,
        },
      });
      if (invokeError || !data?.success) {
        throw new Error(data?.error || invokeError?.message || "Erro ao salvar Pixel");
      }
      setPixelId(String(data.pixel_id ?? ""));
      setPixelEnabled(data.pixel_enabled === true);
      toast.success("Configuração do Meta Pixel da página /ferramentass salva!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar Pixel");
    } finally {
      setSavingPixel(false);
    }
  };

  const filteredVisitors = visitors.filter((v) => {
    if (filter === "instagram" && v.instagramClicks + v.instagramSiteClicks === 0) return false;
    if (filter === "whatsapp" && v.whatsappClicks + v.whatsappSiteClicks === 0) return false;
    if (!search.trim()) return true;
    const haystack = `${v.ip} ${v.regionLabel} ${v.city ?? ""} ${v.country ?? ""}`.toLowerCase();
    return haystack.includes(search.trim().toLowerCase());
  });

  return (
    <section className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Visitantes — /ferramentass</h2>
          <p className="text-sm text-muted-foreground">
            Acompanhamento de visitas, cliques no Instagram e WhatsApp, regiões por IP e Meta Pixel.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Meta Pixel Config */}
      <form onSubmit={handleSavePixel} className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">Meta Pixel da página /ferramentass</h3>
            <p className="text-xs text-muted-foreground">
              Dispara PageView na visita, ViewContent ao abrir uma ferramenta e Lead ao clicar em “Acessar o site completo”.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="ferramentass-pixel-enabled" checked={pixelEnabled} onCheckedChange={setPixelEnabled} />
            <Label htmlFor="ferramentass-pixel-enabled" className="text-sm font-medium">
              {pixelEnabled ? "Pixel ativo" : "Pixel desativado"}
            </Label>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1 w-full space-y-1.5">
            <Label htmlFor="ferramentass-pixel-id">ID do Meta Pixel</Label>
            <Input
              id="ferramentass-pixel-id"
              placeholder="Ex.: 569414052132145"
              value={pixelId}
              onChange={(e) => setPixelId(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <Button type="submit" disabled={savingPixel} className="w-full sm:w-auto">
            {savingPixel ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
            Salvar Pixel
          </Button>
        </div>
      </form>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>Total de Visitas</span>
            <Eye className="h-4 w-4" />
          </div>
          <p className="text-3xl font-extrabold">{totals?.visits ?? 0}</p>
          <p className="text-xs text-muted-foreground">
            {totals?.uniqueVisitors ?? 0} visitantes únicos · Último acesso: {formatBrDateTime(totals?.lastAccess)}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>Cliques Instagram</span>
            <Instagram className="h-4 w-4" />
          </div>
          <p className="text-3xl font-extrabold">{totals?.instagramPeople ?? 0}</p>
          <p className="text-xs text-muted-foreground">
            pessoas · {totals?.instagramClicks ?? 0} aberturas · {totals?.instagramSiteClicks ?? 0} site completo
          </p>
        </div>

        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-semibold uppercase">
            <span>Cliques WhatsApp (ZAP)</span>
            <MessageCircle className="h-4 w-4" />
          </div>
          <p className="text-3xl font-extrabold">{totals?.whatsappPeople ?? 0}</p>
          <p className="text-xs text-muted-foreground">
            pessoas · {totals?.whatsappClicks ?? 0} aberturas · {totals?.whatsappSiteClicks ?? 0} site completo
          </p>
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

      {/* Regions ranking */}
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
                  <p className="text-sm font-bold truncate">
                    #{idx + 1} {r.region}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    IG: {r.instagramClicks} · ZAP: {r.whatsappClicks} · Último: {formatBrDateTime(r.lastAccess)}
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

      {/* Visitor Log Table */}
      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold">Acessos por IP e último horário</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                aria-label="Buscar IP ou região"
                placeholder="Buscar IP, região ou cidade"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 w-56"
              />
            </div>
            <div className="flex gap-1">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "instagram", label: "Instagram" },
                  { id: "whatsapp", label: "WhatsApp" },
                ] as const
              ).map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  size="sm"
                  variant={filter === item.id ? "default" : "outline"}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {loading && visitors.length === 0 ? (
          <div className="py-8 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : filteredVisitors.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">Nenhum visitante encontrado para este filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-muted-foreground text-left">
                  <th className="py-2.5 pr-4">IP</th>
                  <th className="py-2.5 pr-4">Região / Cidade</th>
                  <th className="py-2.5 pr-4">Visitas</th>
                  <th className="py-2.5 pr-4">Instagram</th>
                  <th className="py-2.5 pr-4">WhatsApp</th>
                  <th className="py-2.5">Último acesso</th>
                </tr>
              </thead>
              <tbody>
                {filteredVisitors.map((v) => {
                  const igTotal = v.instagramClicks + v.instagramSiteClicks;
                  const waTotal = v.whatsappClicks + v.whatsappSiteClicks;
                  return (
                    <tr key={v.key} className="border-b last:border-0">
                      <td className="py-3 pr-4 font-mono text-xs">{v.ip}</td>
                      <td className="py-3 pr-4">
                        <span className="font-medium block">{v.regionLabel}</span>
                        {v.city && <span className="text-xs text-muted-foreground">{v.city}</span>}
                      </td>
                      <td className="py-3 pr-4 font-semibold">{v.visits}</td>
                      <td className="py-3 pr-4">
                        {igTotal > 0 ? (
                          <Badge variant="default">
                            {v.instagramClicks} abrir · {v.instagramSiteClicks} site
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {waTotal > 0 ? (
                          <Badge variant="secondary">
                            {v.whatsappClicks} abrir · {v.whatsappSiteClicks} site
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 whitespace-nowrap text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                          {formatBrDateTime(v.lastAccess)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}