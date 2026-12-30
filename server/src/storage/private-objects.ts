import path from "node:path";

/**
 * Arquivos com dados de clientes guardados em um bucket público: a lista de
 * perfis do painel e os relatórios. Só o servidor e o administrador leem.
 */
export function isPrivateObject(bucket: string, name: string): boolean {
  const clean = path.posix.normalize(name.replace(/\\/g, "/")).replace(/^(\.\.\/|\/)+/, "").toLowerCase();
  return bucket === "user-data" && (clean === "admin/sync-data.json" || /^reports\/.+\.json$/.test(clean));
}
