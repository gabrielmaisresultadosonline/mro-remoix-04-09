import crypto from "node:crypto";

/**
 * Credenciais administrativas do servidor nativo.
 *
 * A senha e o segredo de sessão vêm somente de `server/.env`. Não existe valor
 * reserva no código: se uma variável faltar, o acesso é negado.
 */

const DEFAULT_ADMIN_EMAIL = "mro@gmail.com";

/** Segredo válido só neste processo; substitui a variável ausente sem ser previsível. */
const processOnlySecret = crypto.randomBytes(48).toString("hex");
let warnedSecret = false;

export function adminSessionSecret(): string {
  const configured = process.env.MRO_ADMIN_SESSION_SECRET?.trim();
  if (configured) return configured;
  if (!warnedSecret) {
    warnedSecret = true;
    console.error("[admin] MRO_ADMIN_SESSION_SECRET ausente em server/.env: sessões valem só até reiniciar.");
  }
  return processOnlySecret;
}

function safeEqual(left: string, right: string): boolean {
  const leftHash = crypto.createHash("sha256").update(left).digest();
  const rightHash = crypto.createHash("sha256").update(right).digest();
  return crypto.timingSafeEqual(leftHash, rightHash);
}

/** Confere e-mail e senha contra `server/.env`; sem senha configurada, nega. */
export function matchesConfiguredAdminLogin(email: unknown, password: unknown): boolean {
  const expectedPassword = process.env.MRO_ADMIN_PASSWORD?.trim();
  if (!expectedPassword) return false;
  const expectedEmail = (process.env.MRO_ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL).toLowerCase();
  const inputEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const inputPassword = typeof password === "string" ? password.trim() : "";
  if (!inputEmail || !inputPassword) return false;
  return safeEqual(inputEmail, expectedEmail) && safeEqual(inputPassword, expectedPassword);
}
