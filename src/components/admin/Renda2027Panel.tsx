import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAdminSessionToken } from "@/lib/adminConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Copy, Eye, Laptop, Link2, MessageCircle, RefreshCw, Save, Search, Smartphone, Trash2, Users } from "lucide-react";
import { toast } from "sonner";

interface Totals {
  visits: number; visitors: number; visitsToday: number;
  leads: number; leadsToday: number;
  withComputer: number; withoutComputer: number; groupReleased: number;
  purchased: number; checkout: number;
}
interface Lead {
  id: string;
  nome: string;
  email: string;
  whatsapp: string;
  tem_computador: boolean;
  group_released: boolean;
  ip: string | null;
  regionLabel: string;
  created_at: string;
  status: "purchased" | "checkout" | "lead";
  order: { username: string | null; email: string | null; plan_type: string | null; amount: number; created_at: string } | null;
}

const PAGE_URL = "https://maisresultadosonline.com.br/extraoficialrend";

const dateTime = (iso: string) => {
  try {
    return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  } catch { return iso; }
};
const money = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const phone = (d: string) => (d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d);

async function call(action: string, extra: Record<string, unknown> = {}) {
  const token = getAdminSessionToken();
  const { data, error } = await supabase.functions.invoke("renda2027-api", {
    headers: token ? { "x-admin-token": token } : undefined,
    body: { action, admin_token: token, ...extra },
  });
  if (error || !data?.success) throw new Error(data?.error || error?.message || "Não foi possível carregar a Renda 2027");
  return data;
}

type Filter = "all" | "computer" | "nocomputer" | "purchased";

