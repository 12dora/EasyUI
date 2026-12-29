/**
 * `Content-Disposition` 响应头 → 下载文件名(纯函数,无 React / DOM,服务端也可用)。
 *
 * RFC 6266 + RFC 8187(原 RFC 5987):
 * - `filename*=UTF-8''%E6%8A%A5%E8%A1%A8.csv`(扩展参数,百分号编码,字符集 UTF-8 / ISO-8859-1)优先;
 * - 解不出时退回 `filename="..."`(带引号,`\"` `\\` 转义)或不带引号的 `filename=...`;
 * - 服务端把 UTF-8 原字节直接写进 `filename="中文.csv"` 时,浏览器 `Headers.get` 按 Latin-1 读成乱码,这里按 UTF-8 还原。
 * 文件名只取最后一段(去掉 `/` `\` 之前的路径),防止目录穿越;其余不安全字符由 `triggerBrowserDownload` 替换。
 */

export interface ContentDisposition {
  /** 处置类型,小写:`attachment` / `inline` / 其它扩展值。 */
  type: string;
  /** 文件名;响应头里没有可用的文件名时为 null。 */
  filename: string | null;
}

/** `; name = value`:value 为带引号字符串(可含 `;`)或到下一个 `;` 为止的记号。 */
const PARAM = /;\s*([^\s=;]+)\s*=\s*("(?:[^"\\]|\\.)*"|[^;]*)/gy;
const EXT_VALUE = /^([\w!#$%&+^`{}~-]+)'[^']*'(.*)$/;

function unquote(raw: string): string {
  const value = raw.trim();
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1).replace(/\\(.)/g, "$1");
  return value;
}

function parseParams(rest: string): Map<string, string> {
  const params = new Map<string, string>();
  PARAM.lastIndex = 0;
  for (let match = PARAM.exec(rest); match; match = PARAM.exec(rest)) {
    const name = (match[1] ?? "").toLowerCase();
    if (!params.has(name)) params.set(name, match[2] ?? "");
    PARAM.lastIndex = skipSpaces(rest, PARAM.lastIndex);
  }
  return params;
}

function skipSpaces(text: string, index: number): number {
  let next = index;
  while (text[next] === " " || text[next] === "\t") next += 1;
  return next;
}

function decodeLatin1Percent(encoded: string): string {
  return encoded.replace(/%([0-9a-f]{2})/gi, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

/** `UTF-8''%E2%82%AC.csv` → `€.csv`;字符集不认识或编码坏了返回 null。 */
export function decodeExtValue(raw: string): string | null {
  const match = EXT_VALUE.exec(unquote(raw));
  if (!match) return null;
  const charset = (match[1] ?? "").toLowerCase();
  const encoded = match[2] ?? "";
  try {
    if (charset === "utf-8") return decodeURIComponent(encoded);
    if (charset === "iso-8859-1") return decodeLatin1Percent(encoded);
  } catch {
    return null;
  }
  return null;
}

/** Latin-1 读出来的 UTF-8 字节(如 `æ\u008a¥è¡¨`)还原成文字;不是合法 UTF-8 时原样返回。 */
function repairLatin1(text: string): string {
  if (!/[\u0080-ÿ]/.test(text) || /[^\u0000-ÿ]/.test(text) || typeof TextDecoder === "undefined") return text;
  try {
    const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return text;
  }
}

function baseName(name: string): string {
  const parts = name.split(/[\\/]/);
  return (parts[parts.length - 1] ?? "").trim();
}

function filenameOf(params: Map<string, string>): string | null {
  const extended = params.get("filename*");
  const decoded = extended === undefined ? null : decodeExtValue(extended);
  const plain = params.get("filename");
  const name = decoded ?? (plain === undefined ? null : repairLatin1(unquote(plain)));
  const base = name === null ? "" : baseName(name);
  return base === "" ? null : base;
}

/**
 * 解析 `Content-Disposition`;头为空或没有处置类型时返回 null。
 *
 *   const disposition = parseContentDisposition(response.headers.get("content-disposition"));
 *   triggerBrowserDownload(await response.blob(), disposition?.filename ?? "export.csv");
 */
export function parseContentDisposition(header: string | null | undefined): ContentDisposition | null {
  if (!header) return null;
  const separator = header.indexOf(";");
  const type = (separator === -1 ? header : header.slice(0, separator)).trim().toLowerCase();
  if (type === "" || type.includes("=")) return null;
  const params = separator === -1 ? new Map<string, string>() : parseParams(header.slice(separator));
  return { type, filename: filenameOf(params) };
}
