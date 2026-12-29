/**
 * 地址拆分(`UrlText` / `UrlField` 的显示模型):只按原始字符切段,不做 `URL` 规范化(大小写、百分号编码、punycode 原样),
 * 各段拼回去就是原值(`scheme="auto"` 隐去的 `https://` 除外)。
 */

/** `auto`:隐去 `https://`(`http://` 照显,提示不安全);`always`:总显示协议。 */
export type UrlTextScheme = "auto" | "always";

export interface UrlParts {
  /** `absolute` 带协议与主机;`relative` 以 `/` 开头的路径;`plain` 认不出的串(整串单行末尾省略)。 */
  kind: "absolute" | "relative" | "plain";
  /** 显示的来源(协议按 `scheme` 取舍 + 主机[:端口]);与 `base` 同源或非绝对地址时为空串。 */
  origin: string;
  /** 路径里最后一段之前的部分(空间不够时先从这里省略)。 */
  head: string;
  /** 最后一段(含前导 `/`),尽量保持可见。 */
  tail: string;
  /** `?` / `#` 起的查询与锚点。 */
  query: string;
  /** `plain` 时的整串。 */
  text: string;
}

const ABSOLUTE = /^(https?:\/\/)([^/?#\s]+)([^\s]*)$/i;

function originKey(value: string): string | null {
  const match = ABSOLUTE.exec(value.trim());
  return match ? `${match[1]}${match[2]}`.toLowerCase() : null;
}

/** 路径 + 查询切成 head / tail / query;末尾的 `/` 算最后一段的一部分。 */
function splitPath(rest: string): Pick<UrlParts, "head" | "tail" | "query"> {
  const cut = rest.search(/[?#]/);
  const path = cut < 0 ? rest : rest.slice(0, cut);
  const query = cut < 0 ? "" : rest.slice(cut);
  const last = path.length > 1 ? path.lastIndexOf("/", path.length - 2) : -1;
  if (last <= 0) return { head: "", tail: path, query };
  return { head: path.slice(0, last), tail: path.slice(last), query };
}

export interface SplitUrlOptions {
  base?: string;
  scheme?: UrlTextScheme;
}

/** 显示用:把 `user:password@host` 的口令遮成 `***`(只改显示,不改值)。 */
export function maskUserinfo(value: string): string {
  return value.replace(/^(\s*https?:\/\/[^/?#\s:@]*):[^/?#\s@]*@/i, "$1:***@");
}

function splitAbsolute(match: RegExpExecArray, options: SplitUrlOptions): Omit<UrlParts, "text"> {
  const [, scheme, rawHost, rest] = match as unknown as [string, string, string, string];
  const host = maskUserinfo(`${scheme}${rawHost}`).slice(scheme.length);
  const sameBase = options.base !== undefined && originKey(options.base) === `${scheme}${rawHost}`.toLowerCase();
  const hideScheme = (options.scheme ?? "auto") === "auto" && scheme.toLowerCase() === "https://";
  const origin = sameBase ? "" : `${hideScheme ? "" : scheme}${host}`;
  // 同源只显示路径:根路径(空)显示成 `/`,不至于一片空白。
  const path = sameBase && rest === "" ? "/" : rest;
  return { kind: "absolute", origin, ...splitPath(path) };
}

/** 拆分一个地址;`base` 同源时只留路径,`scheme="auto"` 隐去 `https://`。 */
export function splitUrl(value: string, options: SplitUrlOptions = {}): UrlParts {
  // 与 `isHttpUrl` 同一口径:首尾空白不算地址的一部分(拆分用去空白后的串,`text` 保留原值)。
  const trimmed = value.trim();
  const empty = { origin: "", head: "", tail: "", query: "", text: value };
  const absolute = ABSOLUTE.exec(trimmed);
  if (absolute) return { ...empty, ...splitAbsolute(absolute, options) };
  if (/^\/(?!\/)\S*$/.test(trimmed)) return { ...empty, kind: "relative", ...splitPath(trimmed) };
  return { ...empty, kind: "plain" };
}

/** 看起来是不是 http(s) 绝对地址(巡检与宿主判断用同一口径)。 */
export function isHttpUrl(value: string): boolean {
  return ABSOLUTE.test(value.trim());
}
