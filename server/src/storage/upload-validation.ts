import path from "node:path";

/**
 * Regras para arquivos enviados por visitantes (sem sessão de administrador
 * nem chave do servidor): só mídia e documentos, e o conteúdo de imagem, vídeo,
 * áudio e PDF precisa bater com a extensão. Texto e dados são servidos como
 * texto (tipo pela extensão, sem adivinhação do navegador), então não executam. Páginas e scripts nunca entram no armazenamento público.
 */
const IMAGE = ["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp", "ico", "heic", "heif", "tiff"];
const VIDEO = ["mp4", "m4v", "mov", "webm", "mkv", "avi"];
const AUDIO = ["mp3", "m4a", "aac", "ogg", "opus", "wav", "weba", "flac"];
const DOCS = ["pdf", "txt", "csv", "json", "zip", "rar", "7z", "epub", "mobi", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "srt", "vtt"];

export const VISITOR_UPLOAD_EXTENSIONS: ReadonlySet<string> = new Set([...IMAGE, ...VIDEO, ...AUDIO, ...DOCS]);

const startsWith = (body: Buffer, bytes: number[], offset = 0) =>
  body.length >= offset + bytes.length && bytes.every((byte, index) => body[offset + index] === byte);

const ascii = (body: Buffer, start: number, end: number) => body.subarray(start, end).toString("latin1");

/** Assinaturas dos formatos em que um conteúdo trocado seria perigoso ou enganoso. */
const SIGNATURES: Record<string, (body: Buffer) => boolean> = {
  jpg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  jpeg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  png: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47]),
  gif: (b) => ascii(b, 0, 4) === "GIF8",
  webp: (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP",
  bmp: (b) => ascii(b, 0, 2) === "BM",
  pdf: (b) => ascii(b, 0, 5) === "%PDF-",
  zip: (b) => startsWith(b, [0x50, 0x4b]),
  docx: (b) => startsWith(b, [0x50, 0x4b]),
  xlsx: (b) => startsWith(b, [0x50, 0x4b]),
  pptx: (b) => startsWith(b, [0x50, 0x4b]),
  mp4: (b) => ascii(b, 4, 8) === "ftyp",
  m4v: (b) => ascii(b, 4, 8) === "ftyp",
  mov: (b) => ["ftyp", "moov", "mdat", "free", "wide"].includes(ascii(b, 4, 8)),
  m4a: (b) => ascii(b, 4, 8) === "ftyp",
  avif: (b) => ascii(b, 4, 8) === "ftyp",
  heic: (b) => ascii(b, 4, 8) === "ftyp",
  heif: (b) => ascii(b, 4, 8) === "ftyp",
  webm: (b) => startsWith(b, [0x1a, 0x45, 0xdf, 0xa3]),
  ogg: (b) => ascii(b, 0, 4) === "OggS",
  opus: (b) => ascii(b, 0, 4) === "OggS",
  wav: (b) => ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WAVE",
};

/** Devolve o motivo da recusa, ou null quando o arquivo pode ser gravado. */
export function visitorUploadProblem(name: string, body: Buffer): string | null {
  const extension = path.extname(name).slice(1).toLowerCase();
  if (!extension || !VISITOR_UPLOAD_EXTENSIONS.has(extension)) return "Tipo de arquivo não permitido.";
  const matches = SIGNATURES[extension];
  if (matches && !matches(body)) return "O conteúdo do arquivo não corresponde ao tipo informado.";
  return null;
}
