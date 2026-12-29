/**
 * 钉钉 H5 免登会话:只给机制。HTTP(取配置 / 换令牌)、令牌存储、`/me` 形状、错误码文案都经适配器留在宿主。
 * authCode 一次性且换令牌可能计费,所以并发共用一次登录,成功的在途结果保留到 `resetDingTalkH5Session`。
 */
import { getAuthCode, isInDingTalk, type GetAuthCodeOptions } from "./jsapi";

export type DingTalkH5Probe = "valid" | "unauthorized" | "unknown";

export interface DingTalkH5Config {
  corpId: string;
  clientId: string | null;
}

export interface DingTalkH5Token {
  token: string;
  expiresAt: string | null;
}

export interface DingTalkH5AuthAdapter {
  loadConfig(): Promise<DingTalkH5Config>;
  exchangeCode(code: string): Promise<DingTalkH5Token>;
  persistToken(token: string, meta?: DingTalkH5Token): void;
  /** 当前令牌;宿主可把已过期的 JWT 当作 null。 */
  currentToken(): string | null;
  clearToken(): void;
  /** 401 → `"unauthorized"`(库清令牌并重新免登);其它失败 → `"unknown"`(保留令牌)。缺省:有令牌即视为有效。 */
  probeSession?(): Promise<DingTalkH5Probe>;
}

export type DingTalkH5SessionResult = { ok: true } | { ok: false; error: unknown };

export type DingTalkSessionCode = "relogin_guard";

/** 会话层自己的拒绝(与 JSAPI 阶段的 `DingTalkAuthError` 分开);宿主可据 `code` 映射自己的错误。 */
export class DingTalkSessionError extends Error {
  readonly code: DingTalkSessionCode;

  constructor(code: DingTalkSessionCode) {
    super(code);
    this.name = "DingTalkSessionError";
    this.code = code;
  }
}

type ReloginGuard =
  | { reloginGuardMs?: undefined; reloginStorageKey?: string }
  | { reloginGuardMs: number; reloginStorageKey: string };

export type EnsureDingTalkH5SessionOptions = ReloginGuard & {
  /** 近期失败的复用时长(毫秒),期间不再发起新的免登,避免登录页与外壳各烧一次授权码。缺省 0(关)。 */
  failureReuseMs?: number;
  /** 转给 `getAuthCode` 的脚本选项(`script`:地址 / 完整性哈希 / 加载上限)与超时(`clientId` 由适配器的配置决定)。 */
  authCode?: Omit<GetAuthCodeOptions, "clientId">;
  /** 判断是否在钉钉内,缺省 `isInDingTalk()`。 */
  isInDingTalk?: () => boolean;
};

const OK: DingTalkH5SessionResult = { ok: true };

/** sessionStorage 写不进去时的内存兜底(同一页面生命周期内防循环仍然有效)。 */
const memoryStamps = new Map<string, number>();

function readStamp(key: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    const value = raw === null ? Number.NaN : Number(raw);
    if (Number.isFinite(value)) return value;
  } catch {
    // 隐私模式 / 禁用存储:退回内存记录。
  }
  return memoryStamps.get(key) ?? null;
}

function writeStamp(key: string): void {
  const now = Date.now();
  try {
    window.sessionStorage.setItem(key, String(now));
    memoryStamps.delete(key);
  } catch {
    memoryStamps.set(key, now);
  }
}

function withinWindow(key: string, windowMs: number): boolean {
  const at = readStamp(key);
  if (at === null) return false;
  const elapsed = Date.now() - at;
  return elapsed >= 0 && elapsed < windowMs;
}

let inflight: Promise<DingTalkH5SessionResult> | null = null;
let settledOk = false;
let lastFailure: { error: unknown; at: number } | null = null;

async function tokenStillUsable(adapter: DingTalkH5AuthAdapter): Promise<boolean> {
  if (!adapter.currentToken()) return false;
  if (!adapter.probeSession) return true;
  let probe: DingTalkH5Probe;
  try {
    probe = await adapter.probeSession();
  } catch {
    probe = "unknown";
  }
  if (probe !== "unauthorized") return true;
  adapter.clearToken();
  return false;
}

function guardActive(options: EnsureDingTalkH5SessionOptions): boolean {
  const { reloginGuardMs, reloginStorageKey } = options;
  return !!reloginGuardMs && !!reloginStorageKey && withinWindow(reloginStorageKey, reloginGuardMs);
}

async function loginWithJsapi(adapter: DingTalkH5AuthAdapter, options: EnsureDingTalkH5SessionOptions): Promise<void> {
  if (guardActive(options)) throw new DingTalkSessionError("relogin_guard");
  const { corpId, clientId } = await adapter.loadConfig();
  const code = await getAuthCode(corpId, { ...options.authCode, clientId });
  const issued = await adapter.exchangeCode(code);
  adapter.persistToken(issued.token, issued);
  if (options.reloginGuardMs && options.reloginStorageKey) writeStamp(options.reloginStorageKey);
}

