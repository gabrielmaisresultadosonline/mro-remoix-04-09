/**
 * Envia a sessão de administrador junto das chamadas aos serviços protegidos.
 *
 * Os painéis chamam o backend de várias formas (cliente gerado e fetch direto).
 * Em vez de repetir o cabeçalho em cada tela, um único ponto anexa o token
 * emitido pelo servidor. Só os serviços listados recebem o cabeçalho, para não
 * alterar as chamadas públicas nem as da extensão.
 */

const PANEL_TOKENS_KEY = 'mro_panel_admin_tokens';
const GLOBAL_SESSION_KEY = 'mro_admin_session';
const INSTAGRAM_ADMIN_SESSION_KEY = 'mro_instagram_admin_session';

/** Serviços que exigem sessão de administrador no servidor. */
export const ADMIN_PROTECTED_FUNCTIONS = new Set([
  'get-users-list',
  'get-connected-users',
  'cache-profile-images',
  'promo33-admin',
  'verify-api-access',
  'empresas-broadcast',
  'euro-sales-summary',
  'affiliate-storage',
  'affiliate-commission-email',
  'broadcast-email',
  'vender-send-email',
  'support-tickets',
  'live-admin',
  'livve-admin',
  'license-admin',
  'prompts-mro-admin',
  'promptsin-admin',
  'hub-api',
  'zapmro-api',
  'mro-tool-api',
  'ads-auth',
  'inteligencia-fotos-manage',
  'inteligencia-fotos-upload',
  'admin-data-storage',
  'load-admin-data',
  'modules-storage',
  'verify-euro-payment',
  'rendaextraligacao-storage',
  'lovable-extension-license',
  'meta-whatsapp-crm',
  'generate-strategy',
  'zapmro-upgrade-fee',
  'renda-extra-aula-register',
  'zapi-proxy',
  'mro-direct-api',
  'mro-direct-oauth',
  'check-expirations',
]);

type PanelTokens = Record<string, { token: string; expiresAt?: number }>;

const readPanelTokens = (): PanelTokens => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(PANEL_TOKENS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? (parsed as PanelTokens) : {};
  } catch {
    return {};
  }
};

/** Guarda a sessão devolvida pelo login próprio de um painel. */
export const savePanelAdminToken = (panel: string, token: unknown, expiresAt?: unknown): boolean => {
  if (typeof token !== 'string' || !token) return false;
  try {
    const tokens = readPanelTokens();
    tokens[panel] = { token, expiresAt: typeof expiresAt === 'number' ? expiresAt : undefined };
    sessionStorage.setItem(PANEL_TOKENS_KEY, JSON.stringify(tokens));
    return true;
  } catch {
    return false;
  }
};

export const getPanelAdminToken = (panel: string): string | null => {
  const entry = readPanelTokens()[panel];
  if (!entry?.token) return null;
  if (typeof entry.expiresAt === 'number' && entry.expiresAt < Date.now()) return null;
  return entry.token;
};

export const clearPanelAdminToken = (panel: string): void => {
  try {
    const tokens = readPanelTokens();
    delete tokens[panel];
    sessionStorage.setItem(PANEL_TOKENS_KEY, JSON.stringify(tokens));
  } catch {
    /* sem armazenamento disponível */
  }
};

const getGlobalAdminToken = (): string | null => {
  try {
    const stored = localStorage.getItem(GLOBAL_SESSION_KEY);
    if (stored) {
      const session = JSON.parse(stored) as { token?: unknown; expiresAt?: unknown };
      const expired = typeof session.expiresAt === 'number' && session.expiresAt < Date.now();
      if (typeof session.token === 'string' && session.token && !expired) return session.token;
    }
  } catch {
    /* sessão inválida: tenta a próxima */
  }
  try {
    return localStorage.getItem(INSTAGRAM_ADMIN_SESSION_KEY) || null;
  } catch {
    return null;
  }
};

/** Serviços que usam a sessão emitida pelo login de outro painel. */
const PANEL_OF: Record<string, string> = { 'inteligencia-fotos-upload': 'inteligencia-fotos-manage' };

/** Token a enviar para um serviço: o do próprio painel ou, na falta, o do /admin. */
export const resolveAdminTokenFor = (functionName: string): string | null => {
  if (!ADMIN_PROTECTED_FUNCTIONS.has(functionName)) return null;
  return getPanelAdminToken(PANEL_OF[functionName] ?? functionName) || getGlobalAdminToken();
};

export const functionNameFromUrl = (url: string): string | null => {
  const match = /\/functions\/v1\/([a-z0-9-]+)/i.exec(url);
  return match ? match[1] : null;
};

let installed = false;

export const installAdminTokenFetch = (): void => {
  if (installed || typeof window === 'undefined' || typeof window.fetch !== 'function') return;
  installed = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const name = functionNameFromUrl(url);
      const token = name ? resolveAdminTokenFor(name) : null;
      if (token) {
        const headers = new Headers(
          typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
        if (!headers.has('x-admin-token')) headers.set('x-admin-token', token);
        return originalFetch(input, { ...init, headers });
      }
    } catch {
      /* em qualquer dúvida, segue a chamada original sem alterar nada */
    }
    return originalFetch(input, init);
  };
};
