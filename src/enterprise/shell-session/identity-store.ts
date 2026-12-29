/**
 * 本标签页的外壳身份快照(感知加载)+ `useSyncExternalStore` 背后的外部存储。
 *
 * `/auth/me` 答复之前外壳只能画骨架,页面连第一个列表请求都还没发。同一标签页里第二个页面几乎总是
 * 同一个人:先按快照画外壳与页面,再与实时身份对账 —— 同一账号原地更新,换了人整份替换。
 *
 * 快照只驱动像素:授权在服务端判定,过期快照最多多画一个侧栏入口、维持一次对账。它只写 sessionStorage
 * (随标签页消亡),从不写 localStorage —— 身份不能跨标签、跨会话复用。内存副本是当前身份,
 * sessionStorage 只是留给下一次加载的底稿;强制改密的身份只进内存(这道门必须由 `/auth/me` 实时回答)。
 *
 * 本模块不依赖 React,可在单测与非组件代码(错误上报、退出登录)里直接调用。
 */

import { clearAsyncDataCache } from "../../data/async-data-cache";
import { serializeShellIdentity } from "./reconcile";
import type { EnterpriseAccountPreferenceKey, EnterpriseAccountPreferences, EnterpriseShellResetReason, EnterpriseShellSessionIdentity } from "./types";

export interface ShellIdentityStoreOptions<I extends EnterpriseShellSessionIdentity> {
  storageKey: string;
  storageVersion?: number;
  parse: (raw: unknown) => I | null;
  serialize?: (identity: I) => unknown;
  onAccountSwitch?: () => void;
  onSessionCleared?: () => void;
}

export interface ShellIdentityStore<I extends EnterpriseShellSessionIdentity> {
  /** `useSyncExternalStore` 的订阅端。 */
  subscribe: (listener: () => void) => () => void;
  /** 本标签页的身份;缺失、损坏或写于另一种语言(身份行是本地化文案)都返回 null。 */
  read: (locale: string) => I | null;
  /** 装入当前身份并通知订阅者;换了账号时会话代数加一。 */
  write: (locale: string, identity: I) => void;
  /** 会话结束(登出、改密成功、被踢回登录页):下一个人绝不能看到上一个人的外壳。 */
  clear: () => void;
  /** 会话代数:换人或清空时递增,旧的偏好请求据此作废(同一账号重新登录也算)。 */
  generation: () => number;
  /** 最近一次 `read` / `write` 用的界面语言(即 `useShellIdentity` 的 `locale`);还没读写过为 null。只读,供通知提示等取缺省语言。 */
  currentLocale: () => string | null;
  /** 只把完成的那一份偏好补进当前会话,绝不回写请求发出时的旧快照。 */
  patchPreference: (target: { locale: string; accountId: string; generation: number }, key: EnterpriseAccountPreferenceKey, value: EnterpriseAccountPreferences[EnterpriseAccountPreferenceKey]) => void;
  /** 凭据已失效(401)但快照为平滑复查仍留着:这段时间错误上报不再归到这个账号名下。 */
  markSessionEnded: () => void;
  /**
   * 会话纪元:清空(登出 / 被踢出)与凭据失效时递增。在途的身份加载只在纪元未变时落地 ——
   * 登出后迟到的 `/auth/me` 不能把上一个人写回来。
   */
  epoch: () => number;
  /**
   * `/auth/session` 已给出权威答复:该账号的权限申请地址与账户偏好(含个人外观)都算确认。记录按会话代数与界面语言:
   * 换人、`clear`、换语言都使旧记录作废。`accountId` 为 null = 当时屏幕上没有身份。
   */
  markSessionSettled: (accountId: string | null) => void;
  /**
   * `/auth/me` 或 `/auth/session` 没能答复(失败 / 超时):只放开 `permissionUrlPending` 的等待,
   * 身份里的账户偏好仍是未确认的缺省值(个人外观继续沿用 cookie),不当作已知。
   */
  markSessionUnreachable: (accountId: string | null) => void;
  /** 该账号在当前会话代数与语言里是否已落定(权威答复或不可达);随 `subscribe` 通知变化。驱动 `permissionUrlPending`。 */
  sessionSettled: (accountId: string | null) => boolean;
  /**
   * 该账号的账户偏好(含个人外观)是否已确认:本页 `/auth/session` 权威答复过,或身份来自同一标签页里「已确认后」写下的快照。
   * 驱动个人外观是否可写;随 `subscribe` 通知变化。
   */
  preferencesConfirmed: (accountId: string | null) => boolean;
  /** 复查确认身份仍有效时调用,恢复上报归属。 */
  confirmSession: () => void;
  /** 错误上报用的账号 id(只报 id 不报姓名);会话失效后为 null。 */
  reportAccountId: (locale: string) => string | null;
  /**
   * 登记按账号分区的缓存重置(查询缓存、最近记录、已存搜索……):换账号与会话结束时都会调用,
   * 在 `onAccountSwitch` / `onSessionCleared` 之后按登记顺序执行。返回注销函数。
   */
  registerReset: (reset: (reason: EnterpriseShellResetReason) => void) => () => void;
  /**
   * 登记「身份就绪时绑定」(与 `registerReset` 对称):某个账号成为当前身份时(首帧种子 / 快照、登录后、换账号后 ——
   * 换账号时重置登记表已先跑完)按登记顺序调用一次,`useShellIdentity` 在渲染期调用,先于子组件渲染。返回注销函数。
   * 登记时已有绑定的当前身份,立即为它补跑一次。只在浏览器端运行(服务端渲染不调用)。
   */
  registerBind: (bind: (identity: I) => void) => () => void;
  /**
   * 渲染期调用:`identity` 的账号在本会话代数里还没绑定过就跑绑定登记表;同一账号同一代数只跑一次(幂等,
   * StrictMode 重复渲染也只跑一次)。换账号与 `clear` 使代数递增,下一次身份就绪时重新绑定。只在浏览器端运行。
   */
  bindIdentity: (identity: I) => void;
  /**
   * 静默丢弃本标签页快照(内存 + sessionStorage):不调 `onAccountSwitch` / `onSessionCleared`、不跑重置登记表、
   * 不通知订阅者,可在 getSnapshot / 渲染期调用。仅用于「服务端种子是另一个人」时在首帧丢掉旧快照 ——
   * 本页已写入或已绑定过身份时什么也不做并返回 false(那是真实的换人,应走 `write` 的换人重置);`clear()` 之后重新生效。
   */
  forget: () => boolean;
}

