/**
 * Credenciais dos painéis administrativos MRO.
 *
 * Regra de segurança: a senha e o segredo de sessão existem SOMENTE no
 * ambiente do servidor (`server/.env`) ou no banco. Nenhum valor reserva fica
 * no código — quando uma variável falta, o acesso é negado (em vez de cair em
 * um valor conhecido que qualquer pessoa com o código poderia usar).
 */

/** O e-mail não é segredo; serve só de padrão quando o ambiente não define outro. */
export const CANONICAL_ADMIN_EMAIL = "mro@gmail.com";

const clean = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized ? normalized : null;
};

/**
 * Valor aleatório criado a cada inicialização. Ocupa o lugar de uma variável
 * ausente para que nenhuma senha digitada nem token forjado consiga coincidir.
 */
const unmatchable = (): string => `${crypto.randomUUID()}${crypto.randomUUID()}`;
const MISSING_PASSWORD = unmatchable();
const MISSING_SESSION_SECRET = unmatchable();

export interface MroAdminCredentials {
  email: string;
  password: string;
  sessionSecret: string;
  /** Falso quando MRO_ADMIN_PASSWORD não está no ambiente. */
  passwordConfigured: boolean;
}

export function resolveMroAdminCredentials(): MroAdminCredentials {
  const password = clean(Deno.env.get("MRO_ADMIN_PASSWORD"));
  const sessionSecret = clean(Deno.env.get("MRO_ADMIN_SESSION_SECRET"));
  if (!password) console.error("[admin] MRO_ADMIN_PASSWORD ausente no ambiente: login por senha do ambiente negado.");
  if (!sessionSecret) console.error("[admin] MRO_ADMIN_SESSION_SECRET ausente no ambiente: sessões administrativas negadas.");
  return {
    email: (clean(Deno.env.get("MRO_ADMIN_EMAIL")) ?? CANONICAL_ADMIN_EMAIL).toLowerCase(),
    password: password ?? MISSING_PASSWORD,
    sessionSecret: sessionSecret ?? MISSING_SESSION_SECRET,
    passwordConfigured: Boolean(password),
  };
}

/** Comparação sem atalho, para o tempo de resposta não revelar a senha. */
function safeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  let diff = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index++) diff |= (a[index] ?? 0) ^ (b[index] ?? 0);
  return diff === 0;
}

/** Confere apenas a senha contra a do ambiente (compatibilidade com painéis antigos). */
export function isMroAdminPassword(password: unknown): boolean {
  const input = clean(typeof password === "string" ? password : null);
  const env = resolveMroAdminCredentials();
  return Boolean(input && env.passwordConfigured && safeEqual(input, env.password));
}

/**
 * Compara as credenciais enviadas com as do ambiente e, quando informadas, com
 * as salvas no banco. Tolerante a espaços acidentais e à caixa do e-mail.
 */
export function isMroAdminLogin(
  email: unknown,
  password: unknown,
  configured?: { email?: string | null; password?: string | null },
): boolean {
  const inputEmail = clean(typeof email === "string" ? email : null)?.toLowerCase();
  const inputPassword = clean(typeof password === "string" ? password : null);
  if (!inputEmail || !inputPassword) return false;

  const pairs: Array<{ email: string; password: string }> = [];
  const env = resolveMroAdminCredentials();
  if (env.passwordConfigured) pairs.push({ email: env.email, password: env.password });

  const configuredEmail = clean(configured?.email)?.toLowerCase();
  const configuredPassword = clean(configured?.password);
  if (configuredEmail && configuredPassword) {
    pairs.push({ email: configuredEmail, password: configuredPassword });
  }

  return pairs.some((pair) => safeEqual(pair.email, inputEmail) && safeEqual(pair.password, inputPassword));
}
