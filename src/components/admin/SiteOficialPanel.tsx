import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAdminSessionToken } from "@/lib/adminConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, CreditCard, Eye, Instagram, Laptop, MessageCircle, MousePointerClick, RefreshCw, Search, ShoppingCart, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

interface Metric { total: number; people: number; today: number; lastAt: string | null }
interface Totals {
  visits: Metric;
  valuesClicks: Metric;
  groupClicks: Metric;
  noComputer: Metric;
  checkoutOpens: Metric;
  leads: { total: number; today: number; withBusiness: number; purchased: number };
  checkouts: { total: number; today: number };
  purchases: { total: number; today: number; revenue: number };
}
interface Region { region: string; visits: number; people: number; lastAccess: string }
interface Lead {
  id: string;
  instagram: string;
  whatsapp: string;
  has_business: boolean;
  ip: string | null;
  regionLabel: string;
  created_at: string;
  status: "purchased" | "checkout" | "lead";
  order: { username: string | null; email: string | null; plan_type: string | null; amount: number; created_at: string } | null;
}

const dateTime = (iso: string | null | undefined) => {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  } catch { return iso; }
};
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const phone = (d: string) => (d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d);

async function call(action: string, extra: Record<string, unknown> = {}) {
  const token = getAdminSessionToken();
  const { data, error } = await supabase.functions.invoke("site-oficial-api", {
    headers: token ? { "x-admin-token": token } : undefined,
    body: { action, admin_token: token, ...extra },
  });
  if (error || !data?.success) throw new Error(data?.error || error?.message || "Não foi possível carregar o Site Oficial");
  return data;
}

type Filter = "all" | "purchased" | "checkout" | "lead" | "business";

