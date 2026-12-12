import { backend } from "@/integrations/backend/client";
import { getAdminSessionToken } from "@/lib/adminConfig";

export interface ExtraRendzLead {
  id: string;
  nome: string;
  email: string;
  whatsapp: string;
  tem_computador: boolean;
  group_released: boolean;
  created_at: string;
}

export interface ExtraRendzVisit {
  id: string;
  visitor_id: string;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface ExtraRendzStats {
  totals: {
    visits: number;
    unique_visitors: number;
    visits_today: number;
    leads: number;
    leads_today: number;
    with_computer: number;
    group_released: number;
  };
  leads: ExtraRendzLead[];
  visits: ExtraRendzVisit[];
  event_date: string;
  group_link: string;
  pixel_id: string;
  pixel_enabled: boolean;
}

export async function extraRendzCall<T = Record<string, unknown>>(
  body: Record<string, unknown>,
  admin = false,
): Promise<T> {
  const token = admin ? getAdminSessionToken() : null;
  const { data, error } = await backend.functions.invoke("extrarendz-api", {
    body,
    headers: token ? { "x-admin-token": token } : undefined,
  });
  if (error) {
    let message = "Não foi possível conectar. Tente novamente.";
    try {
      const detail = await error.context?.json();
      message = detail?.error || message;
    } catch {
      // Mantém a mensagem de conexão quando não há JSON de detalhe.
    }
    throw new Error(message);
  }
  if (!data?.success) throw new Error(data?.error || "Não foi possível concluir a solicitação.");
  return data as T;
}

export async function extraRendzLogin(email: string, password: string): Promise<void> {
  const { data, error } = await backend.functions.invoke("lovablack-api", {
    body: { action: "admin_login", email: email.trim(), password },
  });
  if (error || !data?.success || !data.token) {
    throw new Error("Credenciais inválidas ou serviço de acesso indisponível.");
  }
  localStorage.setItem("mro_admin_session", JSON.stringify({
    email: email.trim().toLowerCase(),
    token: data.token,
    expiresAt: data.expires_at,
    loginAt: new Date().toISOString(),
  }));
}
