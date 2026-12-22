import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, Flame, Info, MessageCircle, Shield, Tag, X, Zap } from 'lucide-react';
import { DAILY_DEADLINE_HOUR, nextDailyDeadline, splitTimeLeft } from '@/lib/dailyDeadline';
import { Button } from '@/components/ui/button';
import {
  MRO_BLACK_PROMO,
  MRO_BLACK_PROMO_END_MS,
  MRO_PROMO_REGULAR,
  currentPromoOffer,
  isBlackPromoActive,
  promoPlansOnSale,
  seasonalPromo,
  type MroPromoPlan,
} from '../../../supabase/functions/_shared/mro-black-promo';

const brl = (n: number) => `R$${n.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`;

/** Fim da Black Friday: 30/11 às 14:00 (horário de Brasília). */
function blackNovemberEnd() {
  return new Date(MRO_BLACK_PROMO_END_MS);
}

/** true enquanto a Black estiver ativa; volta aos valores normais às 14h de 30/11. */
export function useBlackPromoActive() {
  const [active, setActive] = useState(() => isBlackPromoActive());
  useEffect(() => {
    if (Date.now() >= MRO_BLACK_PROMO_END_MS) return;
    const t = setInterval(() => setActive(isBlackPromoActive()), 1000);
    return () => clearInterval(t);
  }, []);
  return active;
}