export default function SiteOficialPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await call("admin_stats");
      setTotals(data.totals ?? null);
      setRegions(Array.isArray(data.regions) ? data.regions : []);
      setLeads(Array.isArray(data.leads) ? data.leads : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => clearInterval(timer);
  }, [load]);

  const removeLead = async (lead: Lead) => {
    if (!window.confirm(`Remover o cadastro de @${lead.instagram}?`)) return;
    try {
      await call("delete_lead", { id: lead.id });
      toast.success("Cadastro removido");
      void load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao remover");
    }
  };

  const shown = leads.filter((l) => {
    if (filter === "business" ? !l.has_business : filter !== "all" && l.status !== filter) return false;
    const q = search.trim().toLowerCase();
    return !q || `${l.instagram} ${l.whatsapp} ${l.regionLabel} ${l.ip ?? ""} ${l.order?.username ?? ""} ${l.order?.email ?? ""}`.toLowerCase().includes(q);
  });

  const cards = totals
    ? [
        { icon: Eye, label: "Visitas no site", value: totals.visits.total, hint: `${totals.visits.people} pessoas · ${totals.visits.today} hoje`, pixel: "PageView" },
        { icon: MousePointerClick, label: "Clicaram em Saber dos valores", value: totals.valuesClicks.total, hint: `${totals.valuesClicks.people} pessoas · ${totals.valuesClicks.today} hoje` },
        { icon: MessageCircle, label: "Clicaram em Participar do grupo", value: totals.groupClicks.total, hint: `${totals.groupClicks.people} pessoas · ${totals.groupClicks.today} hoje` },
        { icon: Users, label: "Cadastros no grupo", value: totals.leads.total, hint: `${totals.leads.withBusiness} com empresa · ${totals.leads.today} hoje`, pixel: "Lead" },
        { icon: Laptop, label: "Sem computador (barrados)", value: totals.noComputer.total, hint: `${totals.noComputer.today} hoje` },
        { icon: ShoppingCart, label: "Iniciaram checkout", value: totals.checkouts.total, hint: `${totals.checkouts.today} hoje · ${totals.checkoutOpens.total} abriram a janela`, pixel: "CompleteRegistration" },
        { icon: CreditCard, label: "Compraram", value: totals.purchases.total, hint: `${money(totals.purchases.revenue)} · ${totals.purchases.today} hoje`, pixel: "Purchase" },
        { icon: CheckCircle2, label: "Cadastros do grupo que compraram", value: totals.leads.purchased, hint: "Compra aprovada vinculada ao cadastro" },
      ]
    : [];

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Todos" },
    { id: "purchased", label: "Compra aprovada" },
    { id: "checkout", label: "Checkout iniciado" },
    { id: "lead", label: "Só cadastro" },
    { id: "business", label: "Com empresa" },
  ];

  return (
    <section className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Site Oficial — /ferramentamropromo</h2>
          <p className="text-sm text-muted-foreground">Visitas, cliques, cadastros do grupo, checkouts e compras da página, atualizados a cada 30 segundos.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      {error && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <c.icon className="h-5 w-5 text-primary" />
              {c.pixel && <Badge variant="outline" className="text-[10px]">Pixel: {c.pixel}</Badge>}
            </div>
            <p className="mt-2 text-3xl font-bold">{c.value}</p>
            <p className="text-sm font-medium">{c.label}</p>
            <p className="text-xs text-muted-foreground">{c.hint}</p>
          </div>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        Vínculo com o Pixel da Meta: a visita envia PageView, o cadastro salvo no quiz do grupo envia Lead, o cadastro de compra envia CompleteRegistration e a compra aprovada envia Purchase.
        Checkouts e compras são os mesmos pedidos que aparecem em /instagram-nova-admin com a tarja BLACK PROMO.
      </p>

      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold">Cadastros do grupo ({shown.length})</h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar Instagram, WhatsApp, região…" className="pl-9" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <Button key={f.id} size="sm" variant={filter === f.id ? "default" : "outline"} onClick={() => setFilter(f.id)}>{f.label}</Button>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Instagram</th>
                <th className="py-2 pr-3">WhatsApp</th>
                <th className="py-2 pr-3">Empresa</th>
                <th className="py-2 pr-3">Situação</th>
                <th className="py-2 pr-3">Região / IP</th>
                <th className="py-2 pr-3">Cadastro</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-border/50 align-top">
                  <td className="py-2 pr-3">
                    <a href={`https://instagram.com/${l.instagram}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium hover:underline">
                      <Instagram className="h-3.5 w-3.5" />@{l.instagram}
                    </a>
                  </td>
                  <td className="py-2 pr-3">
                    <a href={`https://wa.me/55${l.whatsapp}`} target="_blank" rel="noopener noreferrer" className="hover:underline">{phone(l.whatsapp)}</a>
                  </td>
                  <td className="py-2 pr-3">{l.has_business ? "Sim" : "Não"}</td>
                  <td className="py-2 pr-3">
                    {l.status === "purchased" ? (
                      <Badge className="bg-green-600 text-white hover:bg-green-600">COMPRA APROVADA</Badge>
                    ) : l.status === "checkout" ? (
                      <Badge variant="secondary">Checkout iniciado</Badge>
                    ) : (
                      <Badge variant="outline">Cadastro</Badge>
                    )}
                    {l.order && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {l.order.username ?? l.order.email} · {l.order.plan_type === "lifetime" ? "Vitalício" : "Anual"} · {money(l.order.amount)}
                      </p>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-xs">{l.regionLabel}<br /><span className="text-muted-foreground">{l.ip ?? "—"}</span></td>
                  <td className="py-2 pr-3 text-xs whitespace-nowrap">{dateTime(l.created_at)}</td>
                  <td className="py-2 text-right">
                    <Button size="icon" variant="ghost" aria-label={`Remover @${l.instagram}`} onClick={() => void removeLead(l)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr><td colSpan={7} className="py-6 text-center text-muted-foreground">{loading ? "Carregando…" : "Nenhum cadastro encontrado."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-3">
        <h3 className="text-base font-bold">Visitas por região</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Região</th><th className="py-2 pr-3">Visitas</th><th className="py-2 pr-3">Pessoas</th><th className="py-2">Último acesso</th>
              </tr>
            </thead>
            <tbody>
              {regions.map((r) => (
                <tr key={r.region} className="border-b border-border/50">
                  <td className="py-2 pr-3">{r.region}</td><td className="py-2 pr-3">{r.visits}</td><td className="py-2 pr-3">{r.people}</td><td className="py-2 text-xs">{dateTime(r.lastAccess)}</td>
                </tr>
              ))}
              {!regions.length && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">Sem visitas registradas ainda.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
