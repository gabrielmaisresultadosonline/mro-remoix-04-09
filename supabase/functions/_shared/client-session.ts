/**
 * Sessão de cliente das áreas com login próprio (ex.: Promo33).
 *
 * O login devolve um comprovante assinado pelo servidor para aquele e-mail;
 * as demais ações só valem quando o comprovante é do mesmo cliente. Sem o
 * segredo de sessão no ambiente, nenhum comprovante é emitido nem aceito.
 */
import { createAdminSessionToken, verifyAdminSessionToken } from "./admin-session.ts";

const CLIENT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const secret = () => Deno.env.get("MRO_ADMIN_SESSION_SECRET")?.trim() || "";
const scopeOf = (product: string) => `client:${product}`;
const normalize = (subject: unknown) => String(subject ?? "").trim().toLowerCase();

export async function issueClientSession(product: string, subject: unknown): Promise<string | null> {
  const key = secret();
  const who = normalize(subject);
  if (!key || !who) return null;
  return createAdminSessionToken({ email: who, scope: scopeOf(product), exp: Date.now() + CLIENT_SESSION_TTL_MS }, key);
}

export async function isClientSession(token: unknown, product: string, subject: unknown): Promise<boolean> {
  const key = secret();
  const who = normalize(subject);
  if (!key || !who || typeof token !== "string" || !token) return false;
  const payload = await verifyAdminSessionToken(token, key, scopeOf(product));
  if (!payload) return false;
  const exp = Number((payload as { exp?: number }).exp);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  return normalize((payload as { email?: string }).email) === who;
}

export function clientSessionDenied(corsHeaders: Record<string, string>): Response {
  return new Response(
    JSON.stringify({ success: false, session_expired: true, message: "Sessão expirada. Faça login novamente." }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}
