/**
 * O canal não identifica quem está ouvindo, então o aviso leva só os códigos do
 * registro. A tela que recebe busca o conteúdo pela API, que aplica as
 * permissões de leitura. Filtros também só valem sobre esses códigos, para
 * ninguém descobrir dados testando valores.
 */
const NOTIFIED_COLUMNS = new Set(["id", "tenant_id", "conversation_id", "contact_id"]);

export function publicChangeRecord(record: Record<string, unknown> | null): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record ?? {}).filter(([column]) => NOTIFIED_COLUMNS.has(column)));
}

export function isAllowedFilter(filter: string | null): boolean {
  return !filter || NOTIFIED_COLUMNS.has(filter.split("=")[0]);
}
