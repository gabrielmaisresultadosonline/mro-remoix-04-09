/**
 * Comprovante de login do cliente nas áreas com usuário e senha próprios.
 *
 * O servidor devolve `client_token` no login; aqui ele é guardado e enviado nas
 * chamadas aos serviços que mexem nos dados daquela conta. Quem já estava
 * logado antes desta regra recebe o comprovante sem perceber, quando o acesso
 * dele está salvo no aparelho; senão, volta uma vez para a tela de login.
 */
import { getAffiliateCredentials } from "./affiliateSession";
import { functionNameFromUrl } from "./adminRequestToken";

export type ClientProduct = "mro" | "zapmro" | "ads" | "fotos" | "promptsin";
type TokenStore = Partial<Record<ClientProduct, Record<string, string>>>;

/** Fora do prefixo `mro_`: o login limpa essas chaves logo depois de entrar. */
const STORE_KEY = "client_sessions_v1";
const MRO_USER_KEY = "mro_user_session";
const RELOAD_KEY = "client_session_reload";
const RENEW_PAUSE_MS = 60_000;

/** Serviços que exigem o comprovante. */
const PROTECTED: Record<string, ClientProduct> = {
  "user-cloud-storage": "mro",
  "squarecloud-profile-storage": "mro",
  "report-storage": "mro",
  "upload-creative": "mro",
  "upload-profile-screenshot": "mro",
  "generate-creative": "mro",
  "admin-data-storage": "mro",
  "zapmro-user-storage": "zapmro",
  "ads-auth": "ads",
  "ads-balance-checkout": "ads",
  "inteligencia-fotos-manage": "fotos",
  "inteligencia-fotos-upload": "fotos",
  "inteligencia-fotos-generate": "fotos",
  "promptsin-auth": "promptsin",
};

/** Serviços que emitem o comprovante. */
const ISSUERS: Record<string, ClientProduct> = {
  "mro-tool-api": "mro",
  "user-cloud-storage": "mro",
  "zapmro-api": "zapmro",
  "ads-auth": "ads",
  "inteligencia-fotos-auth": "fotos",
  "promptsin-auth": "promptsin",
};

const readStore = (): TokenStore => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? (parsed as TokenStore) : {};
  } catch {
    return {};
  }
};

const writeStore = (store: TokenStore) => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* sem armazenamento: o comprovante vale só enquanto o servidor aceitar novo login */
  }
};

const claimsOf = (token: string): { subject: string; exp: number } | null => {
  try {
    const base64 = token.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as { email?: unknown; exp?: unknown };
    if (typeof claims.email !== "string" || typeof claims.exp !== "number") return null;
    return { subject: claims.email, exp: claims.exp };
  } catch {
    return null;
  }
};

export const saveClientToken = (product: ClientProduct, token: unknown): void => {
  if (typeof token !== "string" || !token) return;
  const claims = claimsOf(token);
  if (!claims) return;
  const store = readStore();
  store[product] = { ...store[product], [claims.subject]: token };
  writeStore(store);
};

/** Comprovante válido da conta; sem conta informada, o que vence por último. */
export const getClientToken = (product: ClientProduct, subject?: string | null): string | null => {
  const valid = Object.values(readStore()[product] ?? {})
    .map((token) => ({ token, claims: claimsOf(token) }))
    .filter((item) => item.claims && item.claims.exp > Date.now())
    .sort((a, b) => b.claims!.exp - a.claims!.exp);
  const wanted = subject?.trim().toLowerCase();
  return (wanted ? valid.find((item) => item.claims!.subject === wanted) : valid[0])?.token ?? null;
};

export const clearClientSession = (product: ClientProduct): void => {
  const store = readStore();
  delete store[product];
  writeStore(store);
};

/** Conta a que a chamada se refere, lida do próprio corpo dela. */
const subjectOf = (body: unknown): string | null => {
  try {
    if (typeof FormData !== "undefined" && body instanceof FormData) return String(body.get("userId") || "") || null;
    if (typeof body !== "string") return null;
    const data = JSON.parse(body) as Record<string, unknown>;
    const value = data.squarecloud_username ?? data.userId ?? data.user_id ?? data.username;
    return typeof value === "string" && value.trim() ? value.trim().toLowerCase() : null;
  } catch {
    return null;
  }
};

