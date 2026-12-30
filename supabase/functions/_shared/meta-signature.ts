/**
 * Confere se o aviso veio mesmo da Meta: ela assina o corpo de cada envio com a
 * chave secreta do aplicativo (`x-hub-signature-256`). Sem chave configurada ou
 * com assinatura diferente, o aviso é recusado.
 */
import { verifyWebhookSignature } from "./webhook-security.ts";

export async function isSignedByMeta(
  req: Request,
  rawBody: string,
  appSecrets: Array<string | null | undefined>,
): Promise<boolean> {
  const header = req.headers.get("x-hub-signature-256") ?? "";
  if (!header.startsWith("sha256=")) return false;
  for (const candidate of appSecrets) {
    const secret = candidate?.trim();
    if (secret && await verifyWebhookSignature(rawBody, header.slice(7), secret)) return true;
  }
  return false;
}
