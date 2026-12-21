import { describe, expect, it } from 'vitest';
import { deadlineIsTomorrow, nextDailyDeadline, splitTimeLeft } from '../src/lib/dailyDeadline';

describe('prazo diário da /ferramentamropromo (horário do visitante)', () => {
  it('quem entra dia 21 às 14h tem 10h, até a meia-noite', () => {
    const now = new Date(2026, 11, 21, 14, 0, 0);
    const end = nextDailyDeadline(now);
    expect(end).toEqual(new Date(2026, 11, 22, 0, 0, 0));
    expect(deadlineIsTomorrow(now, end)).toBe(true);
    expect(splitTimeLeft(end.getTime() - now.getTime())).toEqual({ h: 10, m: 0, s: 0 });
  });

  it('quem entra às 20h vê as 4 horas que faltam', () => {
    const now = new Date(2026, 11, 21, 20, 0, 0);
    expect(splitTimeLeft(nextDailyDeadline(now).getTime() - now.getTime()).h).toBe(4);
  });

  it('à meia-noite em ponto a contagem recomeça com 24h, inclusive na virada do ano', () => {
    const now = new Date(2027, 0, 1, 0, 0, 0);
    expect(nextDailyDeadline(new Date(2026, 11, 31, 23, 59, 59))).toEqual(now);
    expect(nextDailyDeadline(now)).toEqual(new Date(2027, 0, 2, 0, 0, 0));
  });
});