/** Atualiza também páginas que permanecem abertas na virada do mês. */
export function useSeasonalPromo() {
  const [phase, setPhase] = useState(() => seasonalPromo()?.phase);
  useEffect(() => {
    const refresh = () => setPhase(seasonalPromo()?.phase);
    const timer = setInterval(refresh, 1000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  return phase ? seasonalPromo() : null;
}

export function SeasonalPromoBanner({ compact = false }: { compact?: boolean }) {
  const campaign = useSeasonalPromo();
  if (!campaign) return null;
  return (
    <div className={compact ? 'border-y border-primary/40 bg-primary/10 px-4 py-3 text-center' : 'bg-primary text-primary-foreground px-4 py-6 sm:py-8 text-center'}>
      <p className={compact ? 'text-sm font-bold' : 'text-2xl sm:text-4xl font-black uppercase'}>{campaign.title}</p>
      <p className={compact ? 'text-xs mt-1' : 'text-xs sm:text-sm mt-2'}>{campaign.validity}</p>
    </div>
  );
}

function useCountdown() {
  const end = useMemo(() => blackNovemberEnd(), []);
  const [left, setLeft] = useState(() => end.getTime() - Date.now());
  useEffect(() => {
    const t = setInterval(() => setLeft(end.getTime() - Date.now()), 1000);
    return () => clearInterval(t);
  }, [end]);
  if (left <= 0) return null;
  const d = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return { d, h, m, s };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Faixa amarela fixa no topo: só "BLACK FRIDAY" e a contagem regressiva. */
export function BlackNovemberTopBar() {
  const cd = useCountdown();
  return (
    <div className="sticky top-0 z-[60] bg-primary text-primary-foreground border-b border-primary">
      <div className="flex items-center justify-center gap-3 px-3 py-2">
        <span className="inline-flex items-center gap-2 font-black text-sm sm:text-base tracking-[0.3em] uppercase">
          <Flame className="h-4 w-4" /> Black Friday
        </span>
        {cd && (
          <span className="shrink-0 bg-background text-primary px-2 sm:px-3 py-1 rounded font-mono text-xs sm:text-sm font-bold tabular-nums">
            <span className="hidden sm:inline text-foreground font-sans mr-2">TERMINA EM</span>
            {cd.d > 0 ? `${cd.d}d ` : ''}{pad(cd.h)}:{pad(cd.m)}:{pad(cd.s)}
          </span>
        )}
      </div>
    </div>
  );
}

function useDailyDeadline() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const end = nextDailyDeadline(now);
  const { h, m, s } = splitTimeLeft(end.getTime() - now.getTime());
  // O prazo é a meia-noite que encerra o dia do visitante: a oferta sempre finaliza hoje e renova à 00h.
  const label = 'Finaliza hoje';
  return { h, m, s, label };
}

/** Cronômetro do prazo diário junto dos valores (grande no título, compacto dentro de cada plano). */
export function DailyDeadlineTimer({ compact = false }: { compact?: boolean }) {
  const { h, m, s, label } = useDailyDeadline();
  if (compact) {
    return (
      <p className="mro-deadline-chip mt-3 inline-flex items-center justify-center gap-2 rounded-full px-3 py-1 text-xs sm:text-sm font-bold" data-testid="daily-deadline-plan">
        <Clock className="h-3.5 w-3.5" /> {label} · <span className="font-mono tabular-nums">{pad(h)}:{pad(m)}:{pad(s)}</span>
      </p>
    );
  }
  const cells: [string, string][] = [[pad(h), 'horas'], [pad(m), 'min'], [pad(s), 'seg']];
  return (
    <div className="mt-5 flex flex-col items-center gap-2" data-testid="daily-deadline-pricing">
      <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-black uppercase tracking-[0.2em]">
        <Clock className="h-4 w-4" /> {label} às {pad(DAILY_DEADLINE_HOUR)}h
      </span>
      <div className="flex items-start gap-2 sm:gap-3">
        {cells.map(([value, unit]) => (
          <div key={unit} className="mro-deadline-cell flex w-16 sm:w-20 flex-col items-center rounded-xl py-2 sm:py-3">
            <span className="font-mono text-2xl sm:text-4xl font-black tabular-nums leading-none">{value}</span>
            <span className="mt-1 text-[10px] sm:text-xs font-bold uppercase tracking-widest">{unit}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Faixa fixa no topo fora da Black Friday: prazo diário no horário do próprio visitante. */
export function DailyDeadlineTopBar() {
  const { h, m, s, label } = useDailyDeadline();
  return (
    <div className="sticky top-0 z-[60] bg-primary text-primary-foreground border-b border-primary" data-testid="daily-deadline-bar">
      <div className="flex items-center justify-center gap-2 sm:gap-3 px-3 py-2 flex-wrap">
        <span className="inline-flex items-center gap-2 font-black text-xs sm:text-base tracking-[0.15em] sm:tracking-[0.25em] uppercase">
          <Clock className="h-4 w-4" /> {label} às {pad(DAILY_DEADLINE_HOUR)}h
        </span>
        <span className="shrink-0 bg-background text-primary px-2 sm:px-3 py-1 rounded font-mono text-xs sm:text-sm font-bold tabular-nums">
          <span className="hidden sm:inline text-foreground font-sans mr-2">FALTAM</span>
          {pad(h)}:{pad(m)}:{pad(s)}
        </span>
      </div>
    </div>
  );
}

/** Brilhos dourados subindo pela página (decorativo). */
export function BlackNovemberSparkles() {
  const sparks = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: (i * 37) % 100,
        size: 2 + ((i * 7) % 4),
        delay: (i * 1.3) % 12,
        duration: 9 + ((i * 5) % 8),
      })),
    [],
  );
  return (
    <div className="bn-sparkles pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {sparks.map((s, i) => (
        <span
          key={i}
          className="bn-spark"
          style={{
            left: `${s.left}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

/** Selo "Desconto Black Friday" — fica no meio da página, não no topo. */
export function BlackNovemberBadge() {
  return (
    <div className="flex justify-center my-6 sm:my-8">
      <div className="inline-flex items-center gap-2 rounded-full border border-primary/60 bg-primary/10 px-4 py-1.5 text-primary text-[11px] sm:text-xs font-black tracking-[0.25em] uppercase bn-pulse">
        <Zap className="h-3.5 w-3.5" /> Desconto Black Friday
      </div>
    </div>
  );
}

/** Fitas cruzadas estilo Black Friday no meio da página. */
export function BlackNovemberTapes() {
  const words = Array.from({ length: 10 }, () => 'BLACK FRIDAY · DESCONTO BLACK ·');
  return (
    <div className="relative h-36 sm:h-44 overflow-hidden my-2" aria-hidden>
      <div className="bn-tape absolute left-[-10%] right-[-10%] top-1/2 -translate-y-1/2 -rotate-3">
        <div className="bn-tape-track flex w-max gap-6 py-2 sm:py-3">
          {[...words, ...words].map((w, i) => <span key={i} className="whitespace-nowrap">{w}</span>)}
        </div>
      </div>
      <div className="bn-tape bn-tape-dark absolute left-[-10%] right-[-10%] top-1/2 -translate-y-1/2 rotate-3">
        <div className="bn-tape-track bn-tape-reverse flex w-max gap-6 py-2 sm:py-3">
          {[...words, ...words].map((w, i) => <span key={i} className="whitespace-nowrap">{w}</span>)}
        </div>
      </div>
    </div>
  );
}

const yearFeatures = (accounts: number) => [
  accounts === 1 ? '1 conta do Instagram fixa' : `${accounts} contas do Instagram simultâneas fixas`,
  '5 testes todo mês para usar em clientes/outras contas',
  'Ferramenta MRO completa',
  'Área de membros por 1 ano',
  'Grupo VIP no WhatsApp',
  'Suporte VIP',
];
const lifetimeFeatures = (accounts: number) => [
  `${accounts} contas do Instagram simultâneas fixas`,
  '5 testes todo mês para usar em clientes/outras contas',
  'Ferramenta MRO completa',
  'Área de membros vitalícia',
  'Grupo VIP no WhatsApp',
  'Suporte VIP',
];

/** Contato do suporte para quem precisa de mais contas que o plano de agência. */
const MORE_ACCOUNTS_WHATSAPP = `https://wa.me/555192835863?text=${encodeURIComponent('Olá! Preciso de mais contas no plano de agência da MRO.')}`;

const planInfo = (black: boolean): Record<MroPromoPlan, { title: string; tag: string; period: string; cta: string; features: string[] }> => ({
  solo: {
    title: 'Plano Anual 1 conta',
    tag: 'ANUAL · 1 CONTA',
    period: 'Acesso por 1 ano',
    cta: 'QUERO O ANUAL 1 CONTA',
    features: yearFeatures(MRO_PROMO_REGULAR.solo.accounts),
  },
  annual: {
    title: black ? 'Anual Black' : 'Plano Anual 4 contas',
    tag: black ? 'BLACK FRIDAY' : 'ANUAL · 4 CONTAS',
    period: 'Acesso por 1 ano',
    cta: black ? 'QUERO O ANUAL BLACK' : 'QUERO O ANUAL 4 CONTAS',
    features: yearFeatures((black ? MRO_BLACK_PROMO.annual : MRO_PROMO_REGULAR.annual).accounts),
  },
  lifetime: {
    title: black ? 'Vitalício Black' : 'Plano Vitalício',
    tag: black ? '⭐ VITALÍCIO BLACK' : '⭐ VITALÍCIO',
    period: 'Acesso vitalício — sem renovação',
    cta: black ? 'QUERO O VITALÍCIO BLACK' : 'QUERO O VITALÍCIO',
    features: lifetimeFeatures((black ? MRO_BLACK_PROMO.lifetime : MRO_PROMO_REGULAR.lifetime).accounts),
  },
  agencia: {
    title: 'Plano Vitalício Agências',
    tag: '⭐ AGÊNCIAS · 20 CONTAS',
    period: 'Acesso vitalício — sem renovação',
    cta: 'QUERO O PLANO AGÊNCIAS',
    features: lifetimeFeatures(MRO_PROMO_REGULAR.agencia.accounts),
  },
});

export interface BlackPlanSelection {
  type: MroPromoPlan;
  amount: number;
  label: string;
  installments: string;
  oneTime: string;
}

export function blackPlanSelection(plan: MroPromoPlan): BlackPlanSelection {
  const black = isBlackPromoActive();
  const o = currentPromoOffer(plan);
  return {
    type: plan,
    amount: o.price,
    label: planInfo(black)[plan].title.replace(/^Plano /, ''),
    installments: `em até ${o.installments}x de ${brl(o.installment)}`,
    oneTime: `${brl(o.price)} à vista`,
  };
}

/** Cartões de preço da Black November (anual e vitalício). */
export function BlackNovemberPricing({ onSelect }: { onSelect: (plan: BlackPlanSelection) => void }) {
  const black = useBlackPromoActive();
  useSeasonalPromo(); // atualiza os valores na virada do mês
  const PLAN_INFO = planInfo(black);
  const [accountsInfo, setAccountsInfo] = useState<MroPromoPlan | null>(null);
  const infoAccounts = accountsInfo ? currentPromoOffer(accountsInfo).accounts : 0;
  const infoLifetime = accountsInfo === 'lifetime' || accountsInfo === 'agencia';
  useEffect(() => {
    if (!accountsInfo) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setAccountsInfo(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [accountsInfo]);
  return (
    <div className="max-w-6xl mx-auto relative z-10">
      <div className="text-center mb-8 sm:mb-10">
        {black && (
          <span className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black text-xs tracking-[0.2em] uppercase rounded px-3 py-1 bn-pulse">
            <Tag className="h-3.5 w-3.5" /> Desconto Black Friday
          </span>
        )}
        <h2 className="mro-sales-title text-3xl sm:text-4xl md:text-6xl uppercase mt-4">
          {black ? <>Preços <span className="bn-shimmer-text">Black</span></> : 'Escolha seu plano'}
        </h2>
        <p className="text-muted-foreground mt-3 text-base sm:text-lg">
          {black ? 'Valores exclusivos da Black Friday de 28/11 até 30/11 às 14h. Depois voltam para R$397 anual e R$1.200 vitalício.' : 'Todos os planos incluem 5 testes mensais.'}
        </p>
        {!black && <DailyDeadlineTimer />}
      </div>

      <div className={`grid md:grid-cols-2 gap-6 sm:gap-8 ${black ? '' : 'lg:grid-cols-3 lg:gap-6'}`}>
        {promoPlansOnSale().map((plan) => {
          const o = currentPromoOffer(plan);
          const info = PLAN_INFO[plan];
          const off = o.from - o.price;
          return (
            <div key={plan} data-testid={`plan-card-${plan}`} className={`bn-glow-card rounded-2xl sm:rounded-3xl ${plan === 'agencia' ? 'md:col-span-2 lg:col-span-1' : ''}`}>
              <div className="bn-glow-inner rounded-2xl sm:rounded-3xl p-5 sm:p-8 flex flex-col h-full">
                <div className="flex items-center justify-between gap-2 mb-5">
                  <span className="text-primary font-black text-xs sm:text-sm tracking-widest">{info.tag}</span>
                  {off > 0 && (
                    <span className="bn-off-badge bg-primary text-primary-foreground font-black text-xs sm:text-sm rounded-full px-3 py-1">
                      {brl(off)} OFF
                    </span>
                  )}
                </div>

                <h3 className={`text-2xl sm:text-3xl font-bold text-center ${black ? '' : 'lg:min-h-[4.5rem] lg:flex lg:items-center lg:justify-center'}`}>{info.title}</h3>
                <div className="bn-value-box text-center mt-4 mb-6 sm:mb-8">
                  {off > 0 && (
                    <p className="text-muted-foreground text-lg">
                      de <span className="line-through">{brl(o.from)}</span> por
                    </p>
                  )}
                  <div className="text-primary">
                    <span className="block text-base sm:text-2xl font-medium">em até {o.installments}x de</span>
                    <span className={`block text-5xl sm:text-7xl font-black leading-none mt-1 ${black ? '' : 'lg:text-6xl'}`}>{brl(o.installment)}</span>
                  </div>
                  <div className="bn-divider" aria-hidden />
                  <p className="text-muted-foreground text-lg sm:text-xl">
                    ou <span className="text-foreground font-bold">{brl(o.price)} à vista</span>
                  </p>
                  <p className="text-muted-foreground text-xs sm:text-sm mt-1">{info.period}</p>
                  {!black && <DailyDeadlineTimer compact />}
                </div>

                <div className="bn-divider" aria-hidden />

                <div className="space-y-3 mb-6 sm:mb-8 flex-1">
                  {info.features.map((f, i) => (
                    <div key={f} className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span className="text-muted-foreground text-sm sm:text-base">{f}</span>
                      {i === 0 && (
                        <button
                          type="button"
                          onClick={() => setAccountsInfo(plan)}
                          aria-label="Como funcionam as contas fixas"
                          data-testid={`accounts-info-${plan}`}
                          className="mro-accounts-info -my-1.5 ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                        >
                          <Info className="h-5 w-5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {plan === 'agencia' && (
                  <a
                    href={MORE_ACCOUNTS_WHATSAPP}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="more-accounts-support"
                    className="mb-6 flex items-center justify-center gap-2 rounded-xl border-2 border-cta px-4 py-3 text-center text-sm sm:text-base font-bold text-foreground hover:bg-cta/10"
                  >
                    <MessageCircle className="h-5 w-5 shrink-0 text-cta" />
                    <span>Precisa de mais contas? Entre em contato com nosso suporte.</span>
                  </a>
                )}

                <div className="bn-divider" aria-hidden />

                <Button
                  data-testid={`plan-cta-${plan}`}
                  onClick={() => onSelect(blackPlanSelection(plan))}
                  className="bg-cta hover:bg-cta/90 text-cta-foreground w-full font-black text-base sm:text-xl py-5 sm:py-7 rounded-xl bn-cta bn-cta-green"
                >
                  {info.cta}
                </Button>

                <div className="flex items-center justify-center gap-4 mt-4 text-xs sm:text-sm text-muted-foreground flex-wrap">
                  <span className="flex items-center gap-1"><Shield className="w-4 h-4" /> Compra Segura</span>
                  <span className="flex items-center gap-1"><CreditCard className="w-4 h-4" /> PIX ou Cartão</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {accountsInfo && (
        <div
          className="mro-checkout-overlay fixed inset-0 z-[100] bg-background/90 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => setAccountsInfo(null)}
          data-testid="accounts-info-dialog"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="accounts-info-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-card border border-border/30 rounded-xl sm:rounded-2xl max-w-md w-full p-5 sm:p-7 relative my-4 text-left"
          >
            <button
              type="button"
              onClick={() => setAccountsInfo(null)}
              aria-label="Fechar"
              className="absolute top-3 right-3 sm:top-4 sm:right-4 text-muted-foreground hover:text-foreground"
            >
              <X className="w-6 h-6" />
            </button>
            <div className="flex items-center gap-3 pr-8">
              <span className="mro-accounts-info inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"><Info className="h-6 w-6" /></span>
              <h3 id="accounts-info-title" className="text-xl sm:text-2xl font-bold">Como funcionam as contas fixas</h3>
            </div>
            <p className="mt-4 text-sm sm:text-base font-bold text-foreground">
              {infoAccounts === 1 ? 'Este plano inclui 1 conta fixa do Instagram.' : `Este plano inclui ${infoAccounts} contas fixas do Instagram.`}
            </p>
            <ul className="mt-3 space-y-3 text-sm sm:text-base text-muted-foreground">
              <li className="flex gap-3"><CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" /><span>As contas são <strong className="text-foreground">fixas</strong>: depois que a conta é adicionada pela primeira vez no sistema e começa a ser utilizada, ela <strong className="text-foreground">não pode mais ser removida</strong> nem trocada por outra.</span></li>
              <li className="flex gap-3"><CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" /><span>{infoLifetime
                ? <>Cada conta adicionada fica <strong className="text-foreground">ativa e em funcionamento enquanto durar o seu acesso vitalício</strong>.</>
                : <>Cada conta adicionada fica <strong className="text-foreground">ativa por 1 ano em funcionamento</strong>.</>}</span></li>
              <li className="flex gap-3"><CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" /><span>Por isso, escolha com atenção quais contas vai cadastrar. Para testar em outras contas ou em clientes, use os 5 testes mensais.</span></li>
            </ul>
            <Button onClick={() => setAccountsInfo(null)} className="bg-cta hover:bg-cta/90 text-cta-foreground w-full font-black mt-6 py-5 rounded-xl">ENTENDI</Button>
          </div>
        </div>
      )}
    </div>
  );
}
