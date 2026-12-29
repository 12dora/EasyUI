/**
 * 页面停留采集的纯核心(无 React):一次「浏览」= 归一后的路径 + 进入时刻;只在
 * `document.visibilityState === "visible"` 时累计 `performance.now()` 差值。切换路由(终值)、转入后台、
 * pagehide、前台每 `heartbeatMs` 都把当前浏览的累计值再发一次(同一 `enteredAt`,服务端 GREATEST 合并)。
 * 时钟、document、window、计时器与发送层都可注入,测试不需要真实浏览器。
 */
import { detectWebView } from "../errors/report";
import { normalizeUsagePath } from "./normalize-path";
import { createUsageTransport, type UsageClient, type UsageTransport, type UsageView } from "./transport";

export const USAGE_DEFAULT_ENDPOINT = "/api/v1/usage/page-views";
export const USAGE_DEFAULT_HEARTBEAT_MS = 60_000;
export const USAGE_DEFAULT_MIN_VISIBLE_MS = 1_000;
/** 一次 POST 最多的浏览条数(服务端上限 50) */
export const USAGE_BATCH_MAX_VIEWS = 50;
/** 一次 POST 的 body 上限(服务端 64 KiB,留余量) */
export const USAGE_BATCH_MAX_BYTES = 60 * 1024;

