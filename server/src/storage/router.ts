/**
 * Storage local (arquivos na hospedagem, sem depender de serviço externo).
 *
 * Layout em disco:
 *   {STORAGE_ROOT}/{bucket}/{caminho...}
 *
 * Mantemos exatamente os mesmos caminhos usados hoje, então as URLs públicas
 * já gravadas no banco continuam resolvendo depois do rewrite de domínio.
 * Metadados de bucket/objeto ficam no Postgres (tabelas `storage_*`), o que
 * permite listar, assinar e aplicar permissão sem varrer o filesystem.
 */

import express, { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs/promises";
import { createReadStream } from "node:fs";
import crypto from "node:crypto";
import mime from "mime-types";
import { env } from "../env.js";
import { adminQuery } from "../db.js";
import { resolveAuth, isServiceRole } from "../auth-context.js";
import { RestError } from "../rest/identifiers.js";
import { hasValidAdminSession } from "../admin-session.js";
import { isPrivateObject } from "./private-objects.js";
import { visitorUploadProblem } from "./upload-validation.js";

export const storageRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.storage.maxFileSizeBytes },
});

const rawObjectUpload = express.raw({ type: "*/*", limit: env.storage.maxFileSizeBytes });
const jsonBody = express.json({ limit: "50mb" });

/**
 * O SDK envia Blob/File como binário puro. Integrações legadas podem enviar
 * multipart/form-data. Apenas um parser pode consumir o stream da requisição.
 */
function parseObjectUpload(req: Request, res: Response, next: NextFunction): void {
  if (req.is("multipart/form-data")) {
    // storage-js usa um campo sem nome para Blob/File em algumas versões;
    // integrações legadas usam `file`. Aceitamos qualquer nome, mas apenas o
    // primeiro arquivo é processado abaixo.
    upload.any()(req, res, (error?: unknown) => {
      if (!error) {
        next();
        return;
      }
      if (error instanceof multer.MulterError) {
        next(new RestError(
          error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
          error.code === "LIMIT_FILE_SIZE"
            ? "Arquivo maior que o limite permitido."
            : "Não foi possível interpretar o arquivo enviado.",
          error.message,
          error.code,
        ));
        return;
      }
      next(error);
    });
    return;
  }
  rawObjectUpload(req, res, next);
}

/**
 * Confirma no boot que o mesmo processo do backend consegue gravar no storage.
 * Assim uma permissão incorreta é detectada antes de o painel receber HTTP 500.
 */
export async function ensureStorageWritable(): Promise<void> {
  const probeDirectory = path.join(env.storage.root, ".health");
  const probeFile = path.join(probeDirectory, `write-${process.pid}.tmp`);
  await fs.mkdir(probeDirectory, { recursive: true });
  await fs.writeFile(probeFile, "ok", { encoding: "utf8" });
  await fs.rm(probeFile, { force: true });
}

function storageWriteError(error: unknown, bucket: string, name: string): RestError {
  const fsError = error as NodeJS.ErrnoException;
  const code = typeof fsError?.code === "string" ? fsError.code : "STORAGE_WRITE_FAILED";
  console.error(`[storage] falha ao gravar ${bucket}/${name}:`, error);
  return new RestError(
    507,
    "Não foi possível gravar o arquivo no armazenamento local.",
    `Verifique espaço e permissões de ${env.storage.root}. Erro: ${code}.`,
    code,
  );
}

/**
 * Impede path traversal. Um `../` aceito aqui daria leitura/escrita arbitrária
 * no servidor — é o ponto mais sensível de todo o storage.
 */
function safeJoin(bucket: string, objectPath: string): string {
  // Buckets do Supabase podem conter ponto (ex.: `user.avatars`). Recusamos
  // apenas o que permitiria traversal (`..`) ou separadores de caminho.
  if (!/^[a-zA-Z0-9._-]+$/.test(bucket) || bucket.includes("..")) {
    throw new RestError(400, `Nome de bucket inválido: ${bucket}`);
  }

  const normalized = path
    .normalize(objectPath)
    .replace(/^(\.\.(\/|\\|$))+/, "")
    .replace(/^[/\\]+/, "");

  const bucketRoot = path.join(env.storage.root, bucket);
  const absolute = path.join(bucketRoot, normalized);

  if (!absolute.startsWith(bucketRoot + path.sep) && absolute !== bucketRoot) {
    throw new RestError(400, "Caminho de objeto inválido.");
  }
  return absolute;
}

