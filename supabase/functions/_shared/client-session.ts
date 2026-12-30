/**
 * Sessão de cliente das áreas com login próprio (ex.: Promo33).
 *
 * O login devolve um comprovante assinado pelo servidor para aquele e-mail;
 * as demais ações só valem quando o comprovante é do mesmo cliente. Sem o
 * segredo de sessão no ambiente, nenhum comprovante é emitido nem aceito.
 */
import { createAdminSessionToken, verifyAdminSessionToken } from "./admin-session.ts";
import { isAdminRequest, isServiceRequest } from "./require-admin.ts";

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

/** Comprovante enviado pelo navegador no cabeçalho `x-client-token`. */
export const clientTokenFrom = (req: Request): string | null => req.headers.get("x-client-token")?.trim() || null;

/** Há um cliente deste produto logado, seja qual for a conta. */
export async function hasClientSession(req: Request, product: string): Promise<boolean> {
  const key = secret();
  const token = clientTokenFrom(req);
  if (!key || !token) return false;
  return (await verifyAdminSessionToken(token, key, scopeOf(product))) !== null;
}

/**
 * Libera a ação quando quem pede é o dono da conta (comprovante do login dela),
 * um administrador logado ou o próprio servidor.
 */
export async function canActForClient(req: Request, body: unknown, product: string, subject: unknown): Promise<boolean> {
  if (isServiceRequest(req)) return true;
  if (await isClientSession(clientTokenFrom(req), product, subject)) return true;
  return isAdminRequest(req, body);
}

export function clientSessionDenied(corsHeaders: Record<string, string>, status = 200): Response {
  const message = "Sessão expirada. Faça login novamente.";
  return new Response(
    JSON.stringify({ success: false, session_expired: true, message, error: message }),
    { status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}
