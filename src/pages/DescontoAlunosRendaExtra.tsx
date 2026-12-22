import { useState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { trackPageView, trackInitiateCheckout, trackFacebookEvent } from "@/lib/facebookTracking";
import { toast } from "sonner";
import { 
  Sparkles, 
  CheckCircle2, 
  ArrowRight,
  Shield,
  Play,
  Heart,
  Eye,
  UserPlus,
  Bot,
  MessageCircle,
  Video,
  Users,
  Zap,
  X,
  ChevronDown,
  Star,
  Target,
  Lightbulb,
  RefreshCw,
  Gift,
  Laptop,
  Mail,
  User,
  CreditCard,
  Loader2,
  Phone,
  Timer,
  AlertTriangle,
  Send,
  Filter,
  BarChart3,
  FileText,
  Rocket,
  Crown,
  Flame,
  MousePointerClick,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import logoMro from "@/assets/logo-mro.png";
import ActiveClientsSection from "@/components/ActiveClientsSection";
import { RendaExtraAgencyProposal } from "@/components/sales/RendaExtraAgencyProposal";
import { PromoHlsVideo } from "@/components/sales/PromoHlsVideo";
import { MroAutomaticManagement } from "@/components/sales/MroAutomaticManagement";
import { MroContentAutomation } from "@/components/sales/MroContentAutomation";
import { MroServiceBonus } from "@/components/sales/MroServiceBonus";

const DescontoAlunosRendaExtra = () => {
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [currentVideoUrl, setCurrentVideoUrl] = useState("");
  const [isMainVideoPlaying, setIsMainVideoPlaying] = useState(false);
  const [isDiscountActive, setIsDiscountActive] = useState(true);
  const [isSettingsLoading, setIsSettingsLoading] = useState(true);
  
  // Popup de desconto encerrado - agora controlado pelo banco de dados
  const [showDiscountEndedPopup, setShowDiscountEndedPopup] = useState(false);
  
  // Countdown para promoção - 8 horas a partir do primeiro acesso
  const [promoTimeLeft, setPromoTimeLeft] = useState({ hours: 8, minutes: 0, seconds: 0, expired: false });
  const pricingRef = useRef<HTMLDivElement>(null);
  
  // Modal de cadastro
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [loading, setLoading] = useState(false);

  // Validar username: apenas letras minúsculas, sem espaços, sem números
  const validateUsername = (value: string) => {
    const cleaned = value.toLowerCase().replace(/[^a-z]/g, "");
    setUsername(cleaned);
    
    if (value !== cleaned) {
      setUsernameError("Apenas letras minúsculas, sem espaços ou números");
    } else if (cleaned.length < 4) {
      setUsernameError("Mínimo de 4 caracteres");
    } else if (cleaned.length > 20) {
      setUsernameError("Máximo de 20 caracteres");
    } else {
      setUsernameError("");
    }
  };

  // Criar checkout e abrir pagamento
  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !email.includes("@")) {
      toast.error("Por favor, insira um email válido");
      return;
    }

    if (!phone || phone.replace(/\D/g, "").length < 10) {
      toast.error("Por favor, insira um celular válido com DDD");
      return;
    }

    if (!username || username.length < 4) {
      toast.error("Nome de usuário deve ter no mínimo 4 caracteres");
      return;
    }

    if (usernameError) {
      toast.error(usernameError);
      return;
    }

    setLoading(true);

    try {
      // Preço promocional: R$297
      const { data: checkData, error: checkError } = await supabase.functions.invoke("create-mro-checkout", {
        body: { 
          email: email.toLowerCase().trim(),
          username: username.toLowerCase().trim(),
          phone: phone.replace(/\D/g, "").trim(),
          planType: "annual",
          amount: 297,
          checkUserExists: true
        }
      });

      if (checkError) {
        console.error("Error creating checkout:", checkError);
        toast.error("Erro ao criar link de pagamento. Tente novamente.");
        return;
      }

      if (checkData.userExists) {
        toast.error("Este nome de usuário já está em uso. Escolha outro.");
        setUsernameError("Usuário já existe, escolha outro");
        return;
      }

      if (!checkData.success) {
        toast.error(checkData.error || "Erro ao criar pagamento");
        return;
      }

      // Track InitiateCheckout when redirecting to payment
      trackInitiateCheckout('MRO Renda Extra Desconto', 297);
      
      // Redirecionar diretamente para o checkout (funciona melhor no mobile)
      window.location.href = checkData.payment_link;
      
      // Resetar form
      setEmail("");
      setUsername("");
      setPhone("");

    } catch (error) {
      console.error("Error:", error);
      toast.error("Erro ao processar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  // Track PageView on mount and fetch settings
  useEffect(() => {
    trackPageView('Sales Page - Instagram MRO Promo 2');
    
    const fetchSettings = async () => {
      try {
        const { data, error } = await supabase
          .from("desconto_alunos_settings")
          .select("is_active")
          .single();
        
        if (!error && data) {
          setIsDiscountActive(data.is_active);
          if (!data.is_active) {
            setShowDiscountEndedPopup(true);
          }
        }
      } catch (err) {
        console.error("Error fetching settings:", err);
      } finally {
        setIsSettingsLoading(false);
      }
    };
    
    fetchSettings();
  }, []);

  // Countdown de 7 horas - SEMPRE reinicia quando entra na página (NUNCA expira)
  useEffect(() => {
    // Definir tempo de promoção como 7 horas a partir de AGORA (a cada visita)
    const PROMO_DURATION = 7 * 60 * 60 * 1000; // 7 horas em milissegundos
    const promoEndTime = Date.now() + PROMO_DURATION;
    
    const updateCountdown = () => {
      const currentTime = Date.now();
      const diff = promoEndTime - currentTime;
      
      // Nunca expira - se chegar a 0, mostra 0:0:0 mas não marca como expirado
      if (diff <= 0) {
        setPromoTimeLeft({ hours: 0, minutes: 0, seconds: 0, expired: false });
        return;
      }
      
      const hours = Math.floor(diff / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);
      
      setPromoTimeLeft({ hours, minutes, seconds, expired: false });
    };
    
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, []);

  const scrollToPricing = () => {
    pricingRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const openVideo = (url: string) => {
    setCurrentVideoUrl(url);
    setShowVideoModal(true);
  };

  const iaFeatures = [
    "Cria legendas prontas e otimizadas para seu conteúdo",
    "Gera biografias profissionais para seu Instagram",
    "Entrega os melhores horários para postar no seu nicho",
    "Recomenda hashtags quentes e relevantes"
  ];

  const mroFeatures = [
    { icon: Heart, title: "Curte fotos" },
    { icon: UserPlus, title: "Segue perfis estratégicos" },
    { icon: Users, title: "Segue e deixa de seguir também" },
    { icon: Eye, title: "Reage aos Stories com \"amei\"" },
    { icon: Target, title: "Remove seguidores fakes/comprados" },
    { icon: Zap, title: "Interação com 200 pessoas por dia" }
  ];

  const areaMembroFeatures = [
    "Vídeos estratégicos com passo a passo",
    "Como deixar seu perfil mais atrativo e profissional",
    "Como agendar suas postagens e deixar tudo no automático",
    "Estratégias para bombar seu Instagram mesmo começando do zero"
  ];

  const grupoVipFeatures = [
    "Acesse o grupo VIP",
    "Tire dúvidas",
    "Compartilhe resultados",
    "Receba atualizações em primeira mão"
  ];

  const planFeatures = [
    "Ferramenta completa para Instagram",
    "Acesso a 4 contas simultâneas fixas",
    "5 testes todo mês para testar em seus clientes/outras contas",
    "Área de membros por 1 ano",
    "Vídeos estratégicos passo a passo",
    "Grupo VIP no WhatsApp",
    "Suporte prioritário"
  ];

  const deliveries = [
    { icon: Heart, title: "Engajamento automático", text: "Curtidas e interações sem esforço manual." },
    { icon: UserPlus, title: "Seguidores automáticos", text: "Crescimento contínuo da conta do cliente." },
    { icon: Sparkles, title: "Criativos automáticos", text: "1 criativo por dia, durante 30 dias, o mês inteiro, sem criar conteúdo do zero." },
    { icon: Send, title: "Envio em massa de mensagens", text: "Disparos organizados para a base do cliente." },
    { icon: Bot, title: "Atendimento automático na rede", text: "Você responde tudo automaticamente, com mensagem de boas-vindas e fluxo de atendimento no cliente." },
    { icon: RefreshCw, title: "Operação contínua", text: "O cliente vê movimento todos os dias, sem você precisar estar online." },
  ];

  const lessons = [
    "Como fazer os seus 5 mil",
    "Como passar mais confiança",
    "Como se posicionar",
    "Como fechar contratos e o que apresentar",
    "Teste grátis para o seu cliente",
    "Como enviar relatórios",
  ];

  const timerText = `${String(promoTimeLeft.hours).padStart(2, '0')}:${String(promoTimeLeft.minutes).padStart(2, '0')}:${String(promoTimeLeft.seconds).padStart(2, '0')}`;
  const eyebrow = "inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-xs font-black uppercase tracking-wide text-primary-foreground sm:text-sm";
  const greenBtn = "btn-pulse-color font-black uppercase shadow-lg";

  return (
    <div className="mro-intelligent-sales mro-light-palette min-h-screen overflow-x-hidden">
      <style>{`
        .btn-pulse-color {
          background: hsl(var(--cta)) !important;
          color: hsl(var(--cta-foreground)) !important;
          border: none;
        }
        .btn-pulse-color:hover { background: hsl(var(--cta-hover)) !important; }
        @keyframes bounceArrowRight {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(8px); }
        }
        @keyframes bounceArrowLeft {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(-8px); }
        }
        .arrow-bounce-right { animation: bounceArrowRight 1s ease-in-out infinite; color: hsl(var(--cta)); }
        .arrow-bounce-left { animation: bounceArrowLeft 1s ease-in-out infinite; color: hsl(var(--cta)); }
      `}</style>

      {/* Popup Desconto Encerrado */}
      {showDiscountEndedPopup && (
        <div className="mro-checkout-overlay fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="relative w-full max-w-md rounded-2xl border-2 border-destructive bg-background p-6 text-center shadow-2xl animate-in zoom-in-95 duration-300 sm:p-8">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
              <div className="mro-deadline-chip rounded-full px-4 py-1.5 text-sm font-bold">AVISO</div>
            </div>

            <div className="mb-6 mt-4">
              <AlertTriangle className="mx-auto mb-4 h-16 w-16 text-destructive" />
              <h2 className="mb-4 text-2xl font-bold text-foreground sm:text-3xl">Desconto Encerrado!</h2>
              <p className="mb-2 text-base leading-relaxed text-muted-foreground sm:text-lg">
                Aguarde um próximo desconto para alunos renda extra.
              </p>
              <p className="text-sm font-bold text-destructive sm:text-base">
                Consulte os administradores para mais informações.
              </p>
            </div>

            <Button
              onClick={() => window.location.href = '/instagram-nova'}
              className={`${greenBtn} w-full rounded-xl py-5 text-lg`}
            >
              Página Oficial <ArrowRight className="ml-2 h-5 w-5" />
            </Button>

            {!isDiscountActive ? (
              <div className="mt-6 rounded-lg border border-destructive/40 bg-destructive/10 p-3">
                <p className="text-xs text-destructive">
                  Esta oferta foi encerrada temporariamente pela administração.
                </p>
              </div>
            ) : (
              <button
                onClick={() => setShowDiscountEndedPopup(false)}
                className="mro-plain-link mt-4 text-sm text-muted-foreground underline"
              >
                Continuar na página mesmo assim
              </button>
            )}
          </div>
        </div>
      )}

      {/* Barra de prazo */}
      <div className="fixed left-0 right-0 top-0 z-[60] bg-primary px-2 py-2 text-primary-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-2 text-center">
          <span className="text-xs font-black uppercase leading-tight sm:text-sm md:text-base">
            Desconto para alunos do Renda Extra termina em
          </span>
          <span className="mro-deadline-chip rounded px-2 py-0.5 font-mono text-xs font-bold sm:text-sm">
            {promoTimeLeft.expired ? "EXPIRADO" : timerText}
          </span>
        </div>
      </div>

      {/* Hero */}
      <section className="relative bg-background px-3 pb-10 pt-16 sm:px-4 sm:pb-16 sm:pt-20 md:pt-24">
        <div className="mx-auto max-w-5xl text-center">
          <img src={logoMro} alt="MRO" className="mro-brand-logo mx-auto mb-6 h-16 object-contain sm:mb-8 sm:h-20 md:h-28" />

          <span className={eyebrow}>
            <Laptop className="h-4 w-4" /> Renda extra home office
          </span>
          <h1 className="mro-sales-title mt-5 text-3xl uppercase leading-[1.05] sm:text-4xl md:text-6xl">
            Fature mais de R$5.000
            <br />
            <span className="text-cta">trabalhando de casa</span>
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-base font-semibold text-foreground sm:text-lg md:text-xl">
            Só com o seu notebook: a MRO faz o marketing das empresas de forma automática e você recebe a mensalidade todo mês.
          </p>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Sem escritório, sem equipe e sem precisar entender de marketing. Você instala, configura uma vez e a ferramenta trabalha.
          </p>

          <div className="mx-auto mt-8 max-w-4xl sm:mt-10">
            {/* Vídeo enviado em /descontoalunosrendaextra/admin; sem vídeo próprio, continua o do YouTube. */}
            <PromoHlsVideo
              source="descontoalunos"
              trackPageView={false}
              fallback={
                <div className="relative overflow-hidden rounded-xl border border-border shadow-2xl sm:rounded-2xl">
                  <div className="aspect-video">
                    <iframe
                      src="https://www.youtube.com/embed/WQwnAHNvSMU?rel=0&modestbranding=1"
                      title="Video MRO"
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </div>
              }
            />
          </div>

          <div className="relative mt-8 flex items-center justify-center gap-2 sm:mt-10 sm:gap-4">
            <span className="arrow-bounce-right text-2xl sm:text-3xl">▶</span>
            <Button
              onClick={scrollToPricing}
              className={`${greenBtn} rounded-full px-6 py-5 text-sm sm:px-10 sm:py-6 sm:text-lg`}
            >
              Garantir meu desconto agora <ArrowRight className="ml-2 h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
            <span className="arrow-bounce-left text-2xl sm:text-3xl">◀</span>
          </div>
        </div>
      </section>

      {/* O que a MRO entrega de forma automática */}
      <section className="border-t border-border bg-card px-3 py-14 sm:px-4 sm:py-20" data-testid="entrega-automatica">
        <div className="mx-auto max-w-6xl">
          <header className="text-center">
            <span className={eyebrow}><Zap className="h-4 w-4" /> A entrega</span>
            <h2 className="mro-sales-title mt-5 text-2xl uppercase leading-tight sm:text-3xl md:text-5xl">
              O que a MRO entrega
              <br />
              <span className="text-cta">de forma automática</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
              É isso que o seu cliente recebe todos os dias — e é por isso que ele paga a mensalidade.
            </p>
          </header>

          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {deliveries.map(({ icon: Icon, title, text }) => (
              <li key={title} className="rounded-2xl border border-border bg-background p-5 shadow-sm">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary">
                  <Icon className="h-6 w-6 text-cta" />
                </span>
                <h3 className="mt-4 text-lg font-black text-foreground">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Mesmo sem conhecimento */}
      <section className="border-t border-border bg-background px-3 py-14 sm:px-4 sm:py-20" data-testid="sem-conhecimento">
        <div className="mx-auto max-w-5xl">
          <header className="text-center">
            <span className={eyebrow}><Lightbulb className="h-4 w-4" /> Para quem está começando</span>
            <h2 className="mro-sales-title mt-5 text-2xl uppercase leading-tight sm:text-3xl md:text-5xl">
              Mesmo sem conhecimento,
              <br />
              <span className="text-cta">você consegue aplicar</span>
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-muted-foreground sm:text-lg">
              Por dois motivos simples:
            </p>
          </header>

          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border-2 border-cta bg-secondary p-6 sm:p-8">
              <p className="text-sm font-black uppercase tracking-wide text-cta">Motivo 1</p>
              <h3 className="mt-2 flex items-center gap-2 text-xl font-black uppercase text-foreground sm:text-2xl">
                <Bot className="h-7 w-7 shrink-0 text-cta" /> A ferramenta é automática
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-foreground sm:text-base">
                Você não precisa saber criar arte, escrever legenda nem prospectar na mão. Liga a MRO no seu notebook, configura uma vez e ela faz o trabalho do dia a dia.
              </p>
            </div>
            <div className="rounded-2xl border-2 border-cta bg-secondary p-6 sm:p-8">
              <p className="text-sm font-black uppercase tracking-wide text-cta">Motivo 2</p>
              <h3 className="mt-2 flex items-center gap-2 text-xl font-black uppercase text-foreground sm:text-2xl">
                <MessageCircle className="h-7 w-7 shrink-0 text-cta" /> Você tem nosso suporte para tudo
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-foreground sm:text-base">
                Da instalação ao primeiro cliente: nossa equipe tira suas dúvidas e os tutoriais mostram cada passo. Você nunca fica sozinho.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Gestão de marketing completa e criação de conteúdo */}
      <MroAutomaticManagement onCta={scrollToPricing} />
      <MroContentAutomation />

      {/* Passo a passo para faturar 5 mil */}
      <section className="border-t border-border bg-card px-3 py-14 sm:px-4 sm:py-20">
        <div className="mx-auto max-w-5xl text-center">
          <span className={eyebrow}><Rocket className="h-4 w-4" /> Passo a passo</span>
          <h2 className="mro-sales-title mt-5 text-2xl uppercase leading-tight sm:text-3xl md:text-4xl">
            O caminho completo para <span className="text-cta">faturar seus 5 mil</span>
          </h2>
          <p className="mx-auto mt-4 max-w-3xl text-sm text-muted-foreground sm:text-lg">
            Você aprende do posicionamento ao contrato fechado, entrega teste ao cliente e ainda recebe materiais prontos para divulgar.
          </p>
          <ol className="mt-8 grid gap-3 text-left sm:grid-cols-2 lg:grid-cols-3">
            {lessons.map((lesson, i) => (
              <li key={lesson} className="flex items-center gap-3 rounded-xl border border-border bg-background p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cta text-sm font-black text-cta-foreground">{i + 1}</span>
                <span className="text-sm font-bold text-foreground sm:text-base">{lesson}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Feedbacks de alunos */}
      <section className="border-t border-border bg-background px-3 py-14 sm:px-4 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <div className="mb-10 text-center">
            <span className={eyebrow}><Star className="h-4 w-4" /> Resultados reais</span>
            <h2 className="mro-sales-title mt-5 text-2xl uppercase sm:text-3xl md:text-4xl">
              Alunos faturando <span className="text-cta">mais de R$5.000</span>
            </h2>
            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
              Veja quem já está lucrando com prestação de serviço usando a MRO
            </p>
          </div>

          <div className="relative">
            <button
              aria-label="Anterior"
              onClick={() => {
                const el = document.getElementById('feedback-carousel');
                if (el) el.scrollBy({ left: -260, behavior: 'smooth' });
              }}
              className="bg-primary absolute left-0 top-1/2 z-10 -ml-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full shadow-lg sm:-ml-4 sm:h-10 sm:w-10"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              aria-label="Próximo"
              onClick={() => {
                const el = document.getElementById('feedback-carousel');
                if (el) el.scrollBy({ left: 260, behavior: 'smooth' });
              }}
              className="bg-primary absolute right-0 top-1/2 z-10 -mr-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full shadow-lg sm:-mr-4 sm:h-10 sm:w-10"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <div
              id="feedback-carousel"
              className="flex cursor-grab snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-4 active:cursor-grabbing sm:gap-4"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', WebkitOverflowScrolling: 'touch' }}
              onMouseDown={(e) => {
                const el = e.currentTarget;
                el.dataset.dragging = 'true';
                el.dataset.startX = String(e.pageX - el.offsetLeft);
                el.dataset.scrollLeft = String(el.scrollLeft);
              }}
              onMouseMove={(e) => {
                const el = e.currentTarget;
                if (el.dataset.dragging !== 'true') return;
                e.preventDefault();
                const x = e.pageX - el.offsetLeft;
                const walk = (x - Number(el.dataset.startX)) * 1.5;
                el.scrollLeft = Number(el.dataset.scrollLeft) - walk;
              }}
              onMouseUp={(e) => { e.currentTarget.dataset.dragging = 'false'; }}
              onMouseLeave={(e) => { e.currentTarget.dataset.dragging = 'false'; }}
            >
              {[
                { id: "eFEZ_jysYvU", title: "Feedback 1" },
                { id: "gRe-VlScXjo", title: "Feedback 2" },
                { id: "wfU12IHauN8", title: "Feedback 3" },
                { id: "8o8ut9yxmnk", title: "Feedback 4" },
                { id: "cZA5lEH8rpE", title: "Feedback 5" },
                { id: "ct5U0Cp61YA", title: "Feedback 6" },
              ].map((video, i) => (
                <div
                  key={i}
                  className="group w-[180px] flex-shrink-0 cursor-pointer select-none snap-start sm:w-[220px] md:w-[240px]"
                  onClick={() => {
                    const el = document.getElementById('feedback-carousel');
                    if (el?.dataset.dragging === 'true') return;
                    openVideo(video.id);
                  }}
                >
                  <div className="relative aspect-[9/16] overflow-hidden rounded-xl border-2 border-border shadow-lg transition-all group-hover:border-cta sm:rounded-2xl">
                    <img
                      src={`https://img.youtube.com/vi/${video.id}/0.jpg`}
                      alt={video.title}
                      loading="lazy"
                      className="pointer-events-none h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 transition-colors group-hover:bg-black/10">
                      <div className="promo-play-red flex h-12 w-12 items-center justify-center rounded-full transition-transform group-hover:scale-110 sm:h-14 sm:w-14">
                        <Play className="promo-play-red-icon ml-1 h-6 w-6 sm:h-7 sm:w-7" />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Serviços que você presta com a MRO — apresentação apenas */}
      <MroServiceBonus
        onCta={scrollToPricing}
        copy={{
          badge: "Home office com a MRO",
          subtitle: "Trabalhando de casa, só com o seu notebook, você presta serviços para empresas e recebe todo mês.",
          tutorialHighlight: "módulo tutorial",
          tutorialSuffix: " em que você aprende a fazer isso passo a passo!",
          closingSub: "Aprenda no módulo tutorial a montar seus pacotes e conquistar clientes.",
          cta: "Quero começar agora",
        }}
      />

      <div className="mro-legacy-dark">
        <RendaExtraAgencyProposal onCta={scrollToPricing} />
      </div>

      <section ref={pricingRef} className="border-t border-border bg-background px-3 py-12 sm:px-4 sm:py-16">
        <div className="mx-auto max-w-4xl">
          <h2 className="mro-sales-title mb-3 text-center text-2xl uppercase sm:mb-4 sm:text-3xl md:text-5xl">
            Oferta especial
          </h2>
          <p className="mb-8 text-center text-base text-muted-foreground sm:mb-10 sm:text-lg">Promoção válida apenas por 8 horas</p>

          <div className="relative overflow-hidden rounded-2xl border-2 border-primary bg-card p-5 shadow-xl sm:rounded-3xl sm:p-8">
            <div className="absolute -top-1 left-1/2 -translate-x-1/2">
              <div className="whitespace-nowrap rounded-b-xl bg-primary px-4 py-1.5 text-xs font-black uppercase text-primary-foreground sm:px-6 sm:py-2 sm:text-sm">
                Desconto especial
              </div>
            </div>

            <div className="mb-6 mt-8 text-center sm:mb-8">
              <h3 className="mb-3 text-xl font-black sm:mb-4 sm:text-2xl md:text-3xl">Plano Anual Completo</h3>

              <div className="mb-2">
                <span className="text-lg text-muted-foreground line-through sm:text-2xl">De R$ 397</span>
              </div>

              <div className="mb-2 text-base text-muted-foreground sm:text-lg">por apenas</div>

              <div className="mb-1 text-cta">
                <span className="text-5xl font-black sm:text-6xl md:text-7xl">12X DE R$30</span>
                <span className="ml-2 text-lg font-medium sm:text-xl md:text-2xl">mensal</span>
              </div>

              <p className="mb-4 text-lg text-muted-foreground sm:text-xl">
                à vista <span className="font-bold text-foreground">R$297 por 1 ano todo</span>
              </p>

              <div className="mro-deadline-chip mb-4 inline-flex items-center gap-2 rounded-full px-4 py-2 sm:px-6 sm:py-3">
                <Flame className="h-5 w-5 sm:h-6 sm:w-6" />
                <span className="text-sm font-black tracking-wide sm:text-lg">R$100 DE DESCONTO!</span>
              </div>

              <div className="flex items-center justify-center gap-2">
                <Timer className="h-4 w-4 text-destructive" />
                <p className="text-xs font-bold text-foreground sm:text-sm">Válido apenas nas próximas 8 horas</p>
              </div>
            </div>

            <div className="mb-6 space-y-3 sm:mb-8 sm:space-y-4">
              {planFeatures.map((feature, i) => (
                <div key={i} className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-cta sm:h-6 sm:w-6" />
                  <span className="text-sm text-foreground sm:text-base">{feature}</span>
                </div>
              ))}
            </div>

            <Button
              onClick={() => {
                if (promoTimeLeft.expired) {
                  toast.error("Promoção expirada! Esta oferta não está mais disponível.");
                  return;
                }
                setShowCheckoutModal(true);
              }}
              disabled={promoTimeLeft.expired}
              className={`${greenBtn} w-full rounded-xl py-5 text-base disabled:opacity-50 sm:py-7 sm:text-xl`}
            >
              {promoTimeLeft.expired ? "PROMOÇÃO EXPIRADA" : "QUERO GARANTIR AGORA"}
            </Button>
            <div className="mt-3 flex items-center justify-center gap-2 sm:gap-4">
              <span className="arrow-bounce-right text-xl sm:text-2xl">▶</span>
              <span className="text-xs font-semibold text-foreground sm:text-sm">CLIQUE ACIMA</span>
              <span className="arrow-bounce-left text-xl sm:text-2xl">◀</span>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground sm:mt-6 sm:gap-4 sm:text-sm">
              <div className="flex items-center gap-1">
                <Shield className="h-3 w-3 sm:h-4 sm:w-4" />
                <span>Compra Segura</span>
              </div>
              <div className="flex items-center gap-1">
                <CreditCard className="h-3 w-3 sm:h-4 sm:w-4" />
                <span>PIX ou Cartão</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Garantia */}
      <section className="bg-background px-3 py-10 sm:px-4 sm:py-16">
        <div className="mx-auto max-w-4xl">
          <div className="rounded-xl border border-cta/40 bg-secondary p-5 sm:rounded-2xl sm:p-8">
            <div className="flex flex-col items-center gap-4 text-center sm:gap-6">
              <div className="flex h-20 w-20 flex-shrink-0 items-center justify-center rounded-full bg-background sm:h-24 sm:w-24">
                <Shield className="h-10 w-10 text-cta sm:h-12 sm:w-12" />
              </div>
              <div>
                <h3 className="mb-2 text-xl font-black text-foreground sm:mb-3 sm:text-2xl md:text-3xl">
                  30 Dias de Resultados Garantidos
                </h3>
                <p className="text-sm text-foreground sm:text-base">
                  Nós garantimos engajamento, clientes, público e vendas utilizando nossa ferramenta de modo contínuo.
                  Se em 30 dias você não estiver completamente satisfeito, devolvemos <strong>100% do seu investimento!</strong>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border bg-card px-3 py-10 sm:px-4 sm:py-16">
        <div className="mx-auto max-w-4xl text-center">
          <h2 className="mro-sales-title mb-4 text-xl uppercase sm:mb-6 sm:text-2xl md:text-4xl">
            Comece hoje, de casa, <span className="text-cta">só com o seu notebook</span>
          </h2>

          <div className="mb-6 flex items-center justify-center gap-2 sm:mb-8 sm:gap-3">
            <Timer className="h-6 w-6 text-destructive sm:h-8 sm:w-8" />
            <span className="text-base font-bold sm:text-xl">Oferta expira em</span>
            <span className="mro-deadline-chip rounded px-2 py-1 font-mono text-base font-bold sm:text-xl">
              {promoTimeLeft.expired ? "EXPIRADO" : timerText}
            </span>
          </div>

          <Button
            onClick={() => {
              if (promoTimeLeft.expired) {
                toast.error("Promoção expirada!");
                return;
              }
              setShowCheckoutModal(true);
            }}
            disabled={promoTimeLeft.expired}
            className={`${greenBtn} rounded-full px-6 py-5 text-sm disabled:opacity-50 sm:px-12 sm:py-7 sm:text-xl`}
          >
            {promoTimeLeft.expired ? "PROMOÇÃO EXPIRADA" : "GARANTIR MEU DESCONTO DE R$297"}
          </Button>
          <div className="mt-3 flex items-center justify-center gap-2 sm:gap-4">
            <span className="arrow-bounce-right text-xl sm:text-2xl">▶</span>
            <span className="text-xs font-semibold text-foreground sm:text-sm">CLIQUE ACIMA</span>
            <span className="arrow-bounce-left text-xl sm:text-2xl">◀</span>
          </div>
        </div>
      </section>

      {/* Video Modal */}
      {showVideoModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-2 sm:p-4"
          onClick={() => setShowVideoModal(false)}
        >
          <button
            aria-label="Fechar vídeo"
            className="mro-plain-link absolute right-2 top-2 z-10 text-white sm:right-4 sm:top-4"
            onClick={() => setShowVideoModal(false)}
          >
            <X className="h-6 w-6 sm:h-8 sm:w-8" />
          </button>
          <div className="aspect-[9/16] max-h-[85vh] w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <iframe
              src={`https://www.youtube.com/embed/${currentVideoUrl}?autoplay=1&rel=0`}
              className="h-full w-full rounded-xl"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {showCheckoutModal && (
        <div className="mro-checkout-overlay fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto p-3 sm:p-4">
          <div className="relative my-4 w-full max-w-md rounded-xl border border-border bg-background p-4 text-foreground shadow-2xl sm:rounded-2xl sm:p-6">
            <button
              aria-label="Fechar"
              onClick={() => setShowCheckoutModal(false)}
              className="mro-plain-link absolute right-3 top-3 text-muted-foreground sm:right-4 sm:top-4"
            >
              <X className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>

            <div className="mb-4 text-center sm:mb-6">
              <h3 className="mb-2 text-xl font-black sm:text-2xl">Finalize seu Cadastro</h3>
              <div className="text-2xl font-black text-cta sm:text-3xl">12X DE R$30 mensal</div>
              <p className="text-xs text-muted-foreground sm:text-sm">à vista R$297 por 1 ano todo</p>
            </div>

            <form onSubmit={handleCheckout} className="space-y-3 sm:space-y-4">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground sm:text-sm">
                  <Mail className="mr-1 inline h-3 w-3 sm:h-4 sm:w-4" />
                  E-mail
                </label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="text-sm sm:text-base"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted-foreground sm:text-sm">
                  <Phone className="mr-1 inline h-3 w-3 sm:h-4 sm:w-4" />
                  Celular com DDD
                </label>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className="text-sm sm:text-base"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-muted-foreground sm:text-sm">
                  <User className="mr-1 inline h-3 w-3 sm:h-4 sm:w-4" />
                  Nome de usuário (login)
                </label>
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => validateUsername(e.target.value)}
                  placeholder="seunome"
                  className={`text-sm sm:text-base ${usernameError ? 'border-destructive' : ''}`}
                  required
                />
                {usernameError && (
                  <p className="mt-1 text-[10px] text-destructive sm:text-xs">{usernameError}</p>
                )}
                <p className="mt-1 text-[10px] text-muted-foreground sm:text-xs">
                  Apenas letras minúsculas, sem espaços ou números
                </p>
              </div>

              <Button
                type="submit"
                disabled={loading || promoTimeLeft.expired}
                className={`${greenBtn} w-full rounded-xl py-5 text-sm sm:py-6 sm:text-base`}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin sm:h-5 sm:w-5" />
                    Processando...
                  </>
                ) : (
                  <>
                    <CreditCard className="mr-2 h-4 w-4 sm:h-5 sm:w-5" />
                    PAGAR AGORA
                  </>
                )}
              </Button>
            </form>

            <div className="mt-3 flex items-center justify-center gap-2 text-[10px] text-muted-foreground sm:mt-4 sm:text-xs">
              <Shield className="h-3 w-3 sm:h-4 sm:w-4" />
              <span>Pagamento 100% seguro via InfiniPay</span>
            </div>
          </div>
        </div>
      )}

      {/* Active Clients */}
      <section className="mro-legacy-dark border-t border-border bg-background px-4 py-8">
        <ActiveClientsSection title="Clientes Ativos" maxClients={15} showRegistration={false} />
      </section>

      <footer className="border-t border-border px-3 py-6 sm:px-4 sm:py-8">
        <div className="mx-auto max-w-7xl text-center text-xs text-muted-foreground sm:text-sm">
          <p>© 2025 MRO - Mais Resultados Online. Todos os direitos reservados.</p>
        </div>
      </footer>
    </div>
  );
};

export default DescontoAlunosRendaExtra;