async function runLogin(adapter: DingTalkH5AuthAdapter, options: EnsureDingTalkH5SessionOptions): Promise<DingTalkH5SessionResult> {
  try {
    if (!(await tokenStillUsable(adapter))) await loginWithJsapi(adapter, options);
    return OK;
  } catch (error) {
    return { ok: false, error };
  }
}

function recentFailure(options: EnsureDingTalkH5SessionOptions): DingTalkH5SessionResult | null {
  const reuseMs = options.failureReuseMs ?? 0;
  if (!lastFailure || reuseMs <= 0 || Date.now() - lastFailure.at >= reuseMs) return null;
  return { ok: false, error: lastFailure.error };
}

/**
 * 确保钉钉内有可用的会话令牌:钉钉外直接通过(不加载脚本);并发共用一次登录。
 * 失败不缓存在途结果(重试会重新免登);成功的在途结果保留到 `resetDingTalkH5Session`。
 * 令牌被服务端拒绝(401)后,宿主必须 `resetDingTalkH5Session()` + `clearToken()`,`dingTalkH5EjectOptions` 的 `onEject` 总会先 reset。
 */
export function ensureDingTalkH5Session(
  adapter: DingTalkH5AuthAdapter,
  options: EnsureDingTalkH5SessionOptions = {},
): Promise<DingTalkH5SessionResult> {
  if (!(options.isInDingTalk ?? isInDingTalk)()) return Promise.resolve(OK);
  if (inflight) return inflight;
  const reused = recentFailure(options);
  if (reused) return Promise.resolve(reused);
  const pending: Promise<DingTalkH5SessionResult> = runLogin(adapter, options).then((result) => {
    if (result.ok) {
      lastFailure = null;
      if (inflight === pending) settledOk = true;
    } else if (inflight === pending) {
      lastFailure = { error: result.error, at: Date.now() };
      inflight = null;
    }
    return result;
  });
  inflight = pending;
  return pending;
}

/** 丢弃在途结果与失败记录,下一次 `ensure` 重新决定。 */
export function resetDingTalkH5Session(): void {
  inflight = null;
  settledOk = false;
  lastFailure = null;
}

/** 同步查看:模块里已持有成功的免登结果就返回它,否则 null(钉钉外、尚未完成、失败或已 reset 都是 null)。给界面免闪一帧用。 */
export function peekDingTalkH5Session(): { ok: true } | null {
  return settledOk ? { ok: true } : null;
}

export interface DingTalkProbeCache<T> {
  put(value: T, token: string): void;
  /** 一次性:取走即清空;令牌对不上或已过期返回 null。 */
  take(currentToken: string | null): T | null;
}

/** 免登探测时顺手拿到的载荷(如 `/me`)一次性交给后续身份加载,省一次请求。 */
export function createDingTalkProbeCache<T>(options: { ttlMs?: number } = {}): DingTalkProbeCache<T> {
  const ttlMs = options.ttlMs ?? 30_000;
  let entry: { value: T; token: string; at: number } | null = null;
  return {
    put(value, token) {
      entry = { value, token, at: Date.now() };
    },
    take(currentToken) {
      const taken = entry;
      entry = null;
      if (!taken || taken.token !== currentToken || Date.now() - taken.at > ttlMs) return null;
      return taken.value;
    },
  };
}

export interface DingTalkH5EjectConfig {
  h5LoginHref: (next: string) => string;
  accountLoginHref: (next: string) => string;
  isInDingTalk?: () => boolean;
  /** 防循环窗口,缺省 30_000。 */
  reloginGuardMs?: number;
  /** sessionStorage 键名,宿主自取;**不得**与 `ensureDingTalkH5Session` 的 `reloginStorageKey` 相同(否则刚记下的踢出时间会让免登立刻被防循环拒绝)。 */
  storageKey: string;
  /** 宿主的踢出钩子(如 `clearToken()`),在库的 `resetDingTalkH5Session()` 之后调用;不会替换 reset。 */
  onEject?: () => void;
}

/**
 * 给身份门的踢出配置(`loginHref` + `onEject`):钉钉内第一次 401 回免登页,窗口内再次 401 说明免登换来的令牌
 * 仍被拒,改去账号登录,避免无限循环。钉钉外一律账号登录。
 */
export function dingTalkH5EjectOptions(config: DingTalkH5EjectConfig): { loginHref: (next: string) => string; onEject: () => void } {
  const onEject = () => {
    resetDingTalkH5Session();
    config.onEject?.();
  };
  if (!(config.isInDingTalk ?? isInDingTalk)()) return { loginHref: config.accountLoginHref, onEject };
  const guardMs = config.reloginGuardMs ?? 30_000;
  return {
    onEject,
    loginHref: (next) => {
      if (withinWindow(config.storageKey, guardMs)) return config.accountLoginHref(next);
      writeStamp(config.storageKey);
      return config.h5LoginHref(next);
    },
  };
}