/** sessionStorage 在隐私模式 / 禁用存储时会抛错;读写都吞掉 —— 内存副本照常工作,只是不留底稿。 */
function readRaw(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string | null): void {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // 没写进去:内存副本仍可用。
  }
}

function hasWindow(): boolean {
  return typeof window !== "undefined";
}

interface StoreState<I> {
  /** `confirmed`:身份里的账户偏好已确认(见 `ShellIdentityStore.preferencesConfirmed`)。 */
  memory: { locale: string; identity: I; confirmed: boolean } | null;
  generation: number;
  sessionEnded: boolean;
  epoch: number;
  /** 已绑定的身份与当时的会话代数;`clear` 后为 null。 */
  bound: { identity: I; generation: number } | null;
  /** 本页是否写入或绑定过身份(此后 `forget` 不再生效)。 */
  touched: boolean;
  /** `/auth/session` 已落定的账号(记录它们时的会话代数)。 */
  settled: { generation: number; ids: Set<string | null> };
}

interface DecodedSnapshot<I> {
  identity: I;
  /** 写下快照时账户偏好已由 `/auth/session` 确认(信封里的 `s`)。 */
  confirmed: boolean;
}

function decodeSnapshot<I extends EnterpriseShellSessionIdentity>(raw: string, locale: string, version: number, parse: (raw: unknown) => I | null): DecodedSnapshot<I> | null | "corrupt" {
  let record: unknown;
  try {
    record = JSON.parse(raw);
  } catch {
    return "corrupt";
  }
  if (typeof record !== "object" || record === null) return "corrupt";
  const envelope = record as { v?: unknown; locale?: unknown; identity?: unknown; s?: unknown };
  if (envelope.v !== version || envelope.locale !== locale) return null;
  const identity = parse(envelope.identity);
  // 强制改密从不持久化:读回的快照一律视为已放行,这道门由 `/auth/me` 实时回答。
  return identity ? { identity: { ...identity, mustChangePassword: false }, confirmed: envelope.s === true } : "corrupt";
}

/**
 * 回调登记表(重置与绑定共用):逐个执行,一个抛错不拦后面的,也不打断换人 / 清空 / 渲染本身 ——
 * 错误改到微任务里抛出,照样进全局错误上报。执行途中再触发的同一登记表并入本次。
 */
