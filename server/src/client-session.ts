import crypto from "node:crypto";
import type { Request } from "express";
import { adminSessionSecret } from "./admin-credentials.js";
import { hasValidAdminSession } from "./admin-session.js";

/**
 * Comprovante de login do cliente, no mesmo formato de
 * `supabase/functions/_shared/client-session.ts`: um login feito no servidor
 * nativo vale nas funções e vice-versa.
 */
const CLIENT_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase();
const sign = (payload: Buffer) => crypto.createHmac("sha256", adminSessionSecret()).update(payload).digest();

export function issueClientSession(product: string, subject: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email: normalize(subject), scope: `client:${product}`, exp: Date.now() + CLIENT_SESSION_TTL_MS }),
    "utf8",
  );
  return `${payload.toString("base64url")}.${sign(payload).toString("base64url")}`;
}

export function isClientSession(token: string | undefined, product: string, subject: string): boolean {
  const parts = token?.trim().split(".") ?? [];
  if (parts.length !== 2 || !normalize(subject)) return false;
  try {
    const payload = Buffer.from(parts[0], "base64url");
    const supplied = Buffer.from(parts[1], "base64url");
    const expected = sign(payload);
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return false;
    const claims = JSON.parse(payload.toString("utf8")) as { email?: unknown; scope?: unknown; exp?: unknown };
    return claims.scope === `client:${product}` &&
      normalize(claims.email) === normalize(subject) &&
      typeof claims.exp === "number" &&
      claims.exp >= Date.now();
  } catch {
    return false;
  }
}

/** O próprio cliente logado naquela conta ou um administrador. */
export function canActForClient(req: Request, product: string, subject: string): boolean {
  return isClientSession(req.header("x-client-token"), product, subject) || hasValidAdminSession(req);
}

export const CLIENT_SESSION_EXPIRED = {
  success: false,
  session_expired: true,
  error: "Sessão expirada. Faça login novamente.",
};
