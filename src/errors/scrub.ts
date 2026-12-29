/**
 * 上报前清洗 URL 里的敏感参数(纯逻辑,无 React;服务端也可直接 import)。
 *
 * `ErrorReporterProvider` 在宿主的 `beforeSend` 之前恒先调用它:报告里任何字符串字段(`page`、`message`、`stack`、
 * `componentStack`、`tags`、宿主扩展的 `url` / `referrer` / `breadcrumbs` …)中出现的
 * `?query` / `#hash` 敏感参数值会被替换成 `[redacted]`,`https://user:pass@host` 里的口令同理;
 * 非敏感参数的值若是百分号编码的嵌套 URL(`?redirect=%2Fcb%3Fcode%3Dx`),解码后同样清洗再编码回去。
 * 追加参数名走 `ErrorReporterProvider` 的 `scrub={{ extraParams }}`,或直接 `scrubErrorReport(report, { extraParams })`。
 * 非敏感参数(如 `?phone=…`)不会被删除:需要整段去掉查询串的宿主在自己的 `beforeSend` 里继续做。
 */
import type { ErrorReport } from "./report";

/**
 * 形状上就不能放进链接或 `src` 的地址:含控制字符或反斜杠(浏览器解析时会吞掉制表 / 换行、把反斜杠当 `/`),
 * 或是协议相对 `//`(指向别的站点)。页脚外链与头像地址共用。
 */
export function hasUnsafeUrlShape(value: string): boolean {
  return /[\u0000-\u001f\u007f\\]/.test(value) || value.startsWith("//");
}

export const SCRUB_REPLACEMENT = "[redacted]";

/** 精确命中的参数名(忽略大小写,并忽略 `_` `-`,所以 `auth_code` / `authCode` / `Auth-Code` 是同一个)。 */
export const SENSITIVE_PARAM_NAMES: readonly string[] = [
  "token",
  "code",
  "state",
  "key",
  "apikey",
  "accesskey",
  "secretkey",
  "privatekey",
  "authcode",
  "auth",
  "authorization",
  "bearer",
  "jwt",
  "ticket",
  "otp",
  "sig",
  "sign",
  "pwd",
  "nonce",
];

/** 名字里含这些片段即视为敏感:`access_token`、`id_token`、`password`、`client_secret`、`signature`、`sessionId` …… */
const SENSITIVE_FRAGMENT = /token|secret|passw|signature|session|credential/;

export interface ScrubOptions {
  /** 追加的参数名(忽略大小写与 `_` `-`),与内置名单取并集。 */
  extraParams?: readonly string[];
  /** 替换文本,默认 `[redacted]`。 */
  replacement?: string;
}

/** 顶层这些字段是固定枚举 / 版本号,不含 URL,跳过以免误伤。 */
const SKIPPED_FIELDS: ReadonlySet<string> = new Set(["name", "source", "appVersion", "webView", "occurredAt", "userAgent"]);

const MAX_DEPTH = 6;
const MAX_DECODE_LEVELS = 3;

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[-_]/g, "");
}

function decodeName(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function createMatcher(extraParams: readonly string[] | undefined): (rawName: string) => boolean {
  const exact = new Set([...SENSITIVE_PARAM_NAMES, ...(extraParams ?? []).map(normalizeName)]);
  return (rawName) => {
    const name = normalizeName(decodeName(rawName));
    return exact.has(name) || SENSITIVE_FRAGMENT.test(name);
  };
}

/**
 * `?name=value` / `&name=value` / `#name=value` / `;name=value`;值到 `& # 空白 引号 尖括号 )` 为止,
 * 并在堆栈帧的 `:行:列` 后缀(`token=abc:12:34`)之前停下,保留定位信息。
 */
const PARAM_PATTERN = /([?&#;])([^=&?#;\s"'<>]+)=((?:(?!:\d+(?::\d+)?(?:[)\s]|$))[^&#\s"'<>)])*)/g;
/** `scheme://user:password@host` 里的口令段。 */
const USERINFO_PATTERN = /(\b[a-z][a-z0-9+.-]*:\/\/)([^\s/@:?#]*):([^\s/@?#]+)@/gi;

function tryDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** 参数值是百分号编码的嵌套 URL 时:解码 → 清洗 → 编码回去(最多 3 层);无变化原样返回。 */
function scrubEncoded(value: string, options: ScrubOptions, level: number): string {
  if (level >= MAX_DECODE_LEVELS || !value.includes("%")) return value;
  const decoded = tryDecode(value);
  if (decoded === null || decoded === value) return value;
  const clean = scrubEncoded(scrubUrlText(decoded, options), options, level + 1);
  return clean === decoded ? value : encodeURIComponent(clean);
}

function scrubParam(all: string, parts: [string, string, string], options: ScrubOptions, isSensitive: (name: string) => boolean): string {
  const [delimiter, name, value] = parts;
  if (isSensitive(name)) return `${delimiter}${name}=${options.replacement ?? SCRUB_REPLACEMENT}`;
  const nested = scrubEncoded(value, options, 0);
  return nested === value ? all : `${delimiter}${name}=${nested}`;
}

/** 清洗一段文本(URL、相对路径、带 URL 的报错信息或堆栈);不含敏感参数的文本原样返回。 */
export function scrubUrlText(text: string, options: ScrubOptions = {}): string {
  if (!text.includes("=") && !text.includes("@")) return text;
  const { replacement = SCRUB_REPLACEMENT } = options;
  const isSensitive = createMatcher(options.extraParams);
  return text
    .replace(USERINFO_PATTERN, (_all, scheme: string, user: string) => `${scheme}${user}:${replacement}@`)
    .replace(PARAM_PATTERN, (all, delimiter: string, name: string, value: string) =>
      scrubParam(all, [delimiter, name, value], options, isSensitive),
    );
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** 非普通对象(URL / Error / 类实例 / Map …)不能原样放行:能还原成 URL 文本的清洗后保留,其余整体替换。 */
function scrubOpaque(value: object, options: ScrubOptions): unknown {
  if (value instanceof Date) return value;
  if (typeof URL !== "undefined" && value instanceof URL) return scrubUrlText(value.href, options);
  if (value instanceof Error) return scrubUrlText(`${value.name}: ${value.message}`, options);
  return options.replacement ?? SCRUB_REPLACEMENT;
}

function scrubValue(value: unknown, options: ScrubOptions, depth: number): unknown {
  if (typeof value === "string") return scrubUrlText(value, options);
  if (typeof value !== "object" || value === null) return value;
  // 超过深度上限的整棵子树替换掉,而不是不加检查地带出去
  if (depth >= MAX_DEPTH) return options.replacement ?? SCRUB_REPLACEMENT;
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, options, depth + 1));
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrubValue(item, options, depth + 1)]));
  }
  return scrubOpaque(value, options);
}

/**
 * 返回清洗后的新报告(不改入参):除 `name` / `source` / `appVersion` / `webView` / `occurredAt` / `userAgent`
 * 外的所有字符串字段,以及嵌套在 `tags`、`user`、宿主扩展的数组 / 对象里的字符串,都按 `scrubUrlText` 处理。
 * 深度超过上限的子树与不透明对象(`Map`、类实例等)整体替换为 `[redacted]`;`URL` / `Error` 转成清洗后的文本;`Date` 原样保留。
 */
export function scrubErrorReport<T extends ErrorReport>(report: T, options: ScrubOptions = {}): T {
  const entries = Object.entries(report).map(([key, value]) => [key, SKIPPED_FIELDS.has(key) ? value : scrubValue(value, options, 0)]);
  return Object.fromEntries(entries) as T;
}