function createCallbackRegistry<T>() {
  type Callback = (value: T) => void;
  const callbacks: Callback[] = [];
  let running = false;
  const run = (value: T) => {
    if (running) return;
    running = true;
    for (const callback of [...callbacks]) {
      try {
        callback(value);
      } catch (cause) {
        queueMicrotask(() => { throw cause; });
      }
    }
    running = false;
  };
  const register = (reset: Callback) => {
    callbacks.push(reset);
    return () => {
      const index = callbacks.indexOf(reset);
      if (index >= 0) callbacks.splice(index, 1);
    };
  };
  return { run, register };
}

/** 身份就绪绑定(每个账号每个会话代数一次)与首帧静默丢弃快照;都可在渲染期调用,不通知订阅者。 */
function createBinding<I extends EnterpriseShellSessionIdentity>(state: StoreState<I>, storageKey: string): Pick<ShellIdentityStore<I>, "registerBind" | "bindIdentity" | "forget"> {
  const binds = createCallbackRegistry<I>();
  // 存储是模块级单例:服务端渲染时所有请求共用,绑定与丢弃只在浏览器端运行,免得宿主回调拿到别的请求的身份。
  const bindIdentity = (identity: I) => {
    if (!hasWindow()) return;
    const bound = state.bound;
    // 同一账号:只记下最新的身份(偏好补写等),供晚登记的绑定补跑时用。
    if (bound && bound.identity.accountId === identity.accountId && bound.generation === state.generation) { bound.identity = identity; return; }
    state.bound = { identity, generation: state.generation };
    state.touched = true;
    binds.run(identity);
  };
  const forget = () => {
    if (!hasWindow() || state.touched) return false;
    state.memory = null;
    writeRaw(storageKey, null);
    return true;
  };
  // 登记晚于当前账号的绑定:立即为已绑定的身份补跑一次(一个抛错不拦登记本身),否则要等到下一次换账号。
  const registerBind = (bind: (identity: I) => void) => {
    const unregister = binds.register(bind);
    const bound = state.bound;
    if (bound && bound.generation === state.generation && hasWindow()) {
      try {
        bind(bound.identity);
      } catch (cause) {
        queueMicrotask(() => { throw cause; });
      }
    }
    return unregister;
  };
  return { registerBind, bindIdentity, forget };
}

type Memory<I> = NonNullable<StoreState<I>["memory"]>;

interface SnapshotCodec<I> {
  storageKey: string;
  version: number;
  parse: (raw: unknown) => I | null;
  serialize: (identity: I) => unknown;
}

/** sessionStorage 快照的读(装入内存副本)与写;不通知订阅者。 */
function createSnapshots<I extends EnterpriseShellSessionIdentity>(state: StoreState<I>, codec: SnapshotCodec<I>) {
  const { storageKey, version, parse, serialize } = codec;
  const load = (locale: string): I | null => {
    if (!hasWindow()) return null;
    if (state.memory?.locale === locale) return state.memory.identity;
    const raw = readRaw(storageKey);
    if (!raw) return null;
    const decoded = decodeSnapshot(raw, locale, version, parse);
    if (decoded === "corrupt") {
      // 在 getSnapshot 里运行,不能 emit(渲染中通知订阅者会让 React 重试);清掉存储即可。
      state.memory = null;
      writeRaw(storageKey, null);
      return null;
    }
    if (decoded) state.memory = { locale, identity: decoded.identity, confirmed: decoded.confirmed };
    return decoded ? decoded.identity : null;
  };
  /** 内存副本落到 sessionStorage(强制改密的身份不落)。 */
  const persist = (memory: Memory<I>) => {
    if (!hasWindow()) return;
    const { locale, identity, confirmed } = memory;
    writeRaw(storageKey, identity.mustChangePassword ? null : JSON.stringify({ v: version, locale, s: confirmed, identity: serialize(identity) }));
  };
  return { load, persist };
}

/** 当前身份是该账号且偏好还没确认时,标为已确认并重写快照;返回是否有变化。 */
function confirmPreferences<I extends EnterpriseShellSessionIdentity>(state: StoreState<I>, accountId: string | null, persist: (memory: Memory<I>) => void): boolean {
  const memory = state.memory;
  if (memory === null || memory.confirmed || memory.identity.accountId !== accountId) return false;
  memory.confirmed = true;
  persist(memory);
  return true;
}

