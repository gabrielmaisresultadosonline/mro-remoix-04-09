import { MRO_AFFILIATE_COMMISSIONS, MRO_PROMO_REGULAR } from "../../supabase/functions/_shared/mro-black-promo";

const money = (value: number) => value.toLocaleString("pt-BR");

/** Comissão por plano vendido pelo link do afiliado (valores do módulo compartilhado). */
export const AFFILIATE_COMMISSION_PLANS = [
  { key: "solo", title: "Anual · 1 conta", price: MRO_PROMO_REGULAR.solo.price, commission: MRO_AFFILIATE_COMMISSIONS.solo },
  { key: "annual", title: "Anual · 4 contas", price: MRO_PROMO_REGULAR.annual.price, commission: MRO_AFFILIATE_COMMISSIONS.anual },
  { key: "agencia", title: "Vitalício Agências · 20 contas", price: MRO_PROMO_REGULAR.agencia.price, commission: MRO_AFFILIATE_COMMISSIONS.agencia },
] as const;

export function AffiliateCommissionCards() {
  return (
    <div className="grid gap-3 sm:grid-cols-3" data-testid="affiliate-commissions">
      {AFFILIATE_COMMISSION_PLANS.map((plan) => (
        <div key={plan.key} className="rounded-xl border border-yellow-500/40 bg-yellow-500/5 p-4">
          <p className="text-xs font-black uppercase tracking-widest text-yellow-400">{plan.title}</p>
          <p className="mt-1 text-xs text-zinc-400">Cliente paga R$ {money(plan.price)}</p>
          <p className="mt-2 text-3xl font-black text-green-400">R$ {plan.commission}</p>
          <p className="text-[11px] text-zinc-500">de comissão para você</p>
        </div>
      ))}
    </div>
  );
}
