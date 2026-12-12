export const EXTRA_RENDZ_DEFAULT_EVENT_DATE = "2026-12-15";
export const EXTRA_RENDZ_LOGO_URL = "https://maisresultadosonline.com.br/assets/logo-mro-Cqe3By7y.png";

export interface ExtraRendzRegistrationInput {
  nome: unknown;
  email: unknown;
  whatsapp: unknown;
  tem_computador: unknown;
}

export interface ExtraRendzRegistration {
  nome: string;
  email: string;
  whatsapp: string;
  tem_computador: boolean;
}

export function isValidExtraRendzEventDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function formatExtraRendzEventDate(value: string): string {
  if (!isValidExtraRendzEventDate(value)) return "Data a confirmar";
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00.000Z`));
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function isValidExtraRendzGroupLink(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isValidExtraRendzPixelId(value: unknown): value is string {
  return typeof value === "string" && /^\d{5,30}$/.test(value);
}

export function isExtraRendzLeadEligible(hasComputer: boolean, registrationSaved: boolean): boolean {
  return hasComputer && registrationSaved;
}

function cleanText(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/[<>]/g, "").trim().slice(0, max) : "";
}

export function parseExtraRendzRegistration(input: ExtraRendzRegistrationInput): ExtraRendzRegistration | null {
  const nome = cleanText(input.nome, 120).replace(/\s+/g, " ");
  const email = cleanText(input.email, 254).toLowerCase();
  const whatsapp = cleanText(input.whatsapp, 30);
  const digits = whatsapp.replace(/\D/g, "");
  if (nome.split(" ").length < 2 || nome.length < 5) return null;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
  if (digits.length < 10 || digits.length > 11) return null;
  if (typeof input.tem_computador !== "boolean") return null;
  return { nome, email, whatsapp, tem_computador: input.tem_computador };
}