/** `/auth/session` 已落定的账号记录(按会话代数)。 */
function createSettledRecord<I extends EnterpriseShellSessionIdentity>(state: StoreState<I>) {
  /** 记下该账号的会话已落定;返回是否有变化。 */
  const settle = (accountId: string | null): boolean => {
    if (state.settled.generation !== state.generation) state.settled = { generation: state.generation, ids: new Set() };
    if (state.settled.ids.has(accountId)) return false;
    state.settled.ids.add(accountId);
    return true;
  };
  const isSettled = (accountId: string | null): boolean => state.settled.generation === state.generation && state.settled.ids.has(accountId);
  return { settle, isSettled };
}

export function createShellIdentityStore<I extends EnterpriseShellSessionIdentity>(options: ShellIdentityStoreOptions<I>): ShellIdentityStore<I> {
  const { storageKey, storageVersion = 1, parse } = options;
  const serialize = options.serialize ?? serializeShellIdentity;
  const onAccountSwitch = options.onAccountSwitch ?? (() => clearAsyncDataCache());
  const onSessionCleared = options.onSessionCleared ?? (() => clearAsyncDataCache({ refetch: false }));
  const state: StoreState<I> = { memory: null, generation: 0, sessionEnded: false, epoch: 0, bound: null, touched: false, settled: { generation: 0, ids: new Set() } };
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of [...listeners]) listener(); };
  const resets = createCallbackRegistry<EnterpriseShellResetReason>();
  const binding = createBinding<I>(state, storageKey);
  const snapshots = createSnapshots(state, { storageKey, version: storageVersion, parse, serialize });
  const { settle, isSettled } = createSettledRecord(state);
  let lastLocale: string | null = null;

  const read = (locale: string): I | null => {
    lastLocale = locale;
    return snapshots.load(locale);
  };
  const { persist } = snapshots;

  const write = (locale: string, identity: I) => {
    lastLocale = locale;
    const previous = state.memory;
    if (previous && previous.identity.accountId !== identity.accountId) {
      state.generation += 1;
      onAccountSwitch();
      resets.run("account-switch");
    }
    // 同一账号同一语言的写入沿用「偏好已确认」;换语言、换人都要重新等 `/auth/session`。
    const keepConfirmed = previous !== null && previous.locale === locale && previous.identity.accountId === identity.accountId && previous.confirmed;
    if (previous && previous.locale !== locale) state.settled = { generation: state.generation, ids: new Set() };
    state.memory = { locale, identity, confirmed: keepConfirmed };
    state.sessionEnded = false;
    state.touched = true;
    if (!hasWindow()) return;
    persist(state.memory);
    emit();
  };

  const clear = () => {
    state.generation += 1;
    state.epoch += 1;
    state.memory = null;
    state.bound = null;
    // 会话已清空、重置已跑过,不再有任何账号的缓存在用:之后的外来快照可以静默丢弃。
    state.touched = false;
    onSessionCleared();
    resets.run("session-cleared");
    if (hasWindow()) writeRaw(storageKey, null);
    emit();
  };

  return {
    subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    read,
    write,
    clear,
    generation: () => state.generation,
    currentLocale: () => lastLocale,
    patchPreference: (target, key, value) => {
      const memory = state.memory;
      if (target.generation !== state.generation || memory?.locale !== target.locale || memory.identity.accountId !== target.accountId) return;
      write(target.locale, { ...memory.identity, [key]: value });
    },
    markSessionEnded: () => {
      // 失效之前发出的加载带的是旧凭据:一律作废,即使已标记过。
      state.epoch += 1;
      if (state.sessionEnded) return;
      state.sessionEnded = true;
      emit();
    },
    epoch: () => state.epoch,
    markSessionSettled: (accountId) => {
      const confirmed = confirmPreferences(state, accountId, persist);
      if (settle(accountId) || confirmed) emit();
    },
    markSessionUnreachable: (accountId) => { if (settle(accountId)) emit(); },
    sessionSettled: isSettled,
    preferencesConfirmed: (accountId) => state.memory !== null && state.memory.confirmed && state.memory.identity.accountId === accountId,
    confirmSession: () => { if (!state.sessionEnded) return; state.sessionEnded = false; emit(); },
    reportAccountId: (locale) => (state.sessionEnded ? null : read(locale)?.accountId ?? null),
    registerReset: resets.register,
    ...binding,
  };
}
