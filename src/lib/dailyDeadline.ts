/**
 * Prazo diário da oferta, sempre no horário do próprio visitante (relógio do aparelho).
 * O prazo é a próxima meia-noite (0h do dia seguinte): a janela vai de meia-noite a meia-noite,
 * então quem entra às 14h vê 10h restantes e quem entra às 20h vê 4h.
 */
export const DAILY_DEADLINE_HOUR = 0;

export function nextDailyDeadline(now: Date = new Date(), hour: number = DAILY_DEADLINE_HOUR): Date {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0, 0);
  if (now.getTime() >= end.getTime()) end.setDate(end.getDate() + 1);
  return end;
}

/** true quando o prazo cai no dia seguinte ao do visitante ("finaliza amanhã"). */
export function deadlineIsTomorrow(now: Date, end: Date): boolean {
  return end.getDate() !== now.getDate() || end.getMonth() !== now.getMonth() || end.getFullYear() !== now.getFullYear();
}

export function splitTimeLeft(ms: number) {
  const left = Math.max(0, ms);
  return {
    h: Math.floor(left / 3600000),
    m: Math.floor((left % 3600000) / 60000),
    s: Math.floor((left % 60000) / 1000),
  };
}