const savedLogin = (product: ClientProduct, subject: string | null) => {
  if (product === "mro") {
    const saved = getAffiliateCredentials(subject ?? currentMroUser() ?? undefined);
    return saved && { fn: "mro-tool-api", body: { action: "login", username: saved.squarecloud_username, password: saved.password } };
  }
  if (product === "zapmro") {
    const username = localStorage.getItem("zapmro_username");
    const password = localStorage.getItem("zapmro_password");
    return username && password ? { fn: "zapmro-api", body: { action: "login", identifier: username, password } } : null;
  }
  return null;
};

const currentMroUser = (): string | null => {
  try {
    const session = JSON.parse(localStorage.getItem(MRO_USER_KEY) || "null");
    return session?.isAuthenticated && typeof session.user?.username === "string" ? session.user.username.toLowerCase() : null;
  } catch {
    return null;
  }
};

/** Tela aberta com login antigo e sem como renovar: pede o login de novo, uma vez. */
const askLoginAgain = (product: ClientProduct, subject: string | null): void => {
  try {
    if (product === "mro") {
      const current = currentMroUser();
      if (!current || (subject && subject !== current)) return;
      const session = JSON.parse(localStorage.getItem(MRO_USER_KEY) || "{}");
      // Mantém os dados locais da conta; só a tela de login volta a aparecer.
      localStorage.setItem(MRO_USER_KEY, JSON.stringify({ ...session, isAuthenticated: false }));
    } else if (product === "zapmro") {
      localStorage.removeItem("zapmro_authenticated");
    } else if (product === "fotos") {
      if (!sessionStorage.getItem("inteligencia_fotos_user")) return;
      sessionStorage.removeItem("inteligencia_fotos_user");
    } else if (product === "promptsin") {
      if (!sessionStorage.getItem("promptsin_user")) return;
      sessionStorage.removeItem("promptsin_user");
    } else {
      return;
    }
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < RENEW_PAUSE_MS) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    window.location.reload();
  } catch {
    /* sem armazenamento disponível */
  }
};

let installed = false;

export const installClientTokenFetch = (): void => {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  installed = true;
  const originalFetch = window.fetch.bind(window);
  const renewing = new Map<string, Promise<string | null>>();
  const pausedUntil = new Map<string, number>();

  const capture = async (name: string, response: Response) => {
    const product = ISSUERS[name];
    if (!product || !response.ok) return;
    try {
      const data = await response.clone().json();
      if (data?.success) saveClientToken(product, data.client_token);
    } catch {
      /* resposta sem JSON */
    }
  };

  const renew = (product: ClientProduct, subject: string | null, url: string, headers: Headers): Promise<string | null> => {
    const key = `${product}:${subject ?? ""}`;
    if ((pausedUntil.get(key) ?? 0) > Date.now()) return Promise.resolve(null);
    const pending = renewing.get(key);
    if (pending) return pending;
    const login = savedLogin(product, subject);
    if (!login) return Promise.resolve(null);
    const task = (async () => {
      try {
        const loginHeaders = new Headers({ "Content-Type": "application/json" });
        for (const name of ["apikey", "authorization"]) {
          const value = headers.get(name);
          if (value) loginHeaders.set(name, value);
        }
        const loginUrl = url.replace(/\/functions\/v1\/[^/?#]+.*$/, `/functions/v1/${login.fn}`);
        const response = await originalFetch(loginUrl, { method: "POST", headers: loginHeaders, body: JSON.stringify(login.body) });
        await capture(login.fn, response);
      } catch {
        /* sem conexão: tenta de novo depois da pausa */
      }
      const token = getClientToken(product, subject);
      if (!token) pausedUntil.set(key, Date.now() + RENEW_PAUSE_MS);
      return token;
    })().finally(() => renewing.delete(key));
    renewing.set(key, task);
    return task;
  };

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const name = functionNameFromUrl(url);
    if (!name || (!PROTECTED[name] && !ISSUERS[name])) return originalFetch(input, init);

    const product = PROTECTED[name];
    let nextInit = init;
    let subject: string | null = null;
    if (product) {
      subject = subjectOf(init?.body);
      const headers = new Headers(typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined);
      if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
      // `admin-data-storage` recebe o perfil do Instagram, não a conta do cliente.
      if (name === "admin-data-storage" || name === "generate-creative") subject = product === "mro" ? currentMroUser() : null;
      const token = getClientToken(product, subject) ?? await renew(product, subject, url, headers);
      if (token) {
        headers.set("x-client-token", token);
        nextInit = { ...init, headers };
      }
    }

    const response = await originalFetch(input, nextInit);
    await capture(name, response);
    if (product && response.status === 401) {
      const data = await response.clone().json().catch(() => null);
      if (data?.session_expired) askLoginAgain(product, subject);
    }
    return response;
  };
};
