/**
 * 页面停留上报的发送层(无 React):keepalive fetch 带 `Authorization`;卸载时 / fetch 不可用时用
 * `navigator.sendBeacon`(带不了请求头,令牌放进 body 的 `accessToken`)。令牌永不进 URL;失败静默、不重试。
 */
import type { WebViewKind } from "../errors/report";

/** 上报的宿主容器(与错误上报的 WebView 识别同一份)。 */
export type UsageClient = WebViewKind;

/** 一次页面浏览:同一 `enteredAt` 重发时 `visibleMs` 只增不减(服务端按 GREATEST 合并)。 */
export interface UsageView {
  path: string;
  /** 进入页面的时刻,ISO-8601 带时区偏移 */
  enteredAt: string;
  /** 累计前台可见毫秒数 */
  visibleMs: number;
  client: UsageClient;
  locale?: string;
}

/** `POST /api/v1/usage/page-views` 的请求体。`accessToken` 只在 sendBeacon 回落时出现。 */
export interface UsagePayload {
  accessToken?: string;
  views: UsageView[];
}

export interface UsageSendRequest {
  endpoint: string;
  token: string;
  views: UsageView[];
  /** 页面正在卸载(pagehide):默认发送层优先 sendBeacon(移动 WebView 拆页时 keepalive fetch 常被中止) */
  unloading: boolean;
}

/** 发送函数:永不抛错、不重试。 */
export type UsageTransport = (request: UsageSendRequest) => void;

/** 默认发送层用到的全局能力;测试注入假的。缺省取 `globalThis.fetch` / `navigator.sendBeacon`。 */
export interface UsageTransportEnv {
  fetch?: (url: string, init: RequestInit) => Promise<unknown>;
  sendBeacon?: (url: string, data: Blob) => boolean;
}

function postWithFetch(env: UsageTransportEnv, request: UsageSendRequest): boolean {
  const doFetch = env.fetch;
  if (typeof doFetch !== "function") return false;
  try {
    const body = JSON.stringify({ views: request.views } satisfies UsagePayload);
    const pending = doFetch(request.endpoint, {
      method: "POST",
      keepalive: true,
      // 同源带 Cookie:经 Cookie 认证网关代理的宿主不带就被 302 到登录页;跨源不带
      credentials: "same-origin",
      headers: { "content-type": "application/json", Authorization: `Bearer ${request.token}` },
      body,
    });
    // 网络错误 / 非 2xx 一律吞掉:这一批丢弃,不重试
    void Promise.resolve(pending).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

function postWithBeacon(env: UsageTransportEnv, request: UsageSendRequest): boolean {
  const beacon = env.sendBeacon;
  if (typeof beacon !== "function" || typeof Blob === "undefined") return false;
  try {
    const body = JSON.stringify({ accessToken: request.token, views: request.views } satisfies UsagePayload);
    return beacon(request.endpoint, new Blob([body], { type: "application/json" }));
  } catch {
    return false;
  }
}

function defaultTransportEnv(): UsageTransportEnv {
  const env: UsageTransportEnv = {};
  if (typeof fetch === "function") env.fetch = (url, init) => fetch(url, init);
  if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    env.sendBeacon = (url, data) => navigator.sendBeacon(url, data);
  }
  return env;
}

/**
 * 默认发送层:平时先 keepalive fetch(Bearer 头,令牌不进 body),fetch 不存在或同步抛错时回落 sendBeacon(令牌在 body);
 * 卸载(pagehide)时反过来:先 sendBeacon(DingTalk / 微信 / iOS WebView 拆页时 keepalive fetch 常被中止),
 * 不可用或被拒绝(返回 false)再试 keepalive fetch。两条都不行就丢弃;异步失败不回落、不重试。
 */
export function createUsageTransport(env: UsageTransportEnv = defaultTransportEnv()): UsageTransport {
  return (request) => {
    if (request.unloading) {
      if (!postWithBeacon(env, request)) postWithFetch(env, request);
      return;
    }
    if (!postWithFetch(env, request)) postWithBeacon(env, request);
  };
}
