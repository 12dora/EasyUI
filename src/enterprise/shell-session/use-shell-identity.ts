"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { mergeLabels, uiLocaleOf } from "../../label-locale";
import { useEasyRouter } from "../../router";
import { localeHref } from "../../url/locale-href";
import type { EnterpriseIdentityLabels } from "../identity-label";
import type { ShellIdentityStore } from "./identity-store";
import { SHELL_IDENTITY_RECHECK_INTERVAL_MS, SHELL_IDLE_TIMEOUT_MS } from "./load-order";
import { reconcileShellIdentity, sameShellIdentity } from "./reconcile";
import { SHELL_SESSION_LABEL_CATALOG, type EnterpriseShellSessionLabels } from "./session-labels";
import { defaultShellLoginHref, ENTERPRISE_PASSWORD_PATH, forcedPasswordRedirect, shouldReloadForCredentialChange } from "./session-rules";
import type { EnterpriseShellEjectReason, EnterpriseShellInitialIdentity, EnterpriseShellSessionAdapter, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions } from "./types";
import { useIdentityLoader } from "./use-identity-loader";
import { useLoadFailurePolicy, type LoadFailurePolicy, type ShellUnavailableMark } from "./use-load-failure";
import type { EnterpriseShellPublicZoneBlock } from "./use-public-zone-failure";
import { useSessionOnlySettle } from "./use-session-only-settle";
import { useUnavailableAutoRetry } from "./use-unavailable-retry";

/**
 * 冷启动不可达:屏幕上没有身份(首次打开、快照过期、换到没有快照的语言),认证服务又连不上
 * (网络 / 5xx / 超时 —— 未被 `isAuthError` 判为凭据失效的一切)。凭据照留、不踢出;外壳画
 * `EnterpriseShellUnavailable` 整页(或自己的同类画面)等重试,后台复查照常按节流 / 回到窗口重试。
 */
export interface EnterpriseShellUnavailableState {
  /** 最近一次失败的原因(日志 / 上报用;界面不必展示)。 */
  cause: unknown;
  /**
   * 立即重取身份(即 `refreshIdentity`),在这次重取落定时 resolve:成功按首次加载继续,401 照常踢出,仍不可达则停在本态。
   * 本态期间会话另会在 `online` 与退避定时器(5 → 10 → 20 → 40 → 60 秒封顶)上自动重试,宿主不必自己轮询。
   */
  retry: () => Promise<void>;
}

export interface EnterpriseShellIdentityState<I> {
  /** 身份未知时、以及强制改密门拦着时为 null(调用方继续画骨架;`unavailable` 非 null 时画「连不上服务器」整页)。 */
  identity: I | null;
  /** `/auth/session` 仍在途。身份已可用,只有零授权引导页要等它。 */
  permissionUrlPending: boolean;
  /** 显式重取(引导页的「重试」),总是立即发出;在这次重取落定时 resolve。 */
  refreshIdentity: () => Promise<void>;
  /** 冷启动不可达(此时 `identity` 必为 null);否则 null。见 `EnterpriseShellUnavailableState`。 */
  unavailable: EnterpriseShellUnavailableState | null;
  /**
   * 外网拒绝(会话选项 `publicZone` 开启时;此时 `identity` 为 null,身份门画外网状态页);否则 null。
   * 下一次成功加载(回到窗口 / 导航复查、`refreshIdentity`)时收起。没开启外网模式的会话恒为 null。
   */
  publicZone?: EnterpriseShellPublicZoneBlock | null;
}

export interface EnterpriseShellIdentityParams<U, I extends EnterpriseShellSessionIdentity = EnterpriseShellSessionIdentity> {
  locale: string;
  pathname: string;
  /** `/auth/me` 既无姓名也无邮箱时的品牌兜底名。 */
  fallbackName: string;
  identityLabels: EnterpriseIdentityLabels;
  /** 覆盖本次挂载的登录页地址(如钉钉 H5 指向自己的静默登录落地页);缺省用会话选项。`next` 同会话选项:路径 + 查询串,不含 hash。 */
  loginHref?: (next: string) => string;
  /** 覆盖本次挂载的踢出前钩子;缺省用会话选项。 */
  onEject?: (context: { reason: EnterpriseShellEjectReason }) => void;
  /**
   * 覆盖本次挂载的凭据失效接手(如要用到组件状态的静默 IdP 复查);缺省用会话选项。每次失效时现读,
   * 换了函数不必重挂;语义同 `EnterpriseShellSessionOptions.onAuthFailure`。
   */
  onAuthFailure?: EnterpriseShellSessionOptions["onAuthFailure"];
  /** 覆盖本次挂载的「认证服务不可达」回调(如按界面语言提示);缺省用会话选项。 */
  onTransportError?: EnterpriseShellSessionOptions["onTransportError"];
  /** 覆盖本次挂载的「不可达后恢复」回调;缺省用会话选项。 */
  onTransportRecovered?: EnterpriseShellSessionOptions["onTransportRecovered"];
  /** 一次性的 `/auth/me` 预取答复;首轮加载用它而不再请求。 */
  takePrefetchedUser?: () => U | null;
  /**
   * 服务端预取的身份:SSR 与水合首帧直接按它画(不再是骨架屏),挂载后写入快照;
   * `validatedAt` 在 `revalidateAfterMs` 之内时首屏不再重取。只在首次挂载时读取。
   */
  initialIdentity?: EnterpriseShellInitialIdentity<I> | null;
  /** 本次挂载的会话提示文案(逐键,优先于会话选项的 `labels`);缺省按 `locale` 取 `SHELL_SESSION_LABEL_CATALOG`。 */
  labels?: Partial<EnterpriseShellSessionLabels>;
}

