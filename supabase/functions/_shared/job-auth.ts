/**
 * Rotinas automáticas (lembretes, vencimentos): só rodam a pedido do próprio
 * servidor, de um administrador logado ou do agendador com o segredo de agenda.
 */
import { isAdminRequest, isServiceRequest } from "./require-admin.ts";

export async function isTrustedJobRequest(req: Request, body: unknown = null): Promise<boolean> {
  if (isServiceRequest(req)) return true;
  if (await isAdminRequest(req, body)) return true;
  const cronSecret = Deno.env.get("LOVABLE_CRON_SECRET")?.trim();
  const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "")?.[1]?.trim();
  return Boolean(cronSecret) && bearer === cronSecret;
}

export function jobDenied(corsHeaders: Record<string, string>): Response {
  return new Response(JSON.stringify({ success: false, error: "Não autorizado" }), {
    status: 401,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
