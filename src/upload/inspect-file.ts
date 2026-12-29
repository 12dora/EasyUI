/**
 * 上传前的本地预检与文件名 / MIME 推断(纯函数, 无 React, 服务端可用)。
 *
 * 钉钉内置浏览器的两个坑都在这里兜底:
 * - 安卓相册给出的文件名常常没有扩展名, 后端按扩展名校验 → 按 MIME 推断并补上;
 * - 部分安卓选择器的 `<input accept>` 只认 MIME → `acceptAttr` 同时输出扩展名与 MIME。
 */

import { DEFAULT_ATTACHMENT_MAX_BYTES, matchesAccept } from "../primitives/attachment-field-utils";

export type UploadRejection = "tooLarge" | "typeNotAllowed" | "empty";

export interface InspectFileOptions {
  /** 单文件上限(字节), 默认 20 MiB, 与 AttachmentField 一致。 */
  maxBytes?: number;
  /** 与 `<input accept>` 同语法; 空 / 未传不限制类型。 */
  accept?: string;
}

interface FileLike {
  name: string;
  type?: string;
  size: number;
}

/** [扩展名, MIME]; 同一 MIME 取最先出现的扩展名为规范扩展名, 同一扩展名取最先出现的 MIME。 */
const EXTENSION_MIME_TABLE: ReadonlyArray<readonly [string, string]> = [
  ["pdf", "application/pdf"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["png", "image/png"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],
  ["svg", "image/svg+xml"],
  ["bmp", "image/bmp"],
  ["heic", "image/heic"],
  ["doc", "application/msword"],
  ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ["xls", "application/vnd.ms-excel"],
  ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ["ppt", "application/vnd.ms-powerpoint"],
  ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ["zip", "application/zip"],
  ["zip", "application/x-zip-compressed"],
  ["txt", "text/plain"],
  ["csv", "text/csv"],
  ["mp4", "video/mp4"],
  ["mov", "video/quicktime"],
  ["mp3", "audio/mpeg"],
];

function buildIndex(pick: (entry: readonly [string, string]) => readonly [string, string]): Map<string, string> {
  const index = new Map<string, string>();
  for (const entry of EXTENSION_MIME_TABLE) {
    const [key, value] = pick(entry);
    if (!index.has(key)) index.set(key, value);
  }
  return index;
}

/** 非标准写法 → 规范 MIME(旧安卓会给 `image/jpg`)。 */
const MIME_ALIASES: ReadonlyMap<string, string> = new Map([["image/jpg", "image/jpeg"]]);
/** 浏览器 / 文件管理器不认识类型时的兜底值, 等同于「没给」。 */
const GENERIC_MIME = "application/octet-stream";

const MIME_BY_EXTENSION = buildIndex(([ext, mime]) => [ext, mime]);
const EXTENSION_BY_MIME = buildIndex(([ext, mime]) => [mime, ext]);
const IMAGE_EXTENSIONS: ReadonlySet<string> = new Set(
  EXTENSION_MIME_TABLE.filter(([, mime]) => mime.startsWith("image/")).map(([ext]) => ext),
);

/** 去掉参数(`text/plain;charset=utf-8`)、小写、别名归一。 */
function normalizeMime(type: string | undefined): string {
  const bare = (type ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
  return MIME_ALIASES.get(bare) ?? bare;
}

/** 扩展名(小写、不带点); 没有时为空串。 `.bashrc` 这类以点开头的名字视为无扩展名。 */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : "";
}

/**
 * 浏览器给了具体 MIME 就用它(去参数、小写、`image/jpg` 归一为 `image/jpeg`);
 * 没给或只给了 `application/octet-stream`(安卓相册 / 部分文件管理器常见)按扩展名推断; 都认不出时返回空串。
 */
export function inferMimeType(name: string, type?: string): string {
  const given = normalizeMime(type);
  if (given && given !== GENERIC_MIME) return given;
  return MIME_BY_EXTENSION.get(extensionOf(name)) ?? "";
}

/** 上传用的文件名: 名字没有扩展名而 MIME 可推断时补上(后端按扩展名校验类型)。 */
export function uploadFileName(file: { name: string; type?: string }): string {
  if (extensionOf(file.name)) return file.name;
  const ext = EXTENSION_BY_MIME.get(normalizeMime(file.type));
  return ext ? `${file.name || "file"}.${ext}` : file.name;
}

/** 图片下载文件名: 仅当后缀是已知图片扩展名时才算已有扩展名(避免 `alt="Invoice v1.2"` 的 `.2` 被当成扩展名)。 */
export function imageFileName(file: { name: string; type?: string }): string {
  const base = file.name || "image";
  if (IMAGE_EXTENSIONS.has(extensionOf(base))) return base;
  const ext = EXTENSION_BY_MIME.get(normalizeMime(file.type));
  return ext ? `${base}.${ext}` : base;
}

/** 扩展名(带不带点均可)对应的 MIME 列表, 去重, 保持表内顺序。 */
export function mimeTypesOf(extensions: readonly string[]): string[] {
  const wanted = new Set(extensions.map((ext) => ext.trim().replace(/^\./, "").toLowerCase()));
  const out: string[] = [];
  for (const [ext, mime] of EXTENSION_MIME_TABLE) {
    if (wanted.has(ext) && !out.includes(mime)) out.push(mime);
  }
  return out;
}

function normalizeExtension(ext: string): string {
  const bare = ext.trim().replace(/^\./, "").toLowerCase();
  return bare ? `.${bare}` : "";
}

/** `<input accept>` 取值: 扩展名与 MIME 并列(部分安卓选择器只认 MIME), 去重、去空。 */
export function acceptAttr(extensions: readonly string[], mimes: readonly string[]): string {
  const tokens = [...extensions.map(normalizeExtension), ...mimes.map((mime) => mime.trim().toLowerCase())];
  return [...new Set(tokens.filter(Boolean))].join(",");
}

/** 无扩展名的文件(安卓相册): MIME 对应的任一扩展名命中 accept 即可(accept 只写 `.jpeg` 时, 规范扩展名 `.jpg` 不会误拒)。 */
function matchesByMimeExtension(file: FileLike, mime: string, accept: string | undefined): boolean {
  if (!mime || extensionOf(file.name)) return false;
  const base = file.name || "file";
  return EXTENSION_MIME_TABLE.some(
    ([ext, known]) => known === mime && matchesAccept({ name: `${base}.${ext}`, type: mime }, accept),
  );
}

/**
 * 预检一个文件; 通过时返回 null。顺序: 空文件 → 类型 → 大小(与 AttachmentField 一致, 类型优先于大小)。
 * 类型按「补全后的文件名 + 推断后的 MIME」判断, 所以无扩展名的安卓相册文件不会被误拒。
 */
export function inspectFile(file: FileLike, options: InspectFileOptions = {}): UploadRejection | null {
  const maxBytes = options.maxBytes ?? DEFAULT_ATTACHMENT_MAX_BYTES;
  if (file.size <= 0) return "empty";
  const mime = inferMimeType(file.name, file.type);
  const probe = { name: uploadFileName({ name: file.name, type: mime }), type: mime };
  const typeOk = matchesAccept(probe, options.accept) || matchesByMimeExtension(file, mime, options.accept);
  if (!typeOk) return "typeNotAllowed";
  if (file.size > maxBytes) return "tooLarge";
  return null;
}