interface SessionWiring<I extends EnterpriseShellSessionIdentity, U> {
  adapter: EnterpriseShellSessionAdapter<I, U>;
  options: EnterpriseShellSessionOptions;
  store: ShellIdentityStore<I>;
  /** 登记宿主主动登出(`session.signOut`)的踢出入口;返回注销函数。 */
  subscribeSignOut: (target: (reason: EnterpriseShellEjectReason) => void) => () => void;
}

/**
 * 快照外部存储 + 对账写入:与已画内容等价时什么也不做(例行复查不重画整棵树),只恢复上报归属。
 *
 * 服务端预取的身份是 `useSyncExternalStore` 的服务端快照,SSR 与水合首帧按它画,不会水合不匹配;
 * 挂载后写进存储之前它也盖过本标签页的旧快照(服务端刚确认的比快照新)。种子是权威:本标签页快照是另一个人
 * 留下的时,首个客户端快照之前就静默丢掉(`store.forget`),挂载时的写入因此是首次写入,不会按「换账号」重置。
 *
 * 渲染期按当前身份跑「身份就绪绑定」(`store.bindIdentity`,每个账号每个会话代数一次),先于子组件渲染。
 */
function useCachedIdentity<I extends EnterpriseShellSessionIdentity>(store: ShellIdentityStore<I>, locale: string, seed: EnterpriseShellInitialIdentity<I> | null) {
  const seeded = useRef(seed === null);
  const seedIdentity = seed?.identity ?? null;
  useState(() => {
    const cached = seedIdentity ? store.read(locale) : null;
    if (cached && seedIdentity && cached.accountId !== seedIdentity.accountId) store.forget();
    return null;
  });
  const identity = useSyncExternalStore(store.subscribe, () => (seeded.current ? store.read(locale) : seedIdentity), () => seedIdentity);
  if (identity) store.bindIdentity(identity);
  const applyIdentity = useCallback((fresh: I, sessionSettled = false) => {
    const current = store.read(locale);
    const next = reconcileShellIdentity(current, fresh, sessionSettled);
    if (current && sameShellIdentity(current, next)) { store.confirmSession(); return; }
    store.write(locale, next);
  }, [locale, store]);
  return { identity, applyIdentity, seeded };
}

/** 挂载时把服务端预取的身份写进存储;旧快照若是另一个人已在首帧前丢弃(见 `useCachedIdentity`),这里是首次写入。 */
function useSeedIdentity<I extends EnterpriseShellSessionIdentity>(seed: EnterpriseShellInitialIdentity<I> | null, seeded: { current: boolean }, accept: (fresh: I) => void): void {
  useEffect(() => {
    if (!seed || seeded.current) return;
    // 先翻标记再写:写入会通知订阅者,重画时要读到存储里的那份。
    seeded.current = true;
    accept(seed.identity);
  }, [seed, seeded, accept]);
}

/** 显式刷新的 Promise 链:并发调用串到同一次落定上。 */
function useRefreshLatch() {
  const [refreshTick, setRefreshTick] = useState(0);
  const pending = useRef<(() => void) | null>(null);
  const refreshIdentity = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
    return new Promise<void>((resolve) => {
      const previous = pending.current;
      pending.current = () => { previous?.(); resolve(); };
    });
  }, []);
  const settleRefresh = useCallback(() => {
    const done = pending.current;
    pending.current = null;
    done?.();
  }, []);
  return { refreshTick, refreshIdentity, settleRefresh };
}

