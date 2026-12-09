export const INGLESS_PLANS = {
  monthly: { key: 'monthly', name: 'Monthly', price: 67, currency: 'usd', accounts: 1, days: 30, recurring: true },
  annual: { key: 'annual', name: 'Annual', price: 397, currency: 'usd', accounts: 4, days: 365, recurring: false },
} as const;
export type InglessPlanKey = keyof typeof INGLESS_PLANS;
export function resolveInglessPlan(key: unknown) {
  if (key !== 'monthly' && key !== 'annual') throw new Error('Invalid plan');
  return INGLESS_PLANS[key];
}
export function inglessEventId(paymentKey: string) { return `ingless_${paymentKey}`; }
export function inglessExpiry(existing: string | Date | null, days: number, now = Date.now()) {
  const saved = existing ? new Date(existing).getTime() : 0;
  return new Date(Math.max(now, Number.isFinite(saved) ? saved : 0) + days * 86400000).toISOString();
}
export function matchesInglessPayment(session: { payment_status?: string; currency?: string | null; amount_total?: number | null; metadata?: Record<string, string> | null }, plan: ReturnType<typeof resolveInglessPlan>, orderId: string) {
  return session.payment_status === 'paid' && session.currency === 'usd' && session.amount_total === plan.price * 100 && session.metadata?.product === 'mro_ingless' && session.metadata?.order_id === orderId;
}