interface ListenerTarget {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** 采集用到的环境;缺省取浏览器全局。 */
export interface UsageTrackerEnv {
  document: ListenerTarget & { readonly visibilityState: string };
  window: ListenerTarget;
  /** 单调时钟(毫秒),缺省 `performance.now()` */
  now(): number;
  /** 墙钟(epoch 毫秒),用于 `enteredAt`,缺省 `Date.now()` */
  wallNow(): number;
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export interface UsageTrackerDeps {
  /** bearer 令牌;返回 null 表示未登录:不发送,且丢掉已累计的数据 */
  token: () => string | null;
  endpoint?: string;
  /** 路径模板化;返回 null 表示这一页不计。缺省 `normalizeUsagePath` */
  normalizePath?: (pathname: string) => string | null;
  /** 当前语言;每次发送时读取 */
  locale?: () => string | undefined;
  heartbeatMs?: number;
  minVisibleMs?: number;
  /** 缺省按 `navigator.userAgent` 识别(钉钉 / 微信 / 飞书 / browser) */
  client?: UsageClient;
  transport?: UsageTransport;
  env?: UsageTrackerEnv;
}

export interface UsageTracker {
  /** 挂监听与心跳计时器;重复调用无副作用 */
  start(): void;
  /** 路由已提交:路径(归一后)变了就结束上一条浏览并开始新的一条 */
  navigate(pathname: string): void;
  /** 立即把当前浏览的累计值排队并发出 */
  flush(unloading?: boolean): void;
  /** 发出终值、摘监听、停计时器;之后的调用都无效 */
  stop(): void;
}

interface CurrentView {
  path: string;
  /** 开始这条浏览时的令牌:令牌变了(登出 / 换号)这条作废,绝不拿新令牌发 */
  token: string;
  enteredAt: string;
  visibleMs: number;
  /** 本段前台开始的单调时刻;后台时为 null */
  visibleSince: number | null;
}

function pad(value: number, width = 2): string {
  return String(Math.trunc(Math.abs(value))).padStart(width, "0");
}

/** epoch 毫秒 → 本地时区、带偏移的 ISO-8601(`2026-12-01T10:01:02.123+08:00`)。 */
export function isoWithOffset(epochMs: number): string {
  const date = new Date(epochMs);
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
  return `${day}T${time}${sign}${pad(offsetMinutes / 60)}:${pad(offsetMinutes % 60)}`;
}

function browserEnv(): UsageTrackerEnv {
  return {
    document,
    window,
    now: () => performance.now(),
    wallNow: () => Date.now(),
    setInterval: (callback, ms) => setInterval(callback, ms),
    clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
  };
}

function detectClient(): UsageClient {
  return typeof navigator === "undefined" ? "browser" : detectWebView(navigator.userAgent ?? "");
}

function byteLength(text: string): number {
  return typeof TextEncoder === "undefined" ? text.length * 3 : new TextEncoder().encode(text).length;
}

/**
 * 切批:每批 ≤ `USAGE_BATCH_MAX_VIEWS` 条、序列化后(含 beacon 回落时的 accessToken)≤ `USAGE_BATCH_MAX_BYTES`。
 * 单条就超限的直接丢弃。
 */
export function splitUsageBatches(views: readonly UsageView[], token: string): UsageView[][] {
  const overhead = byteLength(JSON.stringify({ accessToken: token, views: [] }));
  const batches: UsageView[][] = [];
  let batch: UsageView[] = [];
  let bytes = overhead;
  for (const view of views) {
    const size = byteLength(JSON.stringify(view)) + 1;
    if (overhead + size > USAGE_BATCH_MAX_BYTES) continue;
    if (batch.length >= USAGE_BATCH_MAX_VIEWS || bytes + size > USAGE_BATCH_MAX_BYTES) {
      batches.push(batch);
      batch = [];
      bytes = overhead;
    }
    batch.push(view);
    bytes += size;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

interface ResolvedDeps {
  env: UsageTrackerEnv;
  endpoint: string;
  normalize: (pathname: string) => string | null;
  heartbeatMs: number;
  minVisibleMs: number;
  client: UsageClient;
  transport: UsageTransport;
  token: () => string | null;
  locale?: () => string | undefined;
}

function resolveDeps(deps: UsageTrackerDeps): ResolvedDeps {
  return {
    env: deps.env ?? browserEnv(),
    endpoint: deps.endpoint ?? USAGE_DEFAULT_ENDPOINT,
    normalize: deps.normalizePath ?? normalizeUsagePath,
    heartbeatMs: deps.heartbeatMs ?? USAGE_DEFAULT_HEARTBEAT_MS,
    minVisibleMs: deps.minVisibleMs ?? USAGE_DEFAULT_MIN_VISIBLE_MS,
    client: deps.client ?? detectClient(),
    transport: deps.transport ?? createUsageTransport(),
    token: deps.token,
    ...(deps.locale ? { locale: deps.locale } : {}),
  };
}

function safeCall<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

interface QueuedView {
  token: string;
  view: UsageView;
}

class UsageTrackerCore implements UsageTracker {
  /** 待发队列:同一浏览只留最新累计值;每条记着它所属的令牌 */
  private readonly queue = new Map<string, QueuedView>();
  private current: CurrentView | null = null;
  /** 最近一次提交的(归一后)路径;未登录时没有进行中的浏览,登录后从这里重新起算 */
  private lastPath: string | null = null;
  private started = false;
  private stopped = false;
  private timer: unknown = null;
  private readonly deps: ResolvedDeps;

  constructor(deps: ResolvedDeps) {
    this.deps = deps;
  }

  private readonly onVisibility = (): void => {
    if (this.stopped) return;
    if (!this.isVisible()) {
      this.flush();
      return;
    }
    this.resume();
  };

  /** pagehide:发出终值并暂停计时(进 bfcache 时 visibilityState 可能仍是 visible) */
  private readonly onPageHide = (): void => this.flush(true);

  /** pageshow(含从 bfcache 恢复):在前台就续上计时 */
  private readonly onPageShow = (): void => {
    if (this.stopped || !this.isVisible()) return;
    this.resume();
  };

  private readonly onHeartbeat = (): void => {
    if (this.isVisible()) this.flush();
  };

  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    const { env, heartbeatMs } = this.deps;
    env.document.addEventListener("visibilitychange", this.onVisibility);
    env.window.addEventListener("pagehide", this.onPageHide);
    env.window.addEventListener("pageshow", this.onPageShow);
    if (heartbeatMs > 0) this.timer = env.setInterval(this.onHeartbeat, heartbeatMs);
  }

  navigate(pathname: string): void {
    if (this.stopped) return;
    const path = safeCall(() => this.deps.normalize(pathname), null);
    // 不在旧路径上补起浏览:登录 / 换号后紧接着的导航直接从目标路径起算(否则 minVisibleMs 为 0 时会发出一条旧路径的 0 ms 浏览)。
    const token = this.reconcile(false);
    if (path !== null && this.current?.path === path) return;
    if (this.current) this.enqueue(this.current, false);
    this.current = null;
    this.lastPath = path;
    if (path !== null && token !== null) this.begin(path, token);
    this.send(token, false);
  }

  flush(unloading = false): void {
    if (this.stopped) return;
    const token = this.reconcile();
    if (this.current) this.enqueue(this.current, unloading);
    this.send(token, unloading);
  }

  stop(): void {
    if (this.stopped) return;
    this.flush();
    this.stopped = true;
    this.current = null;
    this.lastPath = null;
    if (!this.started) return;
    const { env } = this.deps;
    env.document.removeEventListener("visibilitychange", this.onVisibility);
    env.window.removeEventListener("pagehide", this.onPageHide);
    env.window.removeEventListener("pageshow", this.onPageShow);
    if (this.timer !== null) env.clearInterval(this.timer);
    this.timer = null;
  }

  private isVisible(): boolean {
    return this.deps.env.document.visibilityState === "visible";
  }

  /** 回到前台:先核对令牌,再从现在起续上计时。 */
  private resume(): void {
    this.reconcile();
    if (this.current && this.current.visibleSince === null) this.current.visibleSince = this.deps.env.now();
  }

  /**
   * 每次发送 / 续计时前核对令牌:与进行中浏览的令牌不同(登出、换号、未登录时进来的页面刚登录)就作废这条与
   * 队列里其它令牌的条目,不发送;有令牌而当前没有浏览时,从此刻在最近路径上重新开始一条
   * (`restart` 为 false 时不开:调用方马上要换到别的路径)。返回当前令牌。
   */
  private reconcile(restart = true): string | null {
    const token = this.readToken();
    if (this.current && this.current.token !== token) this.current = null;
    for (const [key, entry] of this.queue) if (entry.token !== token) this.queue.delete(key);
    if (restart) this.restartAtLastPath(token);
    return token;
  }

  /** 有令牌而当前没有浏览:从此刻在最近一次提交的路径上重新开始一条。 */
  private restartAtLastPath(token: string | null): void {
    if (!this.current && token !== null && this.lastPath !== null) this.begin(this.lastPath, token);
  }

  private begin(path: string, token: string): void {
    const { env } = this.deps;
    const visibleSince = this.isVisible() ? env.now() : null;
    this.current = { path, token, enteredAt: isoWithOffset(env.wallNow()), visibleMs: 0, visibleSince };
  }

  /** 把进行中的前台段计入累计;仍在前台且不是暂停(pagehide)则从现在起新开一段。 */
  private settle(view: CurrentView, pause: boolean): void {
    if (view.visibleSince === null) return;
    const now = this.deps.env.now();
    view.visibleMs += Math.max(0, now - view.visibleSince);
    view.visibleSince = !pause && this.isVisible() ? now : null;
  }

  private enqueue(view: CurrentView, pause: boolean): void {
    this.settle(view, pause);
    const visibleMs = Math.round(view.visibleMs);
    if (visibleMs < this.deps.minVisibleMs) return;
    const locale = safeCall(() => this.deps.locale?.() || undefined, undefined);
    const entry: UsageView = { path: view.path, enteredAt: view.enteredAt, visibleMs, client: this.deps.client, ...(locale ? { locale } : {}) };
    this.queue.set(`${view.path}\n${view.enteredAt}`, { token: view.token, view: entry });
  }

  private readToken(): string | null {
    const token = safeCall(() => this.deps.token(), null);
    return typeof token === "string" && token !== "" ? token : null;
  }

  private send(token: string | null, unloading: boolean): void {
    const views = Array.from(this.queue.values())
      .filter((entry) => entry.token === token)
      .map((entry) => entry.view);
    this.queue.clear();
    if (token === null || views.length === 0) return;
    const { endpoint, transport } = this.deps;
    for (const batch of splitUsageBatches(views, token)) {
      // 发送层自己不抛;宿主注入的也不让它影响页面。失败的批次直接丢弃,不重试
      safeCall(() => transport({ endpoint, token, views: batch, unloading }), undefined);
    }
  }
}

/** 页面停留采集核心(框架无关);`useUsageBeacon` 只是它的 React 包装。 */
export function createUsageTracker(deps: UsageTrackerDeps): UsageTracker {
  return new UsageTrackerCore(resolveDeps(deps));
}