function objectPathFromRequest(req: Request): string {
  // Express coloca o wildcard em params[0] para rotas com `*`.
  const wildcard = (req.params as Record<string, string>)[0] ?? "";
  return decodeURIComponent(wildcard);
}

async function isPublicBucket(bucket: string): Promise<boolean> {
  const rows = await adminQuery<{ public: boolean }>(
    "SELECT public FROM storage_buckets WHERE id = $1",
    [bucket],
  );
  return rows[0]?.public === true;
}

/**
 * Leitura pelo caminho `/object/public/...`. Um bucket sem registro de
 * metadado (não migrado) não deve bloquear a leitura — só a escrita.
 */
async function isReadablePublicBucket(bucket: string): Promise<boolean> {
  const rows = await adminQuery<{ public: boolean }>(
    "SELECT public FROM storage_buckets WHERE id = $1",
    [bucket],
  );
  if (rows.length === 0) return true;
  return rows[0]?.public === true;
}

function canManageStorage(req: Request): boolean {
  return isServiceRole(resolveAuth(req)) || hasValidAdminSession(req);
}

/**
 * Arquivos de configuração publicados pelo painel (avisos, módulos, etc.).
 * No backend anterior eles eram lidos por qualquer visitante — o popup de
 * avisos roda antes de existir sessão. Liberamos SOMENTE leitura, e apenas
 * para os JSONs dentro de `admin/`.
 */
function isPublicConfigObject(bucket: string, name: string): boolean {
  return !isPrivateObject(bucket, name) && bucket === "user-data" && /^admin\/[^/]+\.json$/i.test(name);
}





async function recordObject(params: {
  bucket: string;
  name: string;
  size: number;
  contentType: string;
  owner: string | null;
}): Promise<void> {
  // Migrações antigas podem ter trazido os arquivos sem o registro do bucket.
  // Garante a FK antes de registrar o objeto, sem alterar buckets existentes.
  await adminQuery(
    `INSERT INTO storage_buckets (id, name, public)
     VALUES ($1, $1, $2)
     ON CONFLICT (id) DO NOTHING`,
    [params.bucket, params.bucket === "assets"],
  );
  await adminQuery(
    `INSERT INTO storage_objects (bucket_id, name, size, content_type, owner, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (bucket_id, name)
     DO UPDATE SET size = EXCLUDED.size,
                   content_type = EXCLUDED.content_type,
                   updated_at = now()`,
    [params.bucket, params.name, params.size, params.contentType, params.owner],
  );
}

/** Upload/atualização — `upsert: true` do SDK vira PUT ou o header `x-upsert`. */
const handleObjectUpload = async (req: Request, res: import("express").Response) => {
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);
  const auth = resolveAuth(req);

  const signedOk = (req as Request & { signedUploadOk?: boolean }).signedUploadOk === true;
  if (!signedOk && auth.role === "anon" && !canManageStorage(req) && !(await isPublicBucket(bucket))) {
    throw new RestError(403, "Upload exige uma sessão administrativa válida.");
  }

  const absolute = safeJoin(bucket, name);
  const upsert = (req.header("x-upsert") ?? "false").toLowerCase() === "true";

  const exists = await fs
    .access(absolute)
    .then(() => true)
    .catch(() => false);

  if (exists && !upsert) {
    res.status(409).json({
      statusCode: "409",
      error: "Duplicate",
      message: "The resource already exists",
    });
    return;
  }

  const multipartFiles = Array.isArray(req.files) ? req.files : [];
  const uploadedFile = req.file ?? multipartFiles[0];
  const body = uploadedFile?.buffer ?? (Buffer.isBuffer(req.body) ? req.body : null);
  if (!body) {
    throw new RestError(400, "Corpo do upload vazio.");
  }
  // Envio de visitante (bucket público ou link assinado): só mídia/documento
  // com conteúdo conferido. Servidor e administrador seguem sem essa restrição.
  if (!canManageStorage(req)) {
    const problem = visitorUploadProblem(name, body);
    if (problem) throw new RestError(415, problem);
  }

  try {
    await fs.mkdir(path.dirname(absolute), { recursive: true });
    // Grava primeiro em arquivo temporário e só então publica o objeto. Isso
    // evita imagens parciais se a conexão cair durante uma escrita futura.
    const temporary = `${absolute}.${process.pid}.${crypto.randomUUID()}.uploading`;
    try {
      await fs.writeFile(temporary, body);
      await fs.rename(temporary, absolute);
    } finally {
      await fs.rm(temporary, { force: true }).catch(() => undefined);
    }
  } catch (error) {
    throw storageWriteError(error, bucket, name);
  }

  const detectedMime = mime.lookup(name);
  const contentType =
    uploadedFile?.mimetype ??
    req.header("content-type") ??
    (typeof detectedMime === "string" ? detectedMime : undefined) ??
    "application/octet-stream";

  try {
    await recordObject({
      bucket,
      name,
      size: body.byteLength,
      contentType,
      owner: auth.userId,
    });
  } catch (error) {
    // O arquivo já foi gravado com sucesso. Metadados podem ser reconstruídos
    // pela listagem em disco; não transformamos um upload válido em HTTP 500.
    console.error(`[storage] arquivo salvo, mas metadado falhou (${bucket}/${name}):`, error);
  }

  res.status(200).json({ Key: `${bucket}/${name}`, Id: crypto.randomUUID() });
};

