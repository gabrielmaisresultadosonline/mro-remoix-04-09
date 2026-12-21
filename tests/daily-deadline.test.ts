import { describe, expect, it } from 'vitest';
import { deadlineIsTomorrow, nextDailyDeadline, splitTimeLeft } from '../src/lib/dailyDeadline';

describe('prazo diário da /ferramentamropromo (horário do visitante)', () => {
  it('quem entra dia 21 às 14h tem até o dia 22 às 12h', () => {
    const now = new Date(2026, 11, 21, 14, 0, 0);
    const end = nextDailyDeadline(now);
    expect(end).toEqual(new Date(2026, 11, 22, 12, 0, 0));
    expect(deadlineIsTomorrow(now, end)).toBe(true);
    expect(splitTimeLeft(end.getTime() - now.getTime())).toEqual({ h: 22, m: 0, s: 0 });
  });

  it('quem entra às 8h vê as 4 horas que faltam até as 12h do mesmo dia', () => {
    const now = new Date(2026, 11, 22, 8, 0, 0);
    const end = nextDailyDeadline(now);
    expect(end).toEqual(new Date(2026, 11, 22, 12, 0, 0));
    expect(deadlineIsTomorrow(now, end)).toBe(false);
    expect(splitTimeLeft(end.getTime() - now.getTime()).h).toBe(4);
  });

  it('às 12h em ponto a janela recomeça para o dia seguinte, inclusive na virada do ano', () => {
    const now = new Date(2026, 11, 31, 12, 0, 0);
    expect(nextDailyDeadline(now)).toEqual(new Date(2027, 0, 1, 12, 0, 0));
  });
});
