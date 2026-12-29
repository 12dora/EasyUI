/**
 * 前端错误上报的纯逻辑(无 React):报告结构、错误归一化、去重/限流状态机、beacon sink。
 * 服务端也可以直接 import。
 */

export type WebViewKind = "dingtalk" | "wechat" | "feishu" | "browser";

/** 按 UA 识别宿主容器:钉钉 / 微信 / 飞书内置浏览器,其余归 browser。 */
export function detectWebView(userAgent: string): WebViewKind {
  if (/DingTalk/i.test(userAgent)) return "dingtalk";
  if (/MicroMessenger/i.test(userAgent)) return "wechat";
  if (/Lark|Feishu/i.test(userAgent)) return "feishu";
  return "browser";
}

export type ErrorSource = "boundary" | "window" | "promise" | "manual";

export interface ErrorReport {
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  source: ErrorSource;
  page: string;
  appVersion: string;
  user?: { id?: string; name?: string };
  userAgent: string;
  webView: WebViewKind;
  /** Next 的 error.digest,用于和服务端日志对账 */
  digest?: string;
  /** 来自应用时钟的 ISO 时间 */
  occurredAt: string;
  tags?: Readonly<Record<string, string>>;
}

/** sink 可同步也可异步;抛错/拒绝都会被吞掉,上报永不影响页面。 */
export type ErrorSink = (report: ErrorReport) => void | Promise<void>;

export interface NormalizedError {
  name: string;
  message: string;
  stack?: string;
}

/** 报告字段长度上限:sendBeacon / keepalive fetch 的 body 上限约 64KB,超了整条丢失。 */
export const MESSAGE_LIMIT = 1_000;
export const STACK_LIMIT = 8_000;
export const COMPONENT_STACK_LIMIT = 8_000;

/** 截断到 limit 个字符(含末尾的省略号);未超长原样返回。 */
export function truncateText(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, Math.max(0, limit - 1))}…`;
}

/**
 * Next 的 redirect() / notFound() / forbidden() / unauthorized() 通过抛出带 `digest: "NEXT_…"`
 * 的错误做控制流,既不是故障也不该被边界吞掉。只看 digest,不 import next/*。
 */
export function isFrameworkControlError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  try {
    const { digest } = error as { digest?: unknown };
    return typeof digest === "string" && digest.startsWith("NEXT_");
  } catch {
    return false;
  }
}

function stringifySafely(value: unknown): string {
  if (typeof value === "string") return value;
  let text: string;
  try {
    // JSON.stringify(undefined / function) 返回 undefined,回落到 String
    text = JSON.stringify(value) ?? String(value);
  } catch {
    // 循环引用等
    text = String(value);
  }
  // 被 reject 的普通对象可能带整个请求配置,这里先封顶
  return truncateText(text, MESSAGE_LIMIT);
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** 把任意被 throw 的值整理成 { name, message, stack }:字符串、Error、普通对象、null 都不抛。 */
export function normalizeError(error: unknown): NormalizedError {
  if (error instanceof Error) {
    const stack = optionalString(error.stack);
    return { name: error.name || "Error", message: error.message, ...(stack ? { stack } : {}) };
  }
  if (typeof error === "string") return { name: "Error", message: error };
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    const stack = optionalString(record.stack);
    const message = optionalString(record.message) ?? stringifySafely(error);
    return { name: optionalString(record.name) ?? "NonError", message, ...(stack ? { stack } : {}) };
  }
  return { name: "NonError", message: String(error) };
}

/** 去重指纹:同名、同消息、同页面视为同一个问题。 */
export function reportFingerprint(report: Pick<ErrorReport, "name" | "message" | "page">): string {
  return `${report.name}\n${report.message}\n${report.page}`;
}

export interface RateGateOptions {
  /** 同一指纹在该毫秒内只放行一次 */
  dedupeMs: number;
  /** 窗口内最多放行条数 */
  max: number;
  windowMs: number;
}

const PRUNE_THRESHOLD = 200;

/**
 * 去重 + 限流的纯状态机:返回 true 表示放行并记账。
 * 被去重的不占限流额度,避免同一个循环错误挤掉别的错误。
 */
export function createRateGate(options: RateGateOptions): (fingerprint: string, nowMs: number) => boolean {
  const { dedupeMs, max, windowMs } = options;
  const lastSeen = new Map<string, number>();
  let sent: number[] = [];

  function prune(nowMs: number): void {
    for (const [key, at] of lastSeen) if (nowMs - at >= dedupeMs) lastSeen.delete(key);
  }

  return (fingerprint, nowMs) => {
    const last = lastSeen.get(fingerprint);
    if (last !== undefined && nowMs - last < dedupeMs) return false;
    sent = sent.filter((at) => nowMs - at < windowMs);
    if (sent.length >= max) return false;
    sent.push(nowMs);
    lastSeen.set(fingerprint, nowMs);
    if (lastSeen.size > PRUNE_THRESHOLD) prune(nowMs);
    return true;
  };
}

function postWithFetch(url: string, body: string): Promise<void> | undefined {
  try {
    if (typeof fetch !== "function") return undefined;
    // keepalive:页面卸载时请求也能发完
    return fetch(url, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body }).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    return undefined;
  }
}

function trySendBeacon(url: string, body: string): boolean {
  try {
    if (typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return false;
    return navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
  } catch {
    // Blob / sendBeacon 抛错(CSP、旧 WebView)同样回落 fetch
    return false;
  }
}

/**
 * 优先 sendBeacon(页面关闭也能送达),不可用、抛错或被拒绝时回落 fetch keepalive;永不抛错。
 * 注意:跨域上报时 `application/json` 的 beacon 与 keepalive fetch 都会触发 CORS 预检,
 * 接收端需放行该 Origin 与 content-type(或同域反代)。
 */
export function createBeaconSink(url: string): ErrorSink {
  return (report) => {
    let body: string;
    try {
      body = JSON.stringify(report);
    } catch {
      return undefined;
    }
    if (trySendBeacon(url, body)) return undefined;
    return postWithFetch(url, body);
  };
}
