/**
 * 任意抛出 / reject 值 → 结构化错误信息(纯函数, 不依赖 React, 服务端可用).
 *
 * 宿主的请求层五花八门: `PlatformRequestError(message, status, detail)`、axios 的
 * `{ response: { status, data } }`、RFC 9457 problem+json、FastAPI `detail`、`{ error: { code, message } }`、
 * 原生 `Response`。这里统一成 {@link ErrorInfo}, 让 `errorMessageOf` / `toastError` 只面对一种形状。
 *
 * 做法: 先把错误按「层」展开(自身 → response → data/body/detail/error/cause…, 广度优先、带深度与环保护),
 * 再用一组小提取器逐层取值, 先到先得 —— 离抛出点越近优先级越高。读取全程 try/catch, 绝不抛错。
 */

import { CANCEL_CODES, CANCEL_NAMES } from "../enterprise/user-cancel";

export type ErrorKind = "http" | "network" | "timeout" | "aborted" | "unknown";

export interface ErrorInfo {
  kind: ErrorKind;
  status: number | null;
  /** 业务错误码, 原样保留大小写(`LINE_CONFLICT` / `binding_missing`); 数字码转字符串. */
  code: string | null;
  /** 服务端给出的人话文案(detail / message / title); 通用 JS 错误(如 "Failed to fetch")为 null. */
  message: string | null;
  /** 校验类错误指向的字段名. */
  field: string | null;
  /**
   * 服务端逐项校验问题(`problems[]`, 也读 `details.problems[]`), 没有为空数组。
   * 通用文案(「参数不正确」)出现时, `errorMessageOf` 据此拼出「产品属性为必填项」这类点名字段的话。
   */
  problems: readonly ErrorProblem[];
  requestId: string | null;
}

/** 服务端校验问题的一项(`{ field, label, type, message }`; 缺的字段为 null, 框架英文 `message` 也记为 null). */
export interface ErrorProblem {
  /** 字段键(`loc` 取最后一个字符串段). */
  field: string | null;
  /** 字段中文名(服务端给的 `label`). */
  label: string | null;
  /** 问题类型(pydantic `missing` / `string_too_short` …, 或宿主自己的码). */
  type: string | null;
  /** 服务端写给用户的整句; 通用 / 框架文案不算. */
  message: string | null;
}

/** `readErrorInfo` 的可选项(`ErrorCopy` 里的同名字段会原样传进来). */
export interface ReadErrorOptions {
  /**
   * 宿主扩展点: 拿到原始错误和内置读取结果, 返回要覆盖的字段(如把宿主自己的超时错误类标成 timeout、
   * 从 `detail.hint` 拼文案)。抛错被忽略; 值为 undefined 的字段不覆盖。
   */
  read?: (cause: unknown, info: ErrorInfo) => Partial<ErrorInfo>;
  /**
   * 默认 false: 抛出的 `Error.message` 多是前端自己拼的(`Request failed (404)`)或浏览器英文, 不当服务端文案。
   * 宿主的请求层确定把服务端文案写进 `Error.message`(且带状态码 / 字符串业务码)时设为 true。
   */
  trustErrorMessage?: boolean;
  /**
   * 覆盖「这段字符串是不是服务端文案」的判断(入参是 detail / message / msg / title 里的候选文案, 含带 loc 的校验项 `msg`):
   * 返回 true 强制采用(如放行内置会丢弃的 "Not Found"), false 强制丢弃(如宿主网关的固定英文),
   * undefined 交给内置规则({@link isServerCopy})。抛错按 undefined 处理。
   */
  isServerCopy?: (value: unknown) => boolean | undefined;
}

type Rec = Record<string, unknown>;

