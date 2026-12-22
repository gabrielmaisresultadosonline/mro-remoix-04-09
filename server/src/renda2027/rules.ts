/** Regras da /extraoficialrend ("Renda 2027"): cadastro em etapas e liberação do grupo. */

export const RENDA2027_PAGE_PATH = "/extraoficialrend";

export function normalizeRenda2027Name(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  return name.length >= 2 && name.length <= 120 ? name : null;
}

export function normalizeRenda2027Email(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

/** WhatsApp brasileiro com DDD (10 ou 11 dígitos), com ou sem 55 na frente. */
export function normalizeRenda2027Whatsapp(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  let digits = String(value).replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) digits = digits.slice(2);
  return digits.length === 10 || digits.length === 11 ? digits : null;
}

/** Vazio (sem link ainda) ou um link https do WhatsApp. */
export function isValidRenda2027GroupLink(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  if (!value) return true;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && !url.username && !url.password &&
      (host === "chat.whatsapp.com" || host === "whatsapp.com" || host === "www.whatsapp.com" || host === "wa.me");
  } catch {
    return false;
  }
}

export interface Renda2027Registration {
  nome: string;
  email: string;
  whatsapp: string;
  tem_computador: boolean;
}

export function parseRenda2027Registration(input: {
  nome: unknown;
  email: unknown;
  whatsapp: unknown;
  tem_computador: unknown;
}): Renda2027Registration | null {
  const nome = normalizeRenda2027Name(input.nome);
  const email = normalizeRenda2027Email(input.email);
  const whatsapp = normalizeRenda2027Whatsapp(input.whatsapp);
  if (!nome || !email || !whatsapp || typeof input.tem_computador !== "boolean") return null;
  return { nome, email, whatsapp, tem_computador: input.tem_computador };
}

/** O link do grupo só é entregue a quem tem notebook, computador de mesa ou MacBook. */
export function renda2027GroupLinkFor(registration: Pick<Renda2027Registration, "tem_computador">, configuredLink: string): string {
  return registration.tem_computador ? configuredLink : "";
}

/** Só conta como compra do cadastro o pedido feito depois dele. */
export function ordersAfterRegistration<T extends { created_at: string }>(registeredAt: string, orders: T[]): T[] {
  const since = new Date(registeredAt).getTime();
  return orders.filter((o) => new Date(o.created_at).getTime() >= since);
}

/** Evento do Pixel ao concluir o cadastro: Lead só para quem recebeu o link do grupo. */
export function renda2027PixelEvent(groupLink: string): "Lead" | "CompleteRegistration" {
  return groupLink ? "Lead" : "CompleteRegistration";
}

/** A resposta salva encerra o quiz; Não nunca reabre as perguntas desse cadastro. */
export function renda2027CompletionStep(hasComputer: boolean): "done" | "blocked" {
  return hasComputer ? "done" : "blocked";
}
