import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Globe2, Laptop, Loader2, Monitor, Radio, Users } from "lucide-react";
import logoMro from "@/assets/logo-mro.png";
import { extraRendzCall } from "@/lib/extraRendzClient";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  allowExtraRendzAdvertising,
  hasExtraRendzOptOut,
  initializeExtraRendzPixel,
  isExtraRendzLeadEligible,
  refuseExtraRendzAdvertising,
  reportExtraRendzLead,
} from "@/lib/extraRendzPixel";
import {
  EXTRA_RENDZ_DEFAULT_EVENT_DATE,
  EXTRA_RENDZ_LOGO_URL,
  formatExtraRendzEventDate,
  isValidExtraRendzEventDate,
} from "../../server/src/extrarendz/rules";

type Step = "intro" | "nome" | "whatsapp" | "email" | "computador" | "final" | "sem-computador";
type Field = "nome" | "whatsapp" | "email";

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

const inputClass = "w-full rounded-xl border border-input bg-secondary px-4 py-4 text-lg font-medium text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/30";
const primaryButton = "extrarendz-shine relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-primary px-6 py-4 text-base font-extrabold text-primary-foreground transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:text-lg";
const secondaryButton = "flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary px-6 py-4 text-base font-bold text-secondary-foreground transition hover:border-primary/60 disabled:opacity-60 sm:text-lg";