function denyPrivateObject(bucket: string, name: string, req: Request): void {
  if (isPrivateObject(bucket, name) && !canManageStorage(req)) throw new RestError(404, "Arquivo não encontrado.");
}

/** Download público — servido também pelo Nginx, esta rota é o fallback. */
storageRouter.get("/object/public/:bucket/*", async (req, res) => {
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);

  if (!(await isReadablePublicBucket(bucket))) {
    throw new RestError(400, "Bucket não é público.");
  }
  denyPrivateObject(bucket, name, req);
  await streamFile(bucket, name, req, res);
});

/** Download autenticado. */
storageRouter.get("/object/authenticated/:bucket/*", async (req, res) => {
  const auth = resolveAuth(req);
  if (auth.role === "anon") {
    throw new RestError(401, "Autenticação necessária.");
  }
  denyPrivateObject(req.params.bucket, objectPathFromRequest(req), req);
  await streamFile(req.params.bucket, objectPathFromRequest(req), req, res);
});

/**
 * Busca o objeto nas origens remotas configuradas quando ele não existe no
 * disco. Sem isso, qualquer mídia que não veio na migração fica quebrada.
 * O primeiro acesso grava o arquivo localmente (self-healing).
 */
/**
 * Cache negativo: sem isso cada leitura de um objeto inexistente pagava o
 * timeout das origens remotas — era o que deixava o painel "carregando".
 */
const missingCache = new Map<string, number>();
const MISSING_TTL_MS = 60_000;