const MAX_DEPTH = 4;
const MAX_LAYERS = 24;
/** 沿这些键向下展开(数组取首项, 字符串尝试按 JSON 解析). */
const CHILD_KEYS = ["response", "data", "body", "detail", "error", "errors", "problem", "cause"] as const;
const STATUS_KEYS = ["status", "statusCode", "status_code"] as const;
const CODE_KEYS = ["code", "error_code", "errorCode"] as const;
const FIELD_KEYS = ["field", "fieldName", "param"] as const;
const REQUEST_ID_KEYS = ["requestId", "request_id", "traceId", "trace_id"] as const;
const REQUEST_ID_HEADERS = ["x-request-id", "x-trace-id"] as const;

/** 传输层(axios / Node)错误码: 只用来判断 kind, 不当业务码; 没有业务码时才作为兜底返回. */
const TRANSPORT_CODES = new Set([
  "ECONNABORTED",
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ABORT_ERR",
]);
const NETWORK_CODES = new Set(["ERR_NETWORK", "ECONNRESET", "ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"]);
const TIMEOUT_CODES = new Set(["ETIMEDOUT", "ECONNABORTED", "ERR_TIMEOUT"]);

const NETWORK_MESSAGE = /^(failed to fetch|load failed|fetch failed|network ?error|network request failed)|networkerror/i;
/**
 * 运行时 / 库 / 框架自己拼的通用文案, 不是服务端写给用户的话(判定见 {@link isFrameworkCopy}):
 * 宿主常见 `Request failed (404)`、`API error: 404 Not Found`、`Request failed with status code 500`,
 * 以及 FastAPI / Starlette / pydantic 的默认英文(`Not authenticated`、`Field required`)。
 */
const GENERIC_MESSAGES: readonly RegExp[] = [
  /^(failed to fetch|load failed|fetch failed|network ?error.*|network request failed)$/i,
  /^request failed\b/i,
  /^api error\b/i,
  /^timeout of \d+ms exceeded$/i,
  /^(http|status)\s*(error\s*)?:?\s*\d{3}\b/i,
  // 宿主 / 网关自己拼的中文空话: 没说哪个字段、哪里不对(有 problems 时由 describeErrorProblem 拼出点名字段的整句)
  /^(参数不正确|参数错误|参数无效|请求参数不正确|请求参数无效|操作失败|请求失败|请求未完成|请求失败[，,]\s*请稍后再试|填写内容有误[，,]\s*请检查后重试)[。.！!]?$/,
  // 裸的 HTTP 状态短语(problem+json 的 title、Response.statusText 常见)与框架默认校验 / 鉴权文案
  /^(bad request|unauthorized|payment required|forbidden|not found|method not allowed|request timeout|conflict|gone|(payload|request entity|content) too large|unprocessable (entity|content)|too many requests|internal server error|not implemented|bad gateway|service unavailable|gateway timeout|not authenticated|field required)\.?$/i,
];

/** 文案是框架 / 运行时自带的通用英文或宿主的中文空话(忽略大小写与首尾空白), 不是写给用户的话. */
export function isFrameworkCopy(text: string): boolean {
  const trimmed = text.trim();
  return GENERIC_MESSAGES.some((re) => re.test(trimmed));
}

/**
 * 是不是服务端写给用户的文案: 非空字符串且不是框架通用文案, 或非数组对象里字符串 `message` 满足同样条件。
 * 数组(如 FastAPI 的 `[{ loc, msg }]` 校验列表)与其它类型一律不算。
 */
export function isServerCopy(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== "" && !isFrameworkCopy(value);
  if (!isRec(value) || Array.isArray(value)) return false;
  const message = read(value, "message");
  return typeof message === "string" && isServerCopy(message);
}

function isRec(value: unknown): value is Rec {
  return typeof value === "object" && value !== null;
}

/** getter / Proxy 可能抛错, 读取一律兜住. */
function read(obj: Rec, key: string): unknown {
  try {
    return obj[key];
  } catch {
    return undefined;
  }
}