export default function Renda2027Panel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [groupLink, setGroupLink] = useState("");
  const [linkDirty, setLinkDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async (keepLink = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await call("admin_stats");
      setTotals(data.totals ?? null);
      setLeads(Array.isArray(data.leads) ? data.leads : []);
      if (!keepLink) setGroupLink(data.group_link ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao carregar");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    // Não troca o link enquanto ele está sendo digitado.
    const timer = setInterval(() => void load(true), 30000);
    return () => clearInterval(timer);
  }, [load]);

  const saveLink = async () => {
    setSaving(true);
    try {
      const data = await call("save_settings", { group_link: groupLink.trim() });
      setGroupLink(data.group_link ?? "");
      setLinkDirty(false);
      toast.success("Link do grupo salvo");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar o link");
    } finally {
      setSaving(false);
    }
  };

  const removeLead = async (lead: Lead) => {
    if (!window.confirm(`Remover o cadastro de ${lead.nome}?`)) return;
    try {
      await call("delete_lead", { id: lead.id });
      toast.success("Cadastro removido");
      void load(linkDirty);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao remover");
    }
  };

  const copyPage = async () => {
    try { await navigator.clipboard.writeText(PAGE_URL); toast.success("Link da página copiado"); }
    catch { toast.error("Não foi possível copiar"); }
  };

  const shown = leads.filter((l) => {
    if (filter === "computer" && !l.tem_computador) return false;
    if (filter === "nocomputer" && l.tem_computador) return false;
    if (filter === "purchased" && l.status !== "purchased") return false;
    const q = search.trim().toLowerCase();
    return !q || `${l.nome} ${l.email} ${l.whatsapp} ${l.regionLabel} ${l.order?.username ?? ""}`.toLowerCase().includes(q);
  });

  const cards = totals
    ? [
        { icon: Eye, label: "Visitas na página", value: totals.visits, hint: `${totals.visitors} pessoas · ${totals.visitsToday} hoje` },
        { icon: Users, label: "Cadastros", value: totals.leads, hint: `${totals.leadsToday} hoje` },
        { icon: Laptop, label: "Têm notebook ou computador", value: totals.withComputer, hint: `${totals.groupReleased} receberam o link do grupo` },
        { icon: Smartphone, label: "Sem notebook (não receberam o link)", value: totals.withoutComputer, hint: "Ficaram cadastrados, sem o grupo" },
        { icon: CheckCircle2, label: "Compraram depois do cadastro", value: totals.purchased, hint: `${totals.checkout} iniciaram a compra e não pagaram` },
      ]
    : [];

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "Todos" },
    { id: "computer", label: "Com notebook" },
    { id: "nocomputer", label: "Sem notebook" },
    { id: "purchased", label: "Compra aprovada" },
  ];

  return (
    <section className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Renda 2027 — /extraoficialrend</h2>
          <p className="text-sm text-muted-foreground">Cadastros do quiz, quem tem notebook, quem recebeu o grupo e quem comprou depois. Atualiza a cada 30 segundos.</p>
        </div>
        <Button variant="outline" onClick={() => void load(linkDirty)} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      {error && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border bg-card p-4">
            <c.icon className="h-5 w-5 text-primary" />
            <p className="mt-2 text-3xl font-bold">{c.value}</p>
            <p className="text-sm font-medium">{c.label}</p>
            <p className="text-xs text-muted-foreground">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-4">
        <h3 className="flex items-center gap-2 text-base font-bold"><Link2 className="h-4 w-4" /> Links</h3>
        <div className="space-y-2">
          <Label htmlFor="renda2027-group">Link do grupo do WhatsApp (aparece no final do cadastro)</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="renda2027-group"
              value={groupLink}
              onChange={(e) => { setGroupLink(e.target.value); setLinkDirty(true); }}
              placeholder="https://chat.whatsapp.com/..."
              maxLength={500}
            />
            <Button onClick={() => void saveLink()} disabled={saving}>
              <Save className="h-4 w-4 mr-2" /> {saving ? "Salvando…" : "Salvar"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Só quem responde que tem notebook, computador de mesa ou MacBook recebe este link. Sem link salvo, a pessoa vê que o grupo será liberado em breve.</p>
        </div>
        <div className="space-y-2">
          <Label>Link da página</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <a href={PAGE_URL} target="_blank" rel="noopener noreferrer" className="break-all text-sm font-medium underline underline-offset-4">{PAGE_URL}</a>
            <Button size="sm" variant="outline" onClick={() => void copyPage()}><Copy className="h-4 w-4 mr-2" /> Copiar</Button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold">Cadastros ({shown.length})</h3>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar nome, e-mail, WhatsApp…" className="pl-9" />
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
                <th className="py-2 pr-3">Nome</th>
                <th className="py-2 pr-3">E-mail</th>
                <th className="py-2 pr-3">WhatsApp</th>
                <th className="py-2 pr-3">Notebook</th>
                <th className="py-2 pr-3">Situação</th>
                <th className="py-2 pr-3">Região / IP</th>
                <th className="py-2 pr-3">Cadastro</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => (
                <tr key={l.id} className="border-b border-border/50 align-top">
                  <td className="py-2 pr-3 font-medium">{l.nome}</td>
                  <td className="py-2 pr-3 break-all">{l.email}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">
                    <a href={`https://wa.me/55${l.whatsapp}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                      <MessageCircle className="h-3.5 w-3.5" />{phone(l.whatsapp)}
                    </a>
                  </td>
                  <td className="py-2 pr-3">
                    {l.tem_computador ? <Badge variant="secondary">Tem</Badge> : <Badge variant="destructive">Não tem</Badge>}
                    <p className="mt-1 text-xs text-muted-foreground">{l.group_released ? "Recebeu o link do grupo" : "Não recebeu o link"}</p>
                  </td>
                  <td className="py-2 pr-3">
                    {l.status === "purchased" ? (
                      <Badge className="bg-green-600 text-white hover:bg-green-600">COMPRA APROVADA</Badge>
                    ) : l.status === "checkout" ? (
                      <Badge variant="secondary">Compra iniciada</Badge>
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
                    <Button size="icon" variant="ghost" aria-label={`Remover ${l.nome}`} onClick={() => void removeLead(l)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!shown.length && (
                <tr><td colSpan={8} className="py-6 text-center text-muted-foreground">{loading ? "Carregando…" : "Nenhum cadastro encontrado."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          "Compra aprovada" aparece quando um pedido pago do /instagram-nova-admin, feito depois do cadastro, tem o mesmo e-mail ou o mesmo WhatsApp.
        </p>
      </div>
    </section>
  );
}