export default function ExtraRendz() {
  const [step, setStep] = useState<Step>("intro");
  const [form, setForm] = useState({ nome: "", whatsapp: "", email: "" });
  const [eventDate, setEventDate] = useState(EXTRA_RENDZ_DEFAULT_EVENT_DATE);
  const [groupLink, setGroupLink] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [advertisingRefused, setAdvertisingRefused] = useState(hasExtraRendzOptOut);
  const submitting = useRef(false);

  useEffect(() => {
    document.title = "Extra Rendz | Evento online gratuito MRO";
    void initializeExtraRendzPixel();
    const syncAdvertisingChoice = () => {
      const refused = hasExtraRendzOptOut();
      setAdvertisingRefused(refused);
      if (refused) window.fbq?.("consent", "revoke");
      else void initializeExtraRendzPixel();
    };
    window.addEventListener("storage", syncAdvertisingChoice);
    void extraRendzCall<{ event_date?: string }>({ action: "public_settings" })
      .then((data) => {
        if (data.event_date && isValidExtraRendzEventDate(data.event_date)) setEventDate(data.event_date);
      })
      .catch(() => {
        // A data inicial continua visível se a configuração estiver indisponível.
      });

    try {
      if (!sessionStorage.getItem("extrarendz_visit_registered")) {
        sessionStorage.setItem("extrarendz_visit_registered", "1");
        let visitorId = localStorage.getItem("extrarendz_visitor_id");
        if (!visitorId) {
          visitorId = crypto.randomUUID();
          localStorage.setItem("extrarendz_visitor_id", visitorId);
        }
        void extraRendzCall({ action: "visit", visitor_id: visitorId }).catch(() => {});
      }
    } catch {
      // Navegação privada pode bloquear armazenamento; o quiz continua funcionando.
    }
    return () => window.removeEventListener("storage", syncAdvertisingChoice);
  }, []);

  const goTo = (next: Step) => {
    setError("");
    setStep(next);
  };

  const advance = (next: Step, valid: boolean, message: string) => {
    if (!valid) {
      setError(message);
      return;
    }
    goTo(next);
  };

  const goBack = () => {
    const previous: Partial<Record<Step, Step>> = {
      nome: "intro",
      whatsapp: "nome",
      email: "whatsapp",
      computador: "email",
    };
    const target = previous[step];
    if (target) goTo(target);
  };

  const finish = async (hasComputer: boolean) => {
    if (submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setError("");
    try {
      const data = await extraRendzCall<{ group_link?: string }>({
        action: "register",
        ...form,
        tem_computador: hasComputer,
      });
      setGroupLink(hasComputer && typeof data.group_link === "string" ? data.group_link : "");
      setStep(hasComputer ? "final" : "sem-computador");
      if (isExtraRendzLeadEligible(hasComputer, true)) {
        void reportExtraRendzLead(crypto.randomUUID());
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Não conseguimos salvar seu cadastro. Tente novamente.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const renderField = (
    key: Field,
    label: string,
    next: Step,
    valid: boolean,
    message: string,
  ) => (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        advance(next, valid, message);
      }}
    >
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-primary">Falta pouco para garantir seu lugar</p>
        <label htmlFor={`extrarendz-${key}`} className="block text-2xl font-extrabold leading-tight text-card-foreground sm:text-3xl">{label}</label>
      </div>
      <input
        id={`extrarendz-${key}`}
        autoFocus
        type={key === "email" ? "email" : "text"}
        inputMode={key === "whatsapp" ? "tel" : key === "email" ? "email" : "text"}
        autoComplete={key === "nome" ? "name" : key === "email" ? "email" : "tel"}
        value={form[key]}
        maxLength={key === "email" ? 254 : 120}
        onChange={(event) => setForm((current) => ({
          ...current,
          [key]: key === "whatsapp" ? formatPhone(event.target.value) : event.target.value,
        }))}
        className={inputClass}
        placeholder={key === "nome" ? "Seu nome e sobrenome" : key === "email" ? "voce@email.com" : "(00) 00000-0000"}
      />
      {error && <p role="alert" className="text-sm font-semibold text-primary">{error}</p>}
      <button type="submit" className={primaryButton}>Continuar <ArrowRight className="h-5 w-5" /></button>
    </form>
  );

  const progress: Record<Step, number> = {
    intro: 0,
    nome: 25,
    whatsapp: 50,
    email: 75,
    computador: 90,
    final: 100,
    "sem-computador": 100,
  };

  const logo = (
    <img
      src={EXTRA_RENDZ_LOGO_URL}
      onError={(event) => {
        event.currentTarget.onerror = null;
        event.currentTarget.src = logoMro;
      }}
      alt="MRO — Mais Resultados Online"
      className="h-14 w-auto object-contain sm:h-16"
    />
  );

  return (
    <main className="extrarendz-theme relative min-h-[100dvh] overflow-hidden bg-background text-foreground">
      <div className="extrarendz-ambient pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-6xl flex-col px-4 py-6 sm:px-6 sm:py-8">
        <header className="flex items-center justify-center">{logo}</header>

        {step === "intro" ? (
          <div className="flex flex-1 items-center justify-center py-10 sm:py-14">
            <section className="w-full max-w-5xl text-center">
              <div className="mb-7 flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] sm:text-sm">
                <span className="rounded-full bg-primary px-4 py-2 text-primary-foreground">Aprenda grátis</span>
                <span className="rounded-full border border-border bg-card px-4 py-2 text-card-foreground">Evento online</span>
              </div>
              <h1 className="mx-auto max-w-5xl text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-5xl lg:text-6xl">
                A ferramenta para trabalhar de <span className="text-primary">qualquer lugar do mundo</span>, faturando mais de <span className="text-primary">R$ 5 mil mensais</span> com apenas seu notebook, computador de mesa ou MacBook!
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-xl font-bold text-foreground sm:text-2xl">Tendo 1 desses, você vai conseguir!</p>
              <p className="mx-auto mt-3 flex max-w-xl items-center justify-center gap-2 text-sm text-muted-foreground sm:text-base"><Globe2 className="h-5 w-5 shrink-0 text-primary" /> Conhecimento para aplicar de onde você estiver.</p>

              <div className="extrarendz-event mx-auto mt-9 max-w-2xl rounded-2xl border border-primary/40 bg-card p-5 text-left sm:p-6">
                <div className="flex items-start gap-4">
                  <span className="extrarendz-live-dot mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Radio className="h-5 w-5" /></span>
                  <div>
                    <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-primary">Live ao vivo</p>
                    <p className="mt-1 text-xl font-extrabold text-card-foreground sm:text-2xl">{formatExtraRendzEventDate(eventDate)}</p>
                    <p className="mt-1 text-sm text-muted-foreground sm:text-base">Participe gratuitamente e aprenda o passo a passo.</p>
                  </div>
                </div>
              </div>

              <button onClick={() => goTo("nome")} className={`${primaryButton} mx-auto mt-8 max-w-xl py-5 text-lg sm:text-xl`}>
                QUERO APRENDER GRÁTIS <ArrowRight className="h-6 w-6" />
              </button>
              <p className="mt-4 text-xs text-muted-foreground">Cadastro rápido · Vaga no grupo do evento</p>
            </section>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center py-8">
            <div className="mb-6 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">Aprenda grátis · Evento online</p>
              <p className="mt-2 text-sm text-muted-foreground">{formatExtraRendzEventDate(eventDate)}</p>
            </div>
            {!['final', 'sem-computador'].includes(step) && (
              <div className="mb-5 h-2 overflow-hidden rounded-full bg-secondary" aria-label={`Progresso do cadastro: ${progress[step]}%`}>
                <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${progress[step]}%` }} />
              </div>
            )}
            <section key={step} className="extrarendz-step rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-8">
              {!['final', 'sem-computador'].includes(step) && (
                <button type="button" onClick={goBack} className="mb-6 flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"><ArrowLeft className="h-4 w-4" /> Voltar</button>
              )}

              {step === "nome" && renderField("nome", "Qual é o seu nome completo?", "whatsapp", form.nome.trim().split(/\s+/).length >= 2, "Digite seu nome e sobrenome.")}
              {step === "whatsapp" && renderField("whatsapp", "Qual é o seu WhatsApp?", "email", form.whatsapp.replace(/\D/g, "").length >= 10, "Digite um WhatsApp válido com DDD.")}
              {step === "email" && renderField("email", "Qual é o seu melhor e-mail?", "computador", /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim()), "Digite um e-mail válido.")}

              {step === "computador" && (
                <div className="space-y-6 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary"><Laptop className="h-8 w-8" /></div>
                  <div>
                    <h2 className="text-2xl font-extrabold leading-tight sm:text-3xl">Você tem notebook, computador de mesa ou MacBook?</h2>
                    <p className="mt-3 text-sm text-muted-foreground sm:text-base">Tendo pelo menos um desses, você já pode participar e aplicar o conteúdo.</p>
                  </div>
                  {error && <p role="alert" className="rounded-lg bg-primary/10 p-3 text-sm font-semibold text-primary">{error}</p>}
                  <div className="grid gap-3">
                    <button disabled={loading} onClick={() => void finish(true)} className={primaryButton}>
                      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Check className="h-5 w-5" />} Sim, tenho um deles
                    </button>
                    <button disabled={loading} onClick={() => void finish(false)} className={secondaryButton}><Monitor className="h-5 w-5" /> Não, apenas celular ou tablet</button>
                  </div>
                </div>
              )}

              {step === "final" && (
                <div className="space-y-6 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="h-8 w-8" /></div>
                  <div>
                    <h2 className="text-3xl font-extrabold">Cadastro confirmado!</h2>
                    <p className="mt-3 text-muted-foreground">Obrigado, {form.nome.trim().split(" ")[0]}! Seu lugar no evento foi registrado.</p>
                  </div>
                  {groupLink ? (
                    <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">Seu cadastro foi salvo. Clique abaixo para entrar no grupo e participar do evento!</p>
                      <a href={groupLink} target="_blank" rel="noopener noreferrer" className={primaryButton}><Users className="h-5 w-5 shrink-0" /> ENTRAR NO GRUPO DO EVENTO</a>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-primary/30 bg-primary/10 p-4">
                      <p className="font-bold text-primary">Seu cadastro foi salvo.</p>
                      <p className="mt-1 text-sm text-muted-foreground">O grupo do evento ainda não foi configurado. Assim que estiver disponível, o botão para participar aparecerá aqui após o cadastro.</p>
                    </div>
                  )}
                  <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-4 w-4 text-primary" /> {formatExtraRendzEventDate(eventDate)}</p>
                </div>
              )}

              {step === "sem-computador" && (
                <div className="space-y-5 text-center">
                  <Monitor className="mx-auto h-14 w-14 text-primary" />
                  <h2 className="text-2xl font-extrabold">Seu cadastro foi salvo.</h2>
                  <p className="leading-relaxed text-muted-foreground">Para aplicar o conteúdo da ferramenta, você precisará de um notebook, computador de mesa ou MacBook. Quando tiver um deles, estaremos prontos para ajudar você.</p>
                </div>
              )}
            </section>
          </div>
        )}
        <footer className="pt-4 text-center text-[11px] text-muted-foreground">
          <p>MRO · Mais Resultados Online</p>
          <button type="button" onClick={() => setPrivacyOpen(true)} className="mt-1 underline decoration-border underline-offset-4 transition hover:text-primary">Privacidade e cookies</button>
        </footer>
      </div>

      <Dialog open={privacyOpen} onOpenChange={setPrivacyOpen}>
        <DialogContent className="extrarendz-theme max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>Privacidade e medição de publicidade</DialogTitle>
            <DialogDescription className="text-muted-foreground">Você pode mudar sua escolha nesta tela quando quiser.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>Seu nome, e-mail e WhatsApp ficam salvos no banco de dados do site para organizar o evento e o contato. Esses dados do formulário não são enviados à Meta.</p>
            <p>Quando a medição é permitida, a Meta recebe os eventos PageView e Lead para medir e otimizar a publicidade. O Lead é enviado somente depois que o cadastro de quem tem notebook, computador de mesa ou MacBook é salvo com sucesso.</p>
            <p>O Pixel fica bloqueado nas regiões que exigem consentimento prévio, quando a região não pode ser identificada, após uma recusa e quando o navegador envia um sinal global de privacidade. A recusa registra a data, a versão deste aviso e a região conhecida; os eventos bloqueados não são reenviados depois.</p>
            {(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true && <p className="font-semibold text-primary">O sinal de privacidade global do seu navegador está ativo e prevalece sobre qualquer escolha.</p>}
          </div>
          <button
            type="button"
            className="w-full rounded-lg border border-border bg-secondary px-4 py-3 text-sm font-bold text-secondary-foreground transition hover:border-primary"
            onClick={() => {
              if (advertisingRefused) {
                void allowExtraRendzAdvertising().finally(() => setAdvertisingRefused(hasExtraRendzOptOut()));
              } else {
                refuseExtraRendzAdvertising();
                setAdvertisingRefused(true);
              }
            }}
          >
            {advertisingRefused ? "Permitir medição de anúncios neste navegador" : "Não permitir medição de anúncios"}
          </button>
        </DialogContent>
      </Dialog>
    </main>
  );
}