/** 踢回登录页:一次会话只踢一次;拿到可用身份时解除闩锁。 */
function useEject<I extends EnterpriseShellSessionIdentity, U>(wiring: SessionWiring<I, U>, params: EnterpriseShellIdentityParams<U, I>) {
  const { navigate } = useEasyRouter();
  const latest = useRef({ params, navigate });
  useEffect(() => { latest.current = { params, navigate }; });
  const ejected = useRef(false);
  const eject = useCallback((reason: EnterpriseShellEjectReason) => {
    if (ejected.current) return;
    ejected.current = true;
    const { params: current, navigate: go } = latest.current;
    const { options, store, adapter } = wiring;
    (current.onEject ?? options.onEject)?.({ reason });
    // 显式结束会话:快照随凭据一起走。
    store.clear();
    adapter.endLocalSession();
    // 回来时带上查询串(筛选、分页);不带 hash —— OIDC 回调把令牌放在 fragment 里。
    const next = `${current.pathname}${typeof window === "undefined" ? "" : window.location.search}`;
    const href = current.loginHref ? current.loginHref(next) : (options.loginHref ?? defaultShellLoginHref)({ locale: current.locale, next });
    go(href, { replace: true });
  }, [wiring]);
  const release = useCallback(() => { ejected.current = false; }, []);
  return { eject, release };
}

function useWindowEvent(name: string | undefined, handler: (event: Event) => void): void {
  const latest = useRef(handler);
  useEffect(() => { latest.current = handler; });
  useEffect(() => {
    if (!name) return undefined;
    const listener = (event: Event) => latest.current(event);
    window.addEventListener(name, listener);
    return () => window.removeEventListener(name, listener);
  }, [name]);
}

/** 浏览器里用布局 effect(先于所有子组件的 effect 生效),服务端退回 `useEffect` 免告警。 */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * 平台层 401 → 凭据失效分流(可被 `onAuthFailure` 接手);宿主 `session.signOut` → 直接踢出(不问 `onAuthFailure`);
 * 别的标签页改了凭据 → 清快照整页重载,让 `/auth/me` 回答现在是谁。
 */
function useSessionEvents<I extends EnterpriseShellSessionIdentity, U>(wiring: SessionWiring<I, U>, failure: Pick<LoadFailurePolicy, "onAuthFailure" | "signOut">): void {
  const { options, store, subscribeSignOut } = wiring;
  const { onAuthFailure, signOut } = failure;
  // 布局阶段登记:子页面在自己的挂载 effect 里调 `session.signOut()` 时外壳已接上,走完整踢出而不是「没挂」分支。
  useIsomorphicLayoutEffect(() => subscribeSignOut(signOut), [subscribeSignOut, signOut]);
  useWindowEvent(options.authInvalidatedEvent, (event) => onAuthFailure(event));
  useWindowEvent(options.credentialStorageKey ? "storage" : undefined, (event) => {
    const key = options.credentialStorageKey;
    if (!key || !shouldReloadForCredentialChange(event as StorageEvent, key, options.credentialChange ?? "any")) return;
    store.clear();
    window.location.reload();
  });
}

/** 强制改密:在改密页之外扣下身份(调用方继续画骨架)并跳过去。判定只读已有身份,不等后台复查。 */
function useForcedPassword<I extends EnterpriseShellSessionIdentity>(identity: I | null, locale: string, pathname: string, passwordPath: string): boolean {
  const { navigate } = useEasyRouter();
  const target = localeHref(locale, passwordPath);
  const redirect = forcedPasswordRedirect(identity, pathname, target);
  useEffect(() => { if (redirect) navigate(redirect, { replace: true }); }, [redirect, navigate]);
  return redirect !== null;
}

/**
 * `permissionUrlPending` 按账号:当前账号在当前会话代数里的 `/auth/session` 落定(或 `/auth/me` 失败)之前为 true。
 * 原地换账号回到 true 直到新账号落定;同一账号复查保持 false;换账号与会话清空使代数递增,旧的落定记录作废。
 * 落定记录在身份存储里(账户偏好 Provider 读同一份判定个人外观是否已确认)。
 */
function usePermissionUrlPending<I extends EnterpriseShellSessionIdentity>(store: ShellIdentityStore<I>, locale: string, accountId: string | null) {
  const settled = useSyncExternalStore(store.subscribe, () => store.sessionSettled(accountId), () => false);
  const markFailed = useCallback(() => store.markSessionUnreachable(store.read(locale)?.accountId ?? null), [store, locale]);
  return { pending: !settled, markSettled: store.markSessionSettled, markUnreachable: store.markSessionUnreachable, markFailed };
}

/**
 * 冷启动不可达只在同一语言、且屏幕上仍没有身份时成立;换到有快照的语言或身份落地即消失。
 * 成立期间按 `online` 与退避定时器自动发例行复查(见 `useUnavailableAutoRetry`)。
 */