async function fetchFromFallback(
  bucket: string,
  name: string,
  absolute: string,
): Promise<boolean> {
  const cacheKey = `${bucket}/${name}`;
  const cachedAt = missingCache.get(cacheKey);
  if (cachedAt && Date.now() - cachedAt < MISSING_TTL_MS) return false;

  for (const origin of env.storage.fallbackOrigins) {
    const remote = `${origin}/storage/v1/object/public/${bucket}/${name
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
    try {
      const response = await fetch(remote, { signal: AbortSignal.timeout(4000) });
      if (!response.ok || !response.body) continue;

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.byteLength === 0) continue;

      if (env.storage.cacheFallback) {
        await fs.mkdir(path.dirname(absolute), { recursive: true });
        await fs.writeFile(absolute, buffer);
        await recordObject({
          bucket,
          name,
          size: buffer.byteLength,
          contentType:
            response.headers.get("content-type") ??
            (mime.lookup(name) || "application/octet-stream"),
          owner: null,
        }).catch(() => undefined);
      }
      missingCache.delete(cacheKey);
      return true;
    } catch {
      // Origem indisponível: tenta a próxima.
    }
  }
  missingCache.set(cacheKey, Date.now());
  return false;
}

async function streamFile(
  bucket: string,
  name: string,
  req: Request,
  res: import("express").Response,
) {
  const absolute = safeJoin(bucket, name);
  let stat = await fs.stat(absolute).catch(() => null);

  if (!stat || !stat.isFile()) {
    const recovered = await fetchFromFallback(bucket, name, absolute);
    stat = recovered ? await fs.stat(absolute).catch(() => null) : null;
  }

  if (!stat || !stat.isFile()) {
    res.status(404).json({
      statusCode: "404",
      error: "not_found",
      message: "Object not found",
    });
    return;
  }

  const contentType = mime.lookup(absolute) || "application/octet-stream";
  res.setHeader("Content-Type", contentType);
  // O navegador usa o tipo acima e não tenta adivinhar outro pelo conteúdo.
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=3600");
  // Obrigatório para <video>/<audio>: sem Range o player não busca nem
  // carrega em vários navegadores (Safari/iOS exige 206).
  res.setHeader("Accept-Ranges", "bytes");

  const range = req.header("range");
  const match = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;

  if (match) {
    const size = stat.size;
    const startRaw = match[1];
    const endRaw = match[2];

    let start = startRaw === "" ? NaN : Number(startRaw);
    let end = endRaw === "" ? NaN : Number(endRaw);

    if (Number.isNaN(start) && !Number.isNaN(end)) {
      // Sufixo: bytes=-500 (últimos 500 bytes).
      start = Math.max(size - end, 0);
      end = size - 1;
    } else if (!Number.isNaN(start) && Number.isNaN(end)) {
      end = size - 1;
    }

    if (Number.isNaN(start) || start >= size || start > end) {
      res.status(416).setHeader("Content-Range", `bytes */${size}`);
      res.end();
      return;
    }
    end = Math.min(end, size - 1);

    res.status(206);
    res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    res.setHeader("Content-Length", String(end - start + 1));
    createReadStream(absolute, { start, end }).pipe(res);
    return;
  }

  res.setHeader("Content-Length", String(stat.size));
  createReadStream(absolute).pipe(res);
}


/** URL assinada com HMAC e expiração — equivalente ao createSignedUrl. */
storageRouter.post("/object/sign/:bucket/*", jsonBody, async (req, res) => {
  const auth = resolveAuth(req);
  if (auth.role === "anon" && !canManageStorage(req)) {
    throw new RestError(401, "Autenticação necessária.");
  }
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);
  const expiresIn = Number(req.body?.expiresIn ?? 3600);
  const expiresAt = Math.floor(Date.now() / 1000) + (Number.isFinite(expiresIn) ? expiresIn : 3600);

  const signature = crypto
    .createHmac("sha256", env.auth.jwtSecret)
    .update(`${bucket}/${name}:${expiresAt}`)
    .digest("hex");

  res.json({
    signedURL: `/object/signed/${bucket}/${name}?token=${signature}&exp=${expiresAt}`,
  });
});

storageRouter.get(["/object/signed/:bucket/*", "/storage/v1/object/signed/:bucket/*"], async (req, res) => {
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);
  const token = String(req.query.token ?? "");
  const exp = Number(req.query.exp ?? 0);

  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    throw new RestError(400, "URL assinada expirada.");
  }

  const expected = crypto
    .createHmac("sha256", env.auth.jwtSecret)
    .update(`${bucket}/${name}:${exp}`)
    .digest("hex");

  const provided = Buffer.from(token);
  const valid =
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, Buffer.from(expected));

  if (!valid) {
    throw new RestError(403, "Assinatura inválida.");
  }
  await streamFile(bucket, name, req, res);
});

/**
 * Upload assinado — equivalente a createSignedUploadUrl/uploadToSignedUrl.
 * Somente service_role/admin gera o token; quem tem o token envia apenas
 * aquele caminho exato até expirar (2h).
 */
function uploadSignature(bucket: string, name: string, exp: number): string {
  return crypto.createHmac("sha256", env.auth.jwtSecret).update(`upload:${bucket}/${name}:${exp}`).digest("hex");
}

storageRouter.post("/object/upload/sign/:bucket/*", jsonBody, async (req, res) => {
  if (!canManageStorage(req)) throw new RestError(403, "Apenas o servidor pode gerar upload assinado.");
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);
  safeJoin(bucket, name);
  const exp = Math.floor(Date.now() / 1000) + 7200;
  const token = `${exp}.${uploadSignature(bucket, name, exp)}`;
  console.log(`[storage] upload assinado gerado ${bucket}/${name}`);
  res.json({ url: `/object/upload/sign/${bucket}/${name}?token=${encodeURIComponent(token)}`, token });
});

storageRouter.put("/object/upload/sign/:bucket/*", parseObjectUpload, async (req, res) => {
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);
  const [expRaw, sig = ""] = String(req.query.token ?? "").split(".");
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) throw new RestError(400, "Upload assinado expirado.");
  const expected = uploadSignature(bucket, name, exp);
  const ok = sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  if (!ok) throw new RestError(403, "Assinatura de upload inválida.");
  (req as Request & { signedUploadOk?: boolean }).signedUploadOk = true;
  req.headers["x-upsert"] = "true";
  await handleObjectUpload(req, res);
});

// Precisa vir depois de `/public`, `/authenticated` e `/signed`, pois é
// deliberadamente a rota de leitura mais abrangente.
storageRouter.get("/object/:bucket/*", async (req, res) => {
  const bucket = req.params.bucket;
  const name = objectPathFromRequest(req);
  const auth = resolveAuth(req);

  if (
    auth.role === "anon" &&
    !canManageStorage(req) &&
    !isPublicConfigObject(bucket, name) &&
    !(await isPublicBucket(bucket))
  ) {
    throw new RestError(401, "Autenticação necessária.");
  }
  denyPrivateObject(bucket, name, req);
  await streamFile(bucket, name, req, res);
});

/** Listagem de objetos (usada pelo painel admin e pelo dump). */
storageRouter.post("/object/list/:bucket", jsonBody, async (req, res) => {
  const bucket = req.params.bucket;
  const auth = resolveAuth(req);
  if (auth.role === "anon" && !canManageStorage(req) && !(await isPublicBucket(bucket))) {
    throw new RestError(403, "Listagem não autorizada neste bucket.");
  }
  const rawPrefix = String(req.body?.prefix ?? "").replace(/^\/+|\/+$/g, "");
  const prefix = rawPrefix ? `${rawPrefix}/` : "";
  const limit = Math.min(Number(req.body?.limit ?? 100), 10_000);
  const offset = Number(req.body?.offset ?? 0);

  const databaseRows = await adminQuery<{
    name: string;
    size: number;
    content_type: string | null;
    created_at: string;
    updated_at: string;
  }>(
    `SELECT substring(name FROM char_length($2) + 1) AS name,
            size, content_type, created_at, updated_at
       FROM storage_objects
      WHERE bucket_id = $1 AND name LIKE ($2 || '%')
        AND position('/' IN substring(name FROM char_length($2) + 1)) = 0
      ORDER BY name`,
    [bucket, prefix],
  );

  // Inclui arquivos presentes em disco mesmo se uma migração/upload antigo não
  // conseguiu registrar metadados. Retorna basename, como a API Storage espera.
  const directory = safeJoin(bucket, rawPrefix);
  const diskEntries = await fs.readdir(directory, { withFileTypes: true }).catch(() => []);
  const byName = new Map(databaseRows.map((row) => [row.name, row]));
  for (const entry of diskEntries) {
    if (!entry.isFile() || byName.has(entry.name)) continue;
    const stat = await fs.stat(path.join(directory, entry.name)).catch(() => null);
    if (!stat) continue;
    byName.set(entry.name, {
      name: entry.name,
      size: stat.size,
      content_type: (mime.lookup(entry.name) || null) as string | null,
      created_at: stat.birthtime.toISOString(),
      updated_at: stat.mtime.toISOString(),
    });
  }

  res.json([...byName.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(offset, offset + limit));
});

// As rotas específicas acima precisam ser registradas antes deste wildcard.
storageRouter.post("/object/:bucket/*", parseObjectUpload, handleObjectUpload);

// O SDK usa PUT quando `upsert: true`.
storageRouter.put("/object/:bucket/*", parseObjectUpload, async (req, res) => {
  req.headers["x-upsert"] = "true";
  await handleObjectUpload(req, res);
});

storageRouter.delete("/object/:bucket/*", jsonBody, async (req, res) => {
  const auth = resolveAuth(req);
  if (auth.role === "anon" && !canManageStorage(req)) {
    throw new RestError(401, "Autenticação necessária.");
  }

  const bucket = req.params.bucket;
  const names: string[] = Array.isArray(req.body?.prefixes)
    ? req.body.prefixes
    : [objectPathFromRequest(req)];

  for (const name of names) {
    if (!name) continue;
    await fs.rm(safeJoin(bucket, name), { force: true });
    await adminQuery("DELETE FROM storage_objects WHERE bucket_id = $1 AND name = $2", [
      bucket,
      name,
    ]);
  }

  res.json({ message: "Successfully deleted" });
});

/** Gestão de buckets — restrita a service_role, como no comportamento atual. */
storageRouter.post("/bucket", jsonBody, async (req, res) => {
  const auth = resolveAuth(req);
  if (!isServiceRole(auth)) {
    throw new RestError(403, "Apenas service_role pode criar buckets.");
  }

  const id = String(req.body?.id ?? req.body?.name ?? "");
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new RestError(400, "Nome de bucket inválido.");
  }

  await adminQuery(
    `INSERT INTO storage_buckets (id, name, public)
     VALUES ($1, $1, $2)
     ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public`,
    [id, req.body?.public === true],
  );
  await fs.mkdir(path.join(env.storage.root, id), { recursive: true });

  res.json({ name: id });
});

storageRouter.get("/bucket", async (_req, res) => {
  res.json(await adminQuery("SELECT id, name, public, created_at FROM storage_buckets ORDER BY id"));
});
