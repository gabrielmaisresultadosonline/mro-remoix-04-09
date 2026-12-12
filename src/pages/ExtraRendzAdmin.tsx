import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarDays, ExternalLink, Eye, Loader2, Lock, LogOut, RefreshCw, Save, Search, Users, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAdminSessionToken, logoutAdmin } from "@/lib/adminConfig";
import { extraRendzCall, extraRendzLogin, type ExtraRendzStats } from "@/lib/extraRendzClient";
import {
  EXTRA_RENDZ_DEFAULT_EVENT_DATE,
  EXTRA_RENDZ_LOGO_URL,
  formatExtraRendzEventDate,
  isValidExtraRendzEventDate,
  isValidExtraRendzGroupLink,
  isValidExtraRendzPixelId,
} from "../../server/src/extrarendz/rules";
import logoMro from "@/assets/logo-mro.png";

type Tab = "cadastros" | "visitas" | "configuracoes";

const formatDateTime = (value: string) => new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
}).format(new Date(value));

export default function ExtraRendzAdmin() {
  const [session, setSession] = useState(() => getAdminSessionToken());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState<ExtraRendzStats | null>(null);
  const [eventDate, setEventDate] = useState(EXTRA_RENDZ_DEFAULT_EVENT_DATE);
  const [groupLink, setGroupLink] = useState("");
  const [pixelId, setPixelId] = useState("569414052132145");
  const [pixelEnabled, setPixelEnabled] = useState(true);
  const [tab, setTab] = useState<Tab>("cadastros");
  const [search, setSearch] = useState("");
  const [deviceFilter, setDeviceFilter] = useState<"todos" | "computador" | "sem-computador">("todos");
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await extraRendzCall<ExtraRendzStats>({ action: "stats" }, true);
      setStats(data);
      setEventDate(isValidExtraRendzEventDate(data.event_date) ? data.event_date : EXTRA_RENDZ_DEFAULT_EVENT_DATE);
      setGroupLink(typeof data.group_link === "string" ? data.group_link : "");
      setPixelId(typeof data.pixel_id === "string" ? data.pixel_id : "569414052132145");
      setPixelEnabled(data.pixel_enabled === true);
      setLastUpdate(new Date());
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao carregar os dados";
      if (message === "Unauthorized") {
        await logoutAdmin();
        setSession(null);
        toast.error("Sua sessão expirou. Entre novamente.");
      } else {
        toast.error(message);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = "Admin | Extra Rendz";
  }, []);

  useEffect(() => {
    if (!session) return;
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [session, load]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoginBusy(true);
    try {
      await extraRendzLogin(email, password);
      setPassword("");
      setSession(getAdminSessionToken());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar");
    } finally {
      setLoginBusy(false);
    }
  };

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidExtraRendzEventDate(eventDate)) {
      toast.error("Informe uma data válida para a live.");
      return;
    }
    const cleanLink = groupLink.trim();
    if (!isValidExtraRendzGroupLink(cleanLink)) {
      toast.error("Use um link de grupo válido começando com https://");
      return;
    }
    const cleanPixelId = pixelId.trim();
    if (!isValidExtraRendzPixelId(cleanPixelId)) {
      toast.error("Informe um ID de Pixel válido com 5 a 30 números.");
      return;
    }
    setSaving(true);
    try {
      await extraRendzCall({ action: "save_settings", event_date: eventDate, group_link: cleanLink, pixel_id: cleanPixelId, pixel_enabled: pixelEnabled }, true);
      setGroupLink(cleanLink);
      setPixelId(cleanPixelId);
      toast.success("Data, grupo e Pixel salvos no banco.");
      await load(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSaving(false);
    }
  };

  const filteredLeads = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (stats?.leads || []).filter((lead) => {
      const matchesDevice = deviceFilter === "todos" || (deviceFilter === "computador" ? lead.tem_computador : !lead.tem_computador);
      const matchesSearch = !query || `${lead.nome} ${lead.email} ${lead.whatsapp}`.toLowerCase().includes(query);
      return matchesDevice && matchesSearch;
    });
  }, [stats, search, deviceFilter]);

  const filteredVisits = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (stats?.visits || []).filter((visit) => !query || `${visit.ip || ""} ${visit.visitor_id}`.toLowerCase().includes(query));
  }, [stats, search]);

  const logo = (
    <img
      src={EXTRA_RENDZ_LOGO_URL}
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.src = logoMro;
      }}
      alt="MRO"
      className="h-11 w-auto object-contain"
    />
  );

  if (!session) {
    return (
      <main className="extrarendz-theme grid min-h-[100dvh] place-items-center bg-background px-4 py-10 text-foreground">
        <form onSubmit={login} className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl sm:p-8">
          <div className="mb-7 text-center">
            <div className="mb-5 flex justify-center">{logo}</div>
            <Lock className="mx-auto mb-3 h-7 w-7 text-primary" />
            <h1 className="text-2xl font-extrabold">Extra Rendz Admin</h1>
            <p className="mt-2 text-sm text-muted-foreground">Use o mesmo acesso dos outros painéis.</p>
          </div>
          <div className="space-y-4">
            <label className="block text-sm font-semibold">E-mail
              <Input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 h-12 bg-secondary" />
            </label>
            <label className="block text-sm font-semibold">Senha
              <Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-12 bg-secondary" />
            </label>
            <Button type="submit" disabled={loginBusy} className="h-12 w-full text-base font-extrabold">
              {loginBusy && <Loader2 className="mr-2 h-5 w-5 animate-spin" />} Entrar
            </Button>
            <Button asChild variant="ghost" className="w-full"><Link to="/extrarendz"><ArrowLeft className="mr-2 h-4 w-4" /> Voltar à página</Link></Button>
          </div>
        </form>
      </main>
    );
  }

  const totals = stats?.totals;
  const cards = [
    { label: "Visitas", value: totals?.visits, icon: Eye },
    { label: "Visitantes únicos", value: totals?.unique_visitors, icon: Users },
    { label: "Cadastros", value: totals?.leads, icon: UserCheck },
    { label: "Com computador", value: totals?.with_computer, icon: UserCheck },
    { label: "Links liberados", value: totals?.group_released, icon: ExternalLink },
    { label: "Sem computador", value: totals ? totals.leads - totals.with_computer : undefined, icon: Users },
  ];

  return (
    <main className="extrarendz-theme min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">{logo}<div><h1 className="text-xl font-extrabold sm:text-2xl">Extra Rendz</h1><p className="text-xs text-muted-foreground">Cadastros, visitas e evento</p></div></div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Atualizar</Button>
            <Button asChild variant="outline" size="sm"><Link to="/extrarendz" target="_blank">Abrir página <ExternalLink className="ml-2 h-4 w-4" /></Link></Button>
            <Button variant="ghost" size="sm" onClick={() => { void logoutAdmin(); setSession(null); }}><LogOut className="mr-2 h-4 w-4" /> Sair</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>Atualização automática a cada 15 segundos · Horários de Brasília</p>
          <p>{lastUpdate ? `Atualizado às ${lastUpdate.toLocaleTimeString("pt-BR")}` : "Carregando dados…"}</p>
        </div>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {cards.map((card) => (
            <article key={card.label} className="rounded-xl border border-border bg-card p-4 text-card-foreground">
              <card.icon className="mb-3 h-5 w-5 text-primary" />
              <p className="text-2xl font-extrabold sm:text-3xl">{card.value ?? "—"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{card.label}</p>
            </article>
          ))}
        </section>

        <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-card p-2 sm:flex sm:w-fit">
          <Button variant={tab === "cadastros" ? "default" : "ghost"} onClick={() => { setTab("cadastros"); setSearch(""); }}>Cadastros</Button>
          <Button variant={tab === "visitas" ? "default" : "ghost"} onClick={() => { setTab("visitas"); setSearch(""); }}>Visitas</Button>
          <Button variant={tab === "configuracoes" ? "default" : "ghost"} className="col-span-2" onClick={() => { setTab("configuracoes"); setSearch(""); }}>Configurações</Button>
        </div>

        {tab !== "configuracoes" && (
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Pesquisar" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={tab === "cadastros" ? "Pesquisar nome, e-mail ou WhatsApp" : "Pesquisar IP ou visitante"} className="h-11 bg-card pl-10" />
            </div>
            {tab === "cadastros" && (
              <select aria-label="Filtrar por dispositivo" value={deviceFilter} onChange={(event) => setDeviceFilter(event.target.value as typeof deviceFilter)} className="h-11 rounded-md border border-input bg-card px-3 text-sm text-foreground">
                <option value="todos">Todos os dispositivos</option>
                <option value="computador">Com computador</option>
                <option value="sem-computador">Só celular/tablet</option>
              </select>
            )}
          </div>
        )}

        {tab === "cadastros" && (
          <section className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
            <div className="border-b border-border p-4 sm:p-5"><h2 className="text-lg font-bold">Cadastros do evento</h2><p className="text-sm text-muted-foreground">{filteredLeads.length} registros nesta visualização</p></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-secondary text-xs uppercase tracking-wide text-muted-foreground"><tr>{["Nome", "Contato", "Dispositivo", "Grupo", "Cadastro"].map((heading) => <th key={heading} className="px-5 py-3 font-semibold">{heading}</th>)}</tr></thead>
                <tbody>
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id} className="border-t border-border">
                      <td className="px-5 py-4 font-semibold">{lead.nome}</td>
                      <td className="px-5 py-4"><p>{lead.email}</p><a href={`https://wa.me/55${lead.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block font-semibold text-primary hover:underline">{lead.whatsapp}</a></td>
                      <td className="px-5 py-4">{lead.tem_computador ? "Computador/notebook/Mac" : "Só celular/tablet"}</td>
                      <td className="px-5 py-4"><span className={lead.group_released ? "font-semibold text-primary" : "text-muted-foreground"}>{lead.group_released ? "Link liberado" : "Sem link automático"}</span></td>
                      <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">{formatDateTime(lead.created_at)}</td>
                    </tr>
                  ))}
                  {!filteredLeads.length && <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">{loading ? "Carregando cadastros…" : "Nenhum cadastro encontrado."}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "visitas" && (
          <section className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
            <div className="border-b border-border p-4 sm:p-5"><h2 className="text-lg font-bold">Visitas recentes</h2><p className="text-sm text-muted-foreground">Hoje: {totals?.visits_today ?? 0} · Últimas 500 visitas na lista</p></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-secondary text-xs uppercase tracking-wide text-muted-foreground"><tr>{["IP", "Visitante", "Navegador", "Horário"].map((heading) => <th key={heading} className="px-5 py-3 font-semibold">{heading}</th>)}</tr></thead>
                <tbody>
                  {filteredVisits.map((visit) => (
                    <tr key={visit.id} className="border-t border-border"><td className="px-5 py-4 font-mono text-xs">{visit.ip || "Não identificado"}</td><td className="px-5 py-4 font-mono text-xs">{visit.visitor_id.slice(0, 13)}…</td><td className="max-w-md truncate px-5 py-4 text-muted-foreground" title={visit.user_agent || ""}>{visit.user_agent || "Não identificado"}</td><td className="whitespace-nowrap px-5 py-4 text-muted-foreground">{formatDateTime(visit.created_at)}</td></tr>
                  ))}
                  {!filteredVisits.length && <tr><td colSpan={4} className="px-5 py-10 text-center text-muted-foreground">{loading ? "Carregando visitas…" : "Nenhuma visita encontrada."}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "configuracoes" && (
          <section className="grid gap-6 lg:grid-cols-[1fr_0.8fr]">
            <form onSubmit={saveSettings} className="space-y-5 rounded-xl border border-border bg-card p-5 text-card-foreground sm:p-6">
              <div><h2 className="text-xl font-extrabold">Configurações do evento</h2><p className="mt-1 text-sm text-muted-foreground">As alterações valem somente para /extrarendz e ficam salvas no banco de dados.</p></div>
              <label className="block text-sm font-bold">Data da live
                <Input type="date" required value={eventDate} onChange={(event) => setEventDate(event.target.value)} className="mt-2 h-12 bg-secondary" />
              </label>
              <label className="block text-sm font-bold">Link do grupo do WhatsApp
                <Input type="url" value={groupLink} onChange={(event) => setGroupLink(event.target.value)} placeholder="https://chat.whatsapp.com/…" className="mt-2 h-12 bg-secondary" />
              </label>
              <div className="border-t border-border pt-5">
                <h3 className="font-extrabold">Pixel da Meta</h3>
                <p className="mt-1 text-sm text-muted-foreground">O evento Lead é enviado somente após salvar o cadastro de quem tem computador. Quem não tem fica apenas no banco, sem Lead.</p>
                <label className="mt-4 block text-sm font-bold">ID do Pixel
                  <Input inputMode="numeric" value={pixelId} onChange={(event) => setPixelId(event.target.value.replace(/\D/g, "").slice(0, 30))} className="mt-2 h-12 bg-secondary" />
                </label>
                <label className="mt-4 flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={pixelEnabled} onChange={(event) => setPixelEnabled(event.target.checked)} className="h-4 w-4 accent-primary" /> Ativar Pixel nesta página</label>
              </div>
              <p className="rounded-lg bg-secondary p-3 text-xs leading-relaxed text-muted-foreground">Você pode deixar o link vazio e adicioná-lo depois. Os cadastros continuam sendo salvos; o grupo só é liberado automaticamente para quem tem computador quando há um link configurado. O Pixel respeita bloqueio regional, recusa e o sinal de privacidade do navegador.</p>
              <Button type="submit" disabled={saving} className="h-12 w-full font-extrabold sm:w-auto sm:px-8">{saving ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Save className="mr-2 h-5 w-5" />} Salvar no banco</Button>
            </form>
            <aside className="h-fit rounded-xl border border-primary/40 bg-card p-5 text-card-foreground sm:p-6">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Prévia na página</p>
              <CalendarDays className="mt-6 h-8 w-8 text-primary" />
              <p className="mt-4 text-sm font-bold uppercase tracking-wider text-muted-foreground">Live ao vivo</p>
              <p className="mt-2 text-2xl font-extrabold">{formatExtraRendzEventDate(eventDate)}</p>
              <p className="mt-4 text-sm text-muted-foreground">{groupLink.trim() ? "O grupo será liberado após o cadastro elegível." : "O grupo ainda não será liberado automaticamente."}</p>
            </aside>
          </section>
        )}
      </div>
    </main>
  );
}
