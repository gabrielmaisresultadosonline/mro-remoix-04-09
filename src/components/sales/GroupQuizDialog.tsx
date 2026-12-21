import { useState } from "react";
import { ArrowLeft, CheckCircle2, Instagram, Laptop, Loader2, MessageCircle, Store, X, XCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { registerSiteOficialLead, trackSiteOficial } from "@/lib/siteOficialTracking";
import {
  SITE_OFICIAL_GROUP_LINK,
  normalizeInstagramHandle,
  normalizeWhatsappNumber,
} from "../../../server/src/siteoficial/rules";

type Step = "computer" | "blocked" | "business" | "instagram" | "whatsapp" | "done";
const ORDER: Step[] = ["computer", "business", "instagram", "whatsapp", "done"];

interface Props {
  onClose: () => void;
  /** Chamado uma única vez, quando o cadastro é salvo e o grupo é liberado. */
  onReleased: () => void;
}

const choice =
  "flex-1 rounded-full px-5 py-4 text-base sm:text-lg font-bold transition-transform hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const yes = `${choice} bg-cta text-cta-foreground shadow-lg`;
const no = `${choice} border-2 border-foreground/70 bg-background text-foreground`;

export default function GroupQuizDialog({ onClose, onReleased }: Props) {
  const [step, setStep] = useState<Step>("computer");
  const [hasBusiness, setHasBusiness] = useState(false);
  const [instagram, setInstagram] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  const index = ORDER.indexOf(step);
  const go = (next: Step) => { setError(""); setStep(next); };

  const submitInstagram = (e: React.FormEvent) => {
    e.preventDefault();
    const handle = normalizeInstagramHandle(instagram);
    if (!handle) return setError("Digite o seu @ do Instagram ou o link do perfil.");
    setInstagram(handle);
    go("whatsapp");
  };

  const submitWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    const number = normalizeWhatsappNumber(whatsapp);
    const handle = normalizeInstagramHandle(instagram);
    if (!number || !handle) return setError("Digite o WhatsApp com DDD. Ex.: (11) 91234-5678");
    setError("");
    setSending(true);
    const saved = await registerSiteOficialLead({ has_business: hasBusiness, instagram: handle, whatsapp: number });
    setSending(false);
    if (!saved) return setError("Não foi possível enviar agora. Confira sua internet e tente novamente.");
    onReleased();
    setStep("done");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Participar do grupo grátis"
      className="mro-checkout-overlay fixed inset-0 z-[100] bg-background/90 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-card border border-border/30 rounded-2xl max-w-md w-full p-5 sm:p-7 relative my-4 text-center shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar"
          className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
        >
          <X className="w-6 h-6" />
        </button>

        {index >= 0 && step !== "done" && (
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Etapa {index + 1} de 4</p>
            <div className="mt-2 flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= index ? "bg-cta" : "bg-border"}`} />
              ))}
            </div>
          </div>
        )}

        {step === "computer" && (
          <div>
            <Laptop className="mx-auto mb-3 h-12 w-12 text-cta" />
            <p className="text-base sm:text-lg font-semibold leading-snug">
              Para utilizar nossos sistemas você precisa ter pelo menos um notebook, computador de mesa ou MacBook.
            </p>
            <h3 className="mt-4 text-xl sm:text-2xl font-black">Você tem algum desses?</h3>
            <div className="mt-5 flex gap-3">
              <button type="button" className={yes} onClick={() => go("business")}>Sim, tenho</button>
              <button type="button" className={no} onClick={() => { trackSiteOficial("quiz_no_computer"); go("blocked"); }}>Não tenho</button>
            </div>
          </div>
        )}

        {step === "blocked" && (
          <div>
            <XCircle className="mx-auto mb-3 h-12 w-12 text-destructive" />
            <h3 className="text-xl sm:text-2xl font-black">Você precisa ter um computador</h3>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Sem um notebook, computador de mesa ou MacBook não é possível utilizar nossos sistemas.
              Quando já estiver com alguma máquina, pode voltar aqui e aproveitar nossas soluções.
            </p>
            <button type="button" className={`${no} mt-5 w-full`} onClick={() => go("computer")}>
              <ArrowLeft className="mr-2 inline h-5 w-5" /> Voltar
            </button>
          </div>
        )}

        {step === "business" && (
          <div>
            <Store className="mx-auto mb-3 h-12 w-12 text-cta" />
            <h3 className="text-xl sm:text-2xl font-black leading-tight">Hoje você tem empresa?</h3>
            <p className="mt-2 text-base text-muted-foreground">Vende algum produto ou presta algum serviço?</p>
            <div className="mt-5 flex gap-3">
              <button type="button" className={yes} onClick={() => { setHasBusiness(true); go("instagram"); }}>Sim</button>
              <button type="button" className={no} onClick={() => { setHasBusiness(false); go("instagram"); }}>Não</button>
            </div>
          </div>
        )}

        {step === "instagram" && (
          <form onSubmit={submitInstagram}>
            <Instagram className="mx-auto mb-3 h-12 w-12 text-cta" />
            <h3 className="text-xl sm:text-2xl font-black leading-tight">Qual é o seu Instagram?</h3>
            <p className="mt-2 text-sm text-muted-foreground">Pode ser o @ ou o link do perfil.</p>
            <Input
              autoFocus
              value={instagram}
              onChange={(e) => setInstagram(e.target.value)}
              placeholder="@seuinstagram"
              maxLength={120}
              autoCapitalize="none"
              autoCorrect="off"
              aria-label="Seu Instagram"
              className="mt-4 h-12 text-center text-base"
            />
            {error && <p role="alert" className="mt-2 text-sm font-semibold text-destructive">{error}</p>}
            <button type="submit" className={`${yes} mt-4 w-full`}>Avançar</button>
          </form>
        )}

        {step === "whatsapp" && (
          <form onSubmit={submitWhatsapp}>
            <MessageCircle className="mx-auto mb-3 h-12 w-12 text-cta" />
            <h3 className="text-xl sm:text-2xl font-black leading-tight">Qual número vai acessar o grupo grátis no WhatsApp?</h3>
            <Input
              autoFocus
              type="tel"
              inputMode="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="(11) 91234-5678"
              maxLength={20}
              aria-label="Seu WhatsApp com DDD"
              className="mt-4 h-12 text-center text-base"
            />
            {error && <p role="alert" className="mt-2 text-sm font-semibold text-destructive">{error}</p>}
            <button type="submit" disabled={sending} className={`${yes} mt-4 w-full disabled:opacity-70`}>
              {sending ? <Loader2 className="mx-auto h-6 w-6 animate-spin" /> : "Enviar"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div>
            <CheckCircle2 className="mx-auto mb-3 h-14 w-14 text-cta" />
            <h3 className="text-xl sm:text-2xl font-black">Solicitação enviada!</h3>
            <p className="mt-2 text-base font-semibold">Acesso ao grupo liberado.</p>
            <a
              href={SITE_OFICIAL_GROUP_LINK}
              target="_blank"
              rel="noopener noreferrer"
              className={`${yes} mt-5 inline-flex w-full items-center justify-center gap-2`}
            >
              <MessageCircle className="h-5 w-5 shrink-0" /> Entrar no grupo do WhatsApp
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
