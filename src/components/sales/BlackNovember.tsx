import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, Flame, Shield, Tag, Zap } from 'lucide-react';
import { DAILY_DEADLINE_HOUR, nextDailyDeadline, splitTimeLeft } from '@/lib/dailyDeadline';
import { Button } from '@/components/ui/button';
import {
  MRO_BLACK_PROMO,
  MRO_BLACK_PROMO_END_MS,
  MRO_PROMO_REGULAR,
  currentPromoOffer,
  isBlackPromoActive,
  seasonalPromo,
  type MroBlackPromoPlan,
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

const planInfo = (black: boolean): Record<MroBlackPromoPlan, { title: string; tag: string; period: string; features: string[] }> => ({
  annual: {
    title: black ? 'Anual Black' : 'Plano Anual',
    tag: black ? 'BLACK FRIDAY' : 'PLANO ANUAL',
    period: 'Acesso por 1 ano',
    features: [
      `${(black ? MRO_BLACK_PROMO.annual : MRO_PROMO_REGULAR.annual).accounts} contas do Instagram simultâneas fixas`,
      '5 testes todo mês para usar em clientes/outras contas',
      'Ferramenta MRO completa',
      'Área de membros por 1 ano',
      'Grupo VIP no WhatsApp',
      'Suporte VIP',
    ],
  },
  lifetime: {
    title: black ? 'Vitalício Black' : 'Plano Vitalício',
    tag: black ? '⭐ VITALÍCIO BLACK' : '⭐ VITALÍCIO',
    period: 'Acesso vitalício — sem renovação',
    features: [
      `${(black ? MRO_BLACK_PROMO.lifetime : MRO_PROMO_REGULAR.lifetime).accounts} contas do Instagram simultâneas fixas`,
      '5 testes todo mês para usar em clientes/outras contas',
      'Ferramenta MRO completa',
      'Área de membros vitalícia',
      'Grupo VIP no WhatsApp',
      'Suporte VIP',
    ],
  },
});

export interface BlackPlanSelection {
  type: 'annual' | 'lifetime';
  amount: number;
  label: string;
  installments: string;
  oneTime: string;
}

export function blackPlanSelection(plan: MroBlackPromoPlan): BlackPlanSelection {
  const black = isBlackPromoActive();
  const o = currentPromoOffer(plan);
  return {
    type: plan,
    amount: o.price,
    label: planInfo(black)[plan].title,
    installments: `em até ${o.installments}x de ${brl(o.installment)}${o.interestFree ? ' sem juros' : ''}`,
    oneTime: `${brl(o.price)} à vista`,
  };
}

/** Cartões de preço da Black November (anual e vitalício). */
export function BlackNovemberPricing({ onSelect }: { onSelect: (plan: BlackPlanSelection) => void }) {
  const black = useBlackPromoActive();
  const campaign = useSeasonalPromo();
  const PLAN_INFO = planInfo(black);
  return (
    <div className="max-w-6xl mx-auto relative z-10">
      <div className="text-center mb-8 sm:mb-10">
        {black && (
          <span className="inline-flex items-center gap-2 bg-primary text-primary-foreground font-black text-xs tracking-[0.2em] uppercase rounded px-3 py-1 bn-pulse">
            <Tag className="h-3.5 w-3.5" /> Desconto Black Friday
          </span>
        )}
        <h2 className="mro-sales-title text-3xl sm:text-4xl md:text-6xl uppercase mt-4">
          {black ? <>Preços <span className="bn-shimmer-text">Black</span></> : campaign ? campaign.title : 'Escolha seu plano'}
        </h2>
        <p className="text-muted-foreground mt-3 text-base sm:text-lg">
          {black ? 'Valores exclusivos da Black Friday de 28/11 até 30/11 às 14h. Depois voltam para R$397 anual e R$1.200 vitalício.' : campaign ? campaign.validity : 'Os 5 testes mensais continuam iguais.'}
        </p>
        {!black && <DailyDeadlineTimer />}
      </div>

      <div className="grid md:grid-cols-2 gap-6 sm:gap-8">
        {(Object.keys(MRO_BLACK_PROMO) as MroBlackPromoPlan[]).map((plan) => {
          const o = currentPromoOffer(plan);
          const info = PLAN_INFO[plan];
          const off = o.from - o.price;
          return (
            <div key={plan} className="bn-glow-card rounded-2xl sm:rounded-3xl">
              <div className="bn-glow-inner rounded-2xl sm:rounded-3xl p-5 sm:p-8 flex flex-col h-full">
                <div className="flex items-center justify-between gap-2 mb-5">
                  <span className="text-primary font-black text-xs sm:text-sm tracking-widest">{info.tag}</span>
                  {off > 0 && (
                    <span className="bn-off-badge bg-primary text-primary-foreground font-black text-xs sm:text-sm rounded-full px-3 py-1">
                      {brl(off)} OFF
                    </span>
                  )}
                </div>

                <h3 className="text-2xl sm:text-3xl font-bold text-center">{info.title}</h3>
                <div className="bn-value-box text-center mt-4 mb-6 sm:mb-8">
                  {off > 0 && (
                    <p className="text-muted-foreground text-lg">
                      de <span className="line-through">{brl(o.from)}</span> por
                    </p>
                  )}
                  <div className="text-primary">
                    <span className="block text-base sm:text-2xl font-medium">em até {o.installments}x de</span>
                    <span className="block text-5xl sm:text-7xl font-black leading-none mt-1">{brl(o.installment)}</span>
                  </div>
                  {o.interestFree && <p className="text-primary font-black text-lg sm:text-2xl uppercase mt-2">Sem juros</p>}
                  <div className="bn-divider" aria-hidden />
                  <p className="text-muted-foreground text-lg sm:text-xl">
                    ou <span className="text-foreground font-bold">{brl(o.price)} à vista</span>
                  </p>
                  <p className="text-muted-foreground text-xs sm:text-sm mt-1">{info.period}</p>
                  {campaign && <p className="text-primary text-xs mt-2 font-semibold">{campaign.title} · {campaign.validity}</p>}
                  {!black && <DailyDeadlineTimer compact />}
                </div>

                <div className="bn-divider" aria-hidden />

                <div className="space-y-3 mb-6 sm:mb-8 flex-1">
                  {info.features.map((f) => (
                    <div key={f} className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span className="text-muted-foreground text-sm sm:text-base">{f}</span>
                    </div>
                  ))}
                </div>

                <div className="bn-divider" aria-hidden />

                <Button
                  onClick={() => onSelect(blackPlanSelection(plan))}
                  className="bg-cta hover:bg-cta/90 text-cta-foreground w-full font-black text-base sm:text-xl py-5 sm:py-7 rounded-xl bn-cta bn-cta-green"
                >
                  {plan === 'annual' ? (black ? 'QUERO O ANUAL BLACK' : 'QUERO O ANUAL') : (black ? 'QUERO O VITALÍCIO BLACK' : 'QUERO O VITALÍCIO')}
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
    </div>
  );
}
