/** Regras do "Site Oficial" (/ferramentamropromo): quiz do grupo e vínculo cadastro → compra. */

export const SITE_OFICIAL_GROUP_LINK = "https://chat.whatsapp.com/HQIRZucVCpo1504xK7OZhL";
export const SITE_OFICIAL_ORDER_SOURCE = "blackpromo";

export const SITE_OFICIAL_EVENTS = [
  "visit",
  "values_click",
  "group_click",
  "quiz_no_computer",
  "checkout_open",
  "checkout_start",
] as const;
export type SiteOficialEvent = (typeof SITE_OFICIAL_EVENTS)[number];

export function isSiteOficialEvent(value: unknown): value is SiteOficialEvent {
  return typeof value === "string" && (SITE_OFICIAL_EVENTS as readonly string[]).includes(value);
}

/** Aceita link do perfil, @nome ou nome; devolve o usuário em minúsculas, sem @. */
export function normalizeInstagramHandle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let v = value.trim().toLowerCase();
  if (!v) return null;
  const link = v.match(/instagram\.com\/([^/?#\s]+)/);
  if (link) v = link[1];
  v = v.replace(/^@+/, "").replace(/\/+$/, "");
  return /^[a-z0-9._]{1,30}$/.test(v) ? v : null;
}

/** WhatsApp brasileiro com DDD (10 ou 11 dígitos), com ou sem 55 na frente. */
export function normalizeWhatsappNumber(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  let digits = String(value).replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) digits = digits.slice(2);
  return digits.length === 10 || digits.length === 11 ? digits : null;
}

/** Chave de comparação: DDD + últimos 8 dígitos (ignora o 9 extra e o 55). */
export function phoneMatchKey(value: unknown): string | null {
  const digits = normalizeWhatsappNumber(value);
  return digits ? digits.slice(0, 2) + digits.slice(-8) : null;
}

export interface SiteOficialLeadInput {
  has_computer: unknown;
  has_business: unknown;
  instagram: unknown;
  whatsapp: unknown;
}

export interface SiteOficialLead {
  has_business: boolean;
  instagram: string;
  whatsapp: string;
}

/** Só libera o grupo para quem tem computador e informou Instagram e WhatsApp válidos. */
export function parseSiteOficialLead(input: SiteOficialLeadInput): SiteOficialLead | null {
  if (input.has_computer !== true || typeof input.has_business !== "boolean") return null;
  const instagram = normalizeInstagramHandle(input.instagram);
  const whatsapp = normalizeWhatsappNumber(input.whatsapp);
  if (!instagram || !whatsapp) return null;
  return { has_business: input.has_business, instagram, whatsapp };
}

export interface SiteOficialOrderRef {
  email: string | null;
  phone: string | null;
  status: string | null;
}

export function isPaidOrderStatus(status: unknown): boolean {
  return status === "paid" || status === "completed";
}

export type LeadPurchaseStatus = "purchased" | "checkout" | "lead";

/**
 * Cadastro vira "compra aprovada" quando um pedido pago da página bate com o
 * WhatsApp informado ou com o e-mail usado no checkout pelo mesmo navegador.
 */
export function matchLeadOrder<T extends SiteOficialOrderRef>(
  lead: { whatsapp: string; checkoutEmails: string[] },
  orders: T[],
): { status: LeadPurchaseStatus; order: T | null } {
  const key = phoneMatchKey(lead.whatsapp);
  const emails = new Set(lead.checkoutEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));
  const matches = orders.filter((o) => {
    const samePhone = key !== null && phoneMatchKey(o.phone ?? "") === key;
    const sameEmail = !!o.email && emails.has(o.email.trim().toLowerCase());
    return samePhone || sameEmail;
  });
  const paid = matches.find((o) => isPaidOrderStatus(o.status));
  if (paid) return { status: "purchased", order: paid };
  if (matches[0]) return { status: "checkout", order: matches[0] };
  return { status: "lead", order: null };
}