function cleanString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function parseJson(text: string): unknown {
  const head = text.trimStart()[0];
  if (head !== "{" && head !== "[") return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** 把一个值变成可展开的「层」: 对象本身 / 数组首个对象 / JSON 字符串解析结果. */
function asLayer(value: unknown, allowJson: boolean): Rec | null {
  if (Array.isArray(value)) {
    const first: unknown = (value as unknown[])[0];
    return isRec(first) && !Array.isArray(first) ? first : null;
  }
  if (isRec(value)) return value;
  if (allowJson && typeof value === "string") return asLayer(parseJson(value), false);
  return null;
}

function childrenOf(rec: Rec): Rec[] {
  const out: Rec[] = [];
  for (const key of CHILD_KEYS) {
    const child = asLayer(read(rec, key), true);
    if (child) out.push(child);
  }
  return out;
}

/** 广度优先展开: 近的层在前, 深度 / 总数 / 环都有上限. */
function collectLayers(cause: unknown): Rec[] {
  const layers: Rec[] = [];
  const seen = new Set<Rec>();
  const root = asLayer(cause, true);
  let frontier: Rec[] = root ? [root] : [];
  for (let depth = 0; depth <= MAX_DEPTH && frontier.length > 0; depth += 1) {
    const next: Rec[] = [];
    for (const rec of frontier) {
      if (seen.has(rec) || layers.length >= MAX_LAYERS) continue;
      seen.add(rec);
      layers.push(rec);
      next.push(...childrenOf(rec));
    }
    frontier = next;
  }
  return layers;
}

function firstFrom<T>(layers: Rec[], pick: (layer: Rec) => T | null): T | null {
  for (const layer of layers) {
    const value = pick(layer);
    if (value !== null) return value;
  }
  return null;
}

// ---- 提取器 ----

function toStatus(value: unknown): number | null {
  const n = typeof value === "string" && /^\d{3}$/.test(value.trim()) ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 100 && n <= 599 ? n : null;
}

function statusOf(layer: Rec): number | null {
  for (const key of STATUS_KEYS) {
    const status = toStatus(read(layer, key));
    if (status !== null) return status;
  }
  return null;
}

function toCode(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return cleanString(value);
}

function isTransportCode(code: string): boolean {
  return TRANSPORT_CODES.has(code) || code.startsWith("ERR_");
}

/** 浏览器 / 运行时自带、带数字 `code` 的非 Error 原型错误. */
const ERROR_LIKE_GLOBALS = ["DOMException", "GeolocationPositionError", "MediaError"] as const;

function isErrorInstance(layer: Rec): boolean {
  if (layer instanceof Error) return true;
  const scope = globalThis as unknown as Rec;
  return ERROR_LIKE_GLOBALS.some((name) => {
    const ctor = scope[name];
    return typeof ctor === "function" && layer instanceof ctor;
  });
}

/** Error 实例, 或名字形如 `XxxError` / `XxxException` 的对象. */
function isErrorLike(layer: Rec): boolean {
  return isErrorInstance(layer) || /(Error|Exception)$/.test(cleanString(read(layer, "name")) ?? "");
}

/**
 * `transport=false` 只取业务码; `true` 只取传输层码(兜底用).
 * 数字码只认非 Error 的信封层: DOMException.code(0 / 11 / 22…)、定位错误码都是旧式常量, 不是业务码.
 */
function codeOf(layer: Rec, transport: boolean): string | null {
  const errorLike = isErrorLike(layer);
  for (const key of CODE_KEYS) {
    const raw = read(layer, key);
    if (errorLike && typeof raw === "number") continue;
    const code = toCode(raw);
    if (code !== null && isTransportCode(code) === transport) return code;
  }
  return null;
}

function fieldFromLoc(loc: unknown): string | null {
  if (!Array.isArray(loc)) return null;
  for (let i = loc.length - 1; i >= 0; i -= 1) {
    const part: unknown = loc[i];
    if (typeof part === "string" && part !== "") return part;
  }
  return null;
}

function fieldOf(layer: Rec): string | null {
  for (const key of FIELD_KEYS) {
    const field = cleanString(read(layer, key));
    if (field !== null) return field;
  }
  const fromLoc = fieldFromLoc(read(layer, "loc"));
  if (fromLoc !== null) return fromLoc;
  const details = detailsOf(layer);
  return details === null ? null : cleanString(read(details, "field"));
}

function headerOf(headers: unknown, name: string): string | null {
  if (!isRec(headers)) return null;
  const getter = read(headers, "get");
  if (typeof getter === "function") {
    try {
      return cleanString((getter as (key: string) => unknown).call(headers, name));
    } catch {
      return null;
    }
  }
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key === undefined ? null : cleanString(read(headers, key));
}

function requestIdOf(layer: Rec): string | null {
  for (const key of REQUEST_ID_KEYS) {
    const id = cleanString(read(layer, key));
    if (id !== null) return id;
  }
  const headers = read(layer, "headers");
  for (const name of REQUEST_ID_HEADERS) {
    const id = headerOf(headers, name);
    if (id !== null) return id;
  }
  return null;
}

/** 宿主覆盖优先, 没表态(或抛错)用 builtin(默认内置 isServerCopy). */
function usable(text: string | null, hook: ReadErrorOptions["isServerCopy"], builtin = true): string | null {
  if (text === null) return null;
  let verdict: boolean | undefined;
  try {
    verdict = hook?.(text);
  } catch {
    verdict = undefined;
  }
  return (verdict ?? (builtin && isServerCopy(text))) ? text : null;
}

/** pydantic 校验项 `{ loc, msg, type }`: 带 loc 的 `msg` 是框架英文, 内置不当文案(宿主 hook 仍可放行), 只用 loc 取字段. */
function isValidationItem(layer: Rec): boolean {
  return read(layer, "loc") !== undefined;
}

function messageKeysOf(layer: Rec): readonly string[] {
  return isErrorInstance(layer) ? ["detail", "title"] : ["detail", "message", "msg", "title"];
}

/** 第一轮: 结构化字段里的文案(Error 实例自身的 message 不算, 留给第二轮). */
function structuredMessageOf(layer: Rec, hook: ReadErrorOptions["isServerCopy"]): string | null {
  const validation = isValidationItem(layer);
  for (const key of messageKeysOf(layer)) {
    const text = usable(cleanString(read(layer, key)), hook, !(validation && key === "msg"));
    if (text !== null) return text;
  }
  return null;
}

/** 第二轮(仅 `trustErrorMessage`): Error 自身的 message 视为服务端文案(如 PlatformRequestError). */
function errorLayerMessage(layer: Rec, hook: ReadErrorOptions["isServerCopy"]): string | null {
  return isErrorInstance(layer) ? usable(cleanString(read(layer, "message")), hook) : null;
}

/** 取 `layer.details`(EasyAuth `{ error: { details: { field, problems } } }`), 其余形状为 null. */
function detailsOf(layer: Rec): Rec | null {
  const details = read(layer, "details");
  return isRec(details) && !Array.isArray(details) ? details : null;
}

function problemOf(item: unknown, hook: ReadErrorOptions["isServerCopy"]): ErrorProblem | null {
  if (!isRec(item) || Array.isArray(item)) return null;
  const message =
    usable(cleanString(read(item, "message")), hook) ?? usable(cleanString(read(item, "msg")), hook, !isValidationItem(item));
  const problem: ErrorProblem = {
    field: fieldOf(item),
    label: cleanString(read(item, "label")),
    type: cleanString(read(item, "type")) ?? cleanString(read(item, "code")),
    message,
  };
  return problem.field === null && problem.label === null && problem.type === null && message === null ? null : problem;
}

const MAX_PROBLEMS = 20;

function problemsOfLayer(layer: Rec, hook: ReadErrorOptions["isServerCopy"]): ErrorProblem[] | null {
  const details = detailsOf(layer);
  const raw = read(layer, "problems") ?? (details === null ? undefined : read(details, "problems"));
  if (!Array.isArray(raw)) return null;
  const problems = (raw as unknown[]).slice(0, MAX_PROBLEMS).flatMap((item) => problemOf(item, hook) ?? []);
  return problems.length > 0 ? problems : null;
}

/** 最近一层带 `problems` 的校验问题列表, 没有为空数组. */
function problemsOf(layers: Rec[], hook: ReadErrorOptions["isServerCopy"]): ErrorProblem[] {
  return firstFrom(layers, (layer) => problemsOfLayer(layer, hook)) ?? [];
}

/** 「X」格式不正确 / 须为数字 …: 服务端 pydantic `type` → 句子模板, 措辞与后端平台框架 EasyFrame 的校验文案契约一致(这里不含 ctx 数字, 故不写具体数). */
const FORMAT = "「{label}」格式不正确";
const NUMBER = "「{label}」须为数字";
const DATE = "「{label}」须为日期";
const DATETIME = "「{label}」须为日期时间";
const BOOL = "「{label}」须为是或否";
const CHOICE = "请选择有效的「{label}」";
const TYPE_SENTENCES: Readonly<Record<string, string>> = {
  missing: "请填写「{label}」",
  string_too_short: "「{label}」未达到最少要求",
  too_short: "「{label}」未达到最少要求",
  string_too_long: "「{label}」不能超过规定长度",
  too_long: "「{label}」不能超过规定数量",
  literal_error: CHOICE,
  enum: CHOICE,
  extra_forbidden: "不支持字段「{label}」",
  int_from_float: "「{label}」须为整数",
  ...Object.fromEntries(["uuid_parsing", "uuid_type", "string_pattern_mismatch", "url_parsing", "url_type"].map((type) => [type, FORMAT])),
  ...Object.fromEntries(["int_parsing", "int_type", "float_parsing", "float_type", "decimal_parsing", "decimal_type", "finite_number"].map((type) => [type, NUMBER])),
  ...Object.fromEntries(["date_parsing", "date_type"].map((type) => [type, DATE])),
  ...Object.fromEntries(["datetime_parsing", "datetime_type"].map((type) => [type, DATETIME])),
  ...Object.fromEntries(["bool_parsing", "bool_type"].map((type) => [type, BOOL])),
};
/** 不认识的类型(宿主自定义码: 重复 / 已占用 / 越界 …)给中性句, 不乱说「格式不正确」. */
const OTHER_SENTENCE = "「{label}」填写不正确";

function typeSentence(label: string, type: string | null): string {
  const known = type !== null && Object.prototype.hasOwnProperty.call(TYPE_SENTENCES, type) ? TYPE_SENTENCES[type] : undefined;
  return (known ?? OTHER_SENTENCE).replace("{label}", label);
}

/**
 * 一项校验问题 → 给用户看的一句话: 服务端整句优先, 否则「字段中文名 + 类型句」(`请填写「产品属性」`);
 * 两者都没有(只有字段键或类型)返回 null —— 英文字段键不拿来拼给用户。
 */
export function describeErrorProblem(problem: ErrorProblem): string | null {
  if (problem.message !== null) return problem.message;
  return problem.label === null ? null : typeSentence(problem.label, problem.type);
}

// ---- kind ----

/** 自身 + cause 链(最多 4 层), 用来判断 abort / timeout / network. */
function causeChain(cause: unknown): Rec[] {
  const chain: Rec[] = [];
  let current: unknown = cause;
  while (isRec(current) && chain.length < MAX_DEPTH && !chain.includes(current)) {
    chain.push(current);
    current = read(current, "cause");
  }
  return chain;
}

function nameOf(rec: Rec): string | null {
  return cleanString(read(rec, "name"));
}

function isAbortLayer(rec: Rec): boolean {
  const name = nameOf(rec);
  const code = cleanString(read(rec, "code"));
  return (name !== null && CANCEL_NAMES.has(name)) || (code !== null && CANCEL_CODES.has(code));
}

function isTimeoutLayer(rec: Rec): boolean {
  const code = cleanString(read(rec, "code"));
  return /TimeoutError$/.test(nameOf(rec) ?? "") || (code !== null && TIMEOUT_CODES.has(code));
}

function isNetworkLayer(rec: Rec): boolean {
  const code = cleanString(read(rec, "code"));
  if (code !== null && NETWORK_CODES.has(code)) return true;
  const message = cleanString(read(rec, "message"));
  return nameOf(rec) === "TypeError" && message !== null && NETWORK_MESSAGE.test(message);
}

export function isAbortError(cause: unknown): boolean {
  try {
    return causeChain(cause).some(isAbortLayer);
  } catch {
    return false;
  }
}

function kindOf(cause: unknown, status: number | null): ErrorKind {
  const chain = causeChain(cause);
  if (chain.some(isAbortLayer)) return "aborted";
  if (chain.some(isTimeoutLayer)) return "timeout";
  if (status !== null) return "http";
  return chain.some(isNetworkLayer) ? "network" : "unknown";
}

function emptyInfo(): ErrorInfo {
  return { kind: "unknown", status: null, code: null, message: null, field: null, problems: [], requestId: null };
}

const NUMERIC_CODE = /^-?\d+$/;

function messageOfLayers(layers: Rec[], trusted: boolean, hook: ReadErrorOptions["isServerCopy"]): string | null {
  return firstFrom(layers, (l) => structuredMessageOf(l, hook)) ?? (trusted ? firstFrom(layers, (l) => errorLayerMessage(l, hook)) : null);
}

function build(cause: unknown, options: ReadErrorOptions): ErrorInfo {
  const layers = collectLayers(cause);
  const status = firstFrom(layers, statusOf);
  const kind = kindOf(cause, status);
  const requestId = firstFrom(layers, requestIdOf);
  if (kind === "aborted") return { ...emptyInfo(), kind, requestId };
  const businessCode = firstFrom(layers, (l) => codeOf(l, false));
  const code = kind === "timeout" ? null : (businessCode ?? firstFrom(layers, (l) => codeOf(l, true)));
  // 数字码不构成信任: 只有状态码或字符串业务码才让 Error.message 有资格当服务端文案
  const namedCode = businessCode !== null && !NUMERIC_CODE.test(businessCode);
  const trusted = options.trustErrorMessage === true && (status !== null || namedCode);
  const message = kind === "timeout" ? null : messageOfLayers(layers, trusted, options.isServerCopy);
  const problems = kind === "timeout" ? [] : problemsOf(layers, options.isServerCopy);
  return { kind, status, code, message, field: firstFrom(layers, fieldOf), problems, requestId };
}

function applyHook(cause: unknown, info: ErrorInfo, hook: ReadErrorOptions["read"]): ErrorInfo {
  if (!hook) return info;
  try {
    const patch = hook(cause, info);
    // problems 必须是数组(JS 宿主 / as any 可能回 null), 否则保留读到的值, 免得 errorMessageOf 之后抛错
    const defined = Object.entries(patch).filter(([key, value]) => value !== undefined && (key !== "problems" || Array.isArray(value)));
    return { ...info, ...(Object.fromEntries(defined) as Partial<ErrorInfo>) };
  } catch {
    return info;
  }
}

/** 读取任意抛出值的结构化信息; 永不抛错, 认不出的字段为 null. */
export function readErrorInfo(cause: unknown, options: ReadErrorOptions = {}): ErrorInfo {
  let info: ErrorInfo;
  try {
    info = build(cause, options);
  } catch {
    info = emptyInfo();
  }
  return applyHook(cause, info, options.read);
}