function useUnavailableView(mark: ShellUnavailableMark | null, locale: string, hasIdentity: boolean, retry: () => Promise<void>, recheckRef: { current: () => void }): EnterpriseShellUnavailableState | null {
  const active = mark !== null && mark.locale === locale && !hasIdentity;
  const cause = active ? mark.cause : null;
  const autoRetry = useCallback(() => recheckRef.current(), [recheckRef]);
  useUnavailableAutoRetry(mark, active, autoRetry);
  return useMemo(() => (active ? { cause, retry } : null), [active, cause, retry]);
}

/** 由 `createEnterpriseShellSession` 绑定 adapter / 选项 / 存储后交给宿主。 */
export function createUseShellIdentity<I extends EnterpriseShellSessionIdentity, U>(wiring: SessionWiring<I, U>) {
  const { adapter, options, store } = wiring;
  const recheckIntervalMs = options.recheckIntervalMs ?? SHELL_IDENTITY_RECHECK_INTERVAL_MS;
  return function useShellIdentity(params: EnterpriseShellIdentityParams<U, I>): EnterpriseShellIdentityState<I> {
    const { locale, pathname } = params;
    const [seed] = useState(() => params.initialIdentity ?? null);
    const { identity, applyIdentity, seeded } = useCachedIdentity(store, locale, seed);
    const { pending: permissionUrlPending, markSettled, markUnreachable, markFailed } = usePermissionUrlPending(store, locale, identity?.accountId ?? null);
    const { refreshTick, refreshIdentity, settleRefresh } = useRefreshLatch();
    const { eject, release } = useEject(wiring, params);
    // 失败策略先于加载器创建,复查经 ref 转接到加载器。
    const recheckRef = useRef<() => void>(() => undefined);
    const unreachableNotice = mergeLabels(mergeLabels(SHELL_SESSION_LABEL_CATALOG[uiLocaleOf(locale)], options.labels), params.labels).serverUnreachable;
    const failure = useLoadFailurePolicy({ options, hooks: params, store, locale, unreachableNotice, eject, recheck: () => recheckRef.current() });
    const { onLoadSucceeded } = failure;
    const acceptIdentity = useCallback((fresh: I, sessionSettled?: boolean) => { release(); onLoadSucceeded(); applyIdentity(fresh, sessionSettled); }, [applyIdentity, release, onLoadSucceeded]);
    useSeedIdentity(seed, seeded, acceptIdentity);
    const settleSessionOnly = useSessionOnlySettle({ loadSession: adapter.loadSession, store, locale, applyIdentity: acceptIdentity, onSettled: markSettled, onUnreachable: markUnreachable });
    const { recheck } = useIdentityLoader<I, U>({
      locale, pathname, refreshTick,
      fallbackName: params.fallbackName,
      identityLabels: params.identityLabels,
      takePrefetchedUser: params.takePrefetchedUser,
      load: adapter.loadIdentity,
      hasSnapshot: () => store.read(locale) !== null,
      beforeLoad: options.beforeLoad,
      applyIdentity: acceptIdentity,
      onSessionSettled: markSettled,
      onSessionUnreachable: markUnreachable,
      onFailure: (cause) => { markFailed(); failure.onLoadFailure(cause); },
      onRefreshSettled: settleRefresh,
      recheckIntervalMs,
      recheckOnFocus: options.recheckOnFocus ?? true,
      idleTimeoutMs: options.idleTimeoutMs ?? SHELL_IDLE_TIMEOUT_MS,
      authInvalidatedEvent: options.authInvalidatedEvent,
      initialValidatedAt: seed?.validatedAt ?? null,
      revalidateAfterMs: options.revalidateAfterMs ?? recheckIntervalMs,
      settleSessionOnly,
      sessionEpoch: store.epoch,
    });
    useEffect(() => { recheckRef.current = recheck; }, [recheck]);
    useSessionEvents(wiring, failure);
    const unavailable = useUnavailableView(failure.unavailable, locale, identity !== null, refreshIdentity, recheckRef);
    const blocked = useForcedPassword(identity, locale, pathname, options.passwordPath ?? ENTERPRISE_PASSWORD_PATH);
    const publicZone = failure.publicZone;
    return { identity: gatedIdentity(identity, blocked, publicZone), permissionUrlPending, refreshIdentity, unavailable, publicZone };
  };
}

/** 强制改密或外网拒绝时不交出身份(身份门改画对应页面)。 */
function gatedIdentity<I>(identity: I | null, blocked: boolean, publicZone: EnterpriseShellPublicZoneBlock | null | undefined): I | null {
  return blocked || publicZone ? null : identity;
}
