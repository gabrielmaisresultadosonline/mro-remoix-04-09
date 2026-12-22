import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Laptop, Loader2, Mail, MessageCircle, User, X, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import logoMro from "@/assets/logo-mro.png";
import { trackFacebookEvent } from "@/lib/facebookTracking";
import { registerRenda2027, trackRenda2027Visit } from "@/lib/renda2027";
import {
  normalizeRenda2027Email,
  normalizeRenda2027Name,
  normalizeRenda2027Whatsapp,
  renda2027PixelEvent,
  renda2027CompletionStep,
} from "../../server/src/renda2027/rules";

type Step = "nome" | "email" | "whatsapp" | "computador" | "done" | "blocked";
const ORDER: Step[] = ["nome", "email", "whatsapp", "computador"];

const pill =
  "rounded-full px-6 py-4 text-base sm:text-lg font-bold transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70";
const green = `${pill} bg-cta text-cta-foreground shadow-lg`;

const sentPixelEvents = new Set<string>();

function Quiz({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<Step>("nome");
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [computer, setComputer] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [groupLink, setGroupLink] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !sending) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, open, sending]);

  const index = ORDER.indexOf(step);
  const go = (next: Step) => { setError(""); setStep(next); };

  const advance = async (e: React.SyntheticEvent, selectedComputer = computer) => {
    e.preventDefault();
    if (sending || step === "blocked" || step === "done") return;
    if (step === "nome") {
      const v = normalizeRenda2027Name(nome);
      if (!v) return setError("Digite o seu nome.");
      setNome(v);
      return go("email");
    }
    if (step === "email") {
      const v = normalizeRenda2027Email(email);
      if (!v) return setError("Digite um e-mail válido. Ex.: nome@gmail.com");
      setEmail(v);
      return go("whatsapp");
    }
    if (step === "whatsapp") {
      const v = normalizeRenda2027Whatsapp(whatsapp);
      if (!v) return setError("Digite o WhatsApp com DDD. Ex.: (11) 91234-5678");
      setWhatsapp(v);
      return go("computador");
    }
    if (selectedComputer === null) return setError("Escolha Sim ou Não para avançar.");
    setError("");
    setSending(true);
    const saved = await registerRenda2027({ nome, email, whatsapp, tem_computador: selectedComputer });
    setSending(false);
    if (saved) {
      // Pixel: Lead só para quem recebeu o link do grupo; os demais contam como cadastro concluído. Um envio por evento.
      const event = renda2027PixelEvent(saved.groupLink);
      if (!sentPixelEvents.has(event)) {
        sentPixelEvents.add(event);
        void trackFacebookEvent(event, { content_name: "Renda 2027 - cadastro", content_category: "Renda 2027", email, phone: whatsapp });
      }
    }
    if (!saved) return setError("Não foi possível enviar agora. Confira sua internet e tente novamente.");
    setGroupLink(saved.groupLink);
    setStep(renda2027CompletionStep(saved.hasComputer));
  };

  const option = (value: boolean, label: string) => (
    <button
      type="button"
      disabled={sending || computer === false}
      aria-pressed={computer === value}
      onClick={(e) => {
        setComputer(value);
        setError("");
        if (!value) void advance(e, false);
      }}
      className={`${pill} flex-1 border-2 ${computer === value ? "border-cta bg-secondary text-foreground" : "border-border bg-background text-foreground"}`}
    >
      {label}
    </button>
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cadastro da nova oportunidade de 2027"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-foreground/85 p-3 sm:p-4"
    >
      <div className="relative my-4 w-full max-w-md rounded-2xl border border-border bg-background p-5 text-center shadow-2xl sm:p-7">
        <button type="button" disabled={sending} onClick={onClose} aria-label="Fechar" className="absolute right-3 top-3 text-muted-foreground hover:text-foreground">
          <X className="h-6 w-6" />
        </button>

        {index >= 0 && (
          <div className="mb-5 pr-6">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Etapa {index + 1} de 4</p>
            <div className="mt-2 flex gap-1.5">
              {ORDER.map((s, i) => (
                <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= index ? "bg-cta" : "bg-border"}`} />
              ))}
            </div>
          </div>
        )}

        {index >= 0 && (
          <form onSubmit={advance} noValidate>
            {step === "nome" && (
              <>
                <User className="mx-auto mb-3 h-12 w-12 text-cta" />
                <h2 className="text-xl font-black leading-tight sm:text-2xl">Qual é o seu nome?</h2>
                <Input autoFocus value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" maxLength={120} autoComplete="name" aria-label="Seu nome" className="mt-4 h-12 text-center text-base" />
              </>
            )}
            {step === "email" && (
              <>
                <Mail className="mx-auto mb-3 h-12 w-12 text-cta" />
                <h2 className="text-xl font-black leading-tight sm:text-2xl">Qual é o seu e-mail?</h2>
                <Input autoFocus type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@gmail.com" maxLength={200} autoComplete="email" autoCapitalize="none" aria-label="Seu e-mail" className="mt-4 h-12 text-center text-base" />
              </>
            )}
            {step === "whatsapp" && (
              <>
                <MessageCircle className="mx-auto mb-3 h-12 w-12 text-cta" />
                <h2 className="text-xl font-black leading-tight sm:text-2xl">Qual é o seu número de WhatsApp?</h2>
                <Input autoFocus type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="(11) 91234-5678" maxLength={20} autoComplete="tel" aria-label="Seu WhatsApp com DDD" className="mt-4 h-12 text-center text-base" />
              </>
            )}
            {step === "computador" && (
              <>
                <Laptop className="mx-auto mb-3 h-12 w-12 text-cta" />
                <h2 className="text-xl font-black leading-tight sm:text-2xl">Você tem computador de mesa, notebook ou MacBook?</h2>
                <div className="mt-5 flex gap-3">
                  {option(true, "Sim")}
                  {option(false, "Não")}
                </div>
              </>
            )}
            {error && <p role="alert" className="mt-3 text-sm font-semibold text-destructive">{error}</p>}
            <button type="submit" disabled={sending} className={`${green} mt-5 inline-flex w-full items-center justify-center gap-2`}>
              {sending ? <Loader2 className="h-6 w-6 animate-spin" /> : <>Avançar <ArrowRight className="h-5 w-5" /></>}
            </button>
            {index > 0 && (
              <button type="button" disabled={sending || computer === false} onClick={() => go(ORDER[index - 1])} className="mt-3 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline">
                Voltar
              </button>
            )}
          </form>
        )}

        {step === "blocked" && (
          <div>
            <XCircle className="mx-auto mb-3 h-14 w-14 text-destructive" />
            <h2 className="text-xl font-black sm:text-2xl">Cadastro encerrado</h2>
            <p className="mt-3 text-base font-semibold">Seu cadastro foi salvo como sem computador. O acesso ao grupo não foi liberado.</p>
            <p role="alert" className="mt-4 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-base leading-relaxed">
              Infelizmente você não consegue utilizar nossos sistemas apenas com um celular. Precisa de um notebook, computador de mesa ou MacBook. Compre uma dessas máquinas e volte aqui novamente para aproveitar nossas soluções.
            </p>
            <button type="button" onClick={onClose} className={`${green} mt-5 w-full`}>Fechar cadastro</button>
          </div>
        )}

        {step === "done" && (
          <div>
            <CheckCircle2 className="mx-auto mb-3 h-14 w-14 text-cta" />
            <h2 className="text-xl font-black sm:text-2xl">Cadastro confirmado!</h2>
            {groupLink ? (
              <>
                <p className="mt-2 text-base font-semibold">Seu acesso ao grupo está liberado.</p>
                <a href={groupLink} target="_blank" rel="noopener noreferrer" className={`${green} mt-5 inline-flex w-full items-center justify-center gap-2 leading-tight`}>
                  <MessageCircle className="h-5 w-5 shrink-0" /> Participe grátis do grupo no WhatsApp e saiba tudo
                </a>
              </>
            ) : (
              <p className="mt-2 text-base text-muted-foreground">O link do grupo será liberado em breve. Guarde esta página e volte mais tarde.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const points = [
  { icon: Laptop, title: "Só um computador", text: "Com um notebook ou computador de mesa você já consegue começar." },
  { icon: User, title: "Cadastro rápido", text: "Quatro perguntas simples, uma de cada vez. Leva menos de um minuto." },
  { icon: MessageCircle, title: "Grupo grátis", text: "Ao final você entra no grupo do WhatsApp e fica sabendo de tudo." },
];

export default function ExtraOficialRend() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.title = "A nova oportunidade de 2027 | MRO";
    trackRenda2027Visit();
  }, []);

  return (
    <div className="mro-intelligent-sales mro-light-palette flex min-h-screen flex-col overflow-x-hidden">
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center px-4 pb-14 pt-10 text-center sm:pt-16">
        <img src={logoMro} alt="MRO — Mais Resultados Online" width={180} height={90} className="mro-brand-logo mb-8 h-16 w-auto object-contain sm:h-20" />

        <span className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-black uppercase tracking-wide text-primary-foreground sm:text-sm">
          Novidade 2027
        </span>
        <h1 className="mro-sales-title mt-5 text-4xl font-black uppercase leading-[1.05] sm:text-5xl md:text-6xl">
          A nova oportunidade de 2027!
        </h1>
        <p className="mt-5 max-w-2xl text-lg font-semibold leading-snug sm:text-2xl">
          Com apenas seu notebook ou computador de mesa você já consegue!
        </p>
        <p className="mt-3 max-w-xl text-base text-muted-foreground sm:text-lg">Entenda como preenchendo seu cadastro.</p>

        <button type="button" onClick={() => setOpen(true)} className={`${green} r27-shine relative mt-8 inline-flex items-center gap-2 overflow-hidden px-9 py-5 text-lg sm:text-xl`}>
          Quero saber mais <ArrowRight className="h-6 w-6" />
        </button>

        <ul className="mt-12 grid w-full gap-4 text-left sm:grid-cols-3">
          {points.map((p) => (
            <li key={p.title} className="rounded-2xl border border-border bg-card p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary">
                <p.icon className="h-6 w-6 text-cta" />
              </span>
              <h2 className="mt-3 text-lg font-black">{p.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">{p.text}</p>
            </li>
          ))}
        </ul>
      </main>

      <footer className="border-t border-border px-4 py-6 text-center text-sm text-muted-foreground">
        © 2027 MRO - Mais Resultados Online. Todos os direitos reservados.
      </footer>

      <Quiz open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
