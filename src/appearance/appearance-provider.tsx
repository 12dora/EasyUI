"use client";

/**
 * 外观运行时:把「全站 × 个人」解析成生效外观,写到 `<html>` 的 `data-theme` / `data-accent` /
 * `data-color-scheme`(+ CSS `color-scheme`),同时写免闪 cookie,模式为「跟随系统」时跟着系统切换。
 *
 * 可以嵌套:根部(`EasyUIProvider appearance`)给全站缺省,外壳的 `AccountPreferenceProvider` 再挂一层带上
 * 个人偏好与最新的全站设置。只有最外层真正写 DOM,里层把自己的生效值「认领」给它(最后认领的生效,卸载时交还),
 * 所以两层的布局 effect 不会互相覆盖。属性不做清理:卸载时抹掉反而会在路由切换的瞬间闪回缺省。
 *
 * 「外观未知」= 全站外观未知(通用设置还没到,`site` 为 `undefined`)或个人偏好未知(`userPending`,会话还没落定):
 * 不写 DOM、不写 cookie —— 首屏引导脚本已经按 cookie 画好了,这时按缺省去写只会闪一下再被改回来。
 * 期间 `useAppearance().resolved` 取 cookie 里的值(服务端取缺省),antd / 图表与页面一致;嵌套时里层「占位」,
 * 外层也不写(占位不带外观值,只是不让外层的缺省盖过 cookie)。
 */

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import {
  PREFERS_DARK_QUERY,
  applyAppearance,
  formatAppearanceCookie,
  parseAppearanceCookie,
  prefersDarkColorScheme,
  resolveAppearance,
  resolveColorScheme,
  writeAppearanceCookie,
} from "./resolve";
import { useUserPreference } from "./appearance-optimistic";
import { DEFAULT_SITE_APPEARANCE, DEFAULT_USER_APPEARANCE, type AppearanceSettings, type ResolvedAppearance, type SiteAppearanceSettings, type UserAppearancePreference } from "./types";

export interface AppearanceState {
  /** 全站外观;`undefined` = 还不知道(通用设置未到),此时 `resolved` 取免闪 cookie 的值,也不写 DOM / cookie。 */
  site: SiteAppearanceSettings | undefined;
  /** 个人偏好(没有个人偏好时三项都是 `"site"`)。 */
  user: UserAppearancePreference;
  /** 生效外观(`colorScheme` 已按系统解析)。 */
  resolved: ResolvedAppearance;
  /** 管理员锁定了全站外观:个人偏好不生效,`setUser` 不做事。 */
  locked: boolean;
  /** 改个人偏好(只送改动的键);锁定时忽略。 */
  setUser: (patch: Partial<UserAppearancePreference>) => void;
  /** 个人偏好写回在途。 */
  saving: boolean;
}

export interface AppearanceProviderProps {
  /**
   * 全站外观。
   * - 对象:已知。
   * - `null`:已知「没有单独的全站外观」(如老后端的通用设置不带外观字段)→ 沿用外层已知的全站外观,否则缺省。
   * - `undefined`(不给):沿用外层;最外层不给 = 还不知道 —— 不写 DOM / cookie,`resolved` 取 cookie 的值。
   */
  site?: SiteAppearanceSettings | null;
  /**
   * 个人偏好还没读到(如新标签页里 `/auth/session` 未落定,身份里的三项只是缺省):按「外观未知」处理 ——
   * 不写 DOM / cookie、`resolved` 取 cookie,也不让外层写。落定后传 false(缺省)才按「全站 × 个人」生效。
   */
  userPending?: boolean;
  /** 个人偏好;不给则三项跟随全站。给了即受控:界面先乐观显示,宿主经 `onUserChange` 写回后再传新值。 */
  user?: Partial<UserAppearancePreference> | null;
  /** 个人偏好改动(只含改动的键)。返回 Promise 时期间 `saving` 为真,reject 则撤回乐观值。 */
  onUserChange?: (patch: Partial<UserAppearancePreference>) => void | Promise<unknown>;
  /** 宿主自己管写回状态时传入(优先于内部跟踪)。 */
  saving?: boolean;
  children: ReactNode;
}

/** 认领生效外观的一方(最外层 Provider 维护认领表);`null` = 占位:外观未知,但外层也不许写。 */
interface AppearanceClaims {
  claim: (owner: object, settings: AppearanceSettings | null) => void;
  release: (owner: object) => void;
}

interface AppearanceContextValue {
  state: AppearanceState;
  claims: AppearanceClaims;
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function subscribePrefersDark(listener: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(PREFERS_DARK_QUERY);
  // 老 Safari(< 14)的 MediaQueryList 只有 addListener / removeListener。
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }
  query.addListener?.(listener);
  return () => query.removeListener?.(listener);
}

/** 系统是否偏好深色(服务端与水合首帧按浅色,随后跟随系统变化)。 */
function usePrefersDark(): boolean {
  return useSyncExternalStore(subscribePrefersDark, prefersDarkColorScheme, () => false);
}

/** 写 DOM + cookie;`system` 在写入时现读系统偏好(不等渲染),cookie 只在变化时重写。 */
function createCommitter() {
  let lastCookie: string | null = null;
  return (settings: AppearanceSettings) => {
    if (typeof document === "undefined") return;
    const colorScheme = resolveColorScheme(settings.colorScheme, prefersDarkColorScheme());
    applyAppearance(document.documentElement, { theme: settings.theme, accent: settings.accent, colorScheme });
    const cookie = formatAppearanceCookie({ theme: settings.theme, accent: settings.accent, colorSchemeSetting: settings.colorScheme });
    if (cookie === lastCookie) return;
    lastCookie = cookie;
    writeAppearanceCookie(cookie);
  };
}

/** 最后一次认领的值;没有任何认领为 `undefined`(与「占位」的 `null` 区分)。 */
function lastClaim(claims: Map<object, AppearanceSettings | null>): AppearanceSettings | null | undefined {
  let active: AppearanceSettings | null | undefined;
  for (const settings of claims.values()) active = settings;
  return active;
}

/**
 * 最外层:维护认领表,把生效的那一份写进 DOM;生效模式为 `system` 时监听系统切换。
 * `own` 为 null(外观未知)且没有里层认领时什么也不写;里层占位(认领 null)时同样什么也不写。
 */
function useRootClaims(own: AppearanceSettings | null, isRoot: boolean): AppearanceClaims {
  const claimsRef = useRef(new Map<object, AppearanceSettings | null>());
  const ownRef = useRef(own);
  const commitRef = useRef<ReturnType<typeof createCommitter> | null>(null);
  const [activeScheme, setActiveScheme] = useState(own?.colorScheme ?? null);
  const flush = useCallback(() => {
    const claimed = lastClaim(claimsRef.current);
    const active = claimed === undefined ? ownRef.current : claimed;
    setActiveScheme(active ? active.colorScheme : null);
    if (!active) return;
    commitRef.current ??= createCommitter();
    commitRef.current(active);
  }, []);
  const claims = useMemo<AppearanceClaims>(() => ({
    claim: (owner, settings) => { claimsRef.current.delete(owner); claimsRef.current.set(owner, settings); flush(); },
    release: (owner) => { if (claimsRef.current.delete(owner)) flush(); },
  }), [flush]);
  useIsomorphicLayoutEffect(() => {
    if (!isRoot) return;
    ownRef.current = own;
    flush();
  }, [isRoot, own, flush]);
  useEffect(() => {
    if (!isRoot || activeScheme !== "system") return;
    return subscribePrefersDark(flush);
  }, [isRoot, activeScheme, flush]);
  return claims;
}

/**
 * 里层:把自己的生效外观认领给最外层;外观未知(`own` 为 null)时认领「占位」,让外层也不写;卸载时交还。
 * `own` 须是按三项取值记忆过的稳定引用(见 `useOwnSettings`)。
 */
function useForwardClaim(outer: AppearanceClaims | null, own: AppearanceSettings | null): void {
  const [owner] = useState(() => ({}));
  useIsomorphicLayoutEffect(() => {
    if (outer) outer.claim(owner, own);
  }, [outer, owner, own]);
  useIsomorphicLayoutEffect(() => () => outer?.release(owner), [outer, owner]);
}

/** 对象 = 已知;`null` = 已知「没有单独的全站外观」(沿用外层已知值,否则缺省);`undefined` = 沿用外层,最外层即未知。 */
function siteOf(own: SiteAppearanceSettings | null | undefined, outer: AppearanceContextValue | null): SiteAppearanceSettings | undefined {
  if (own) return own;
  if (own === null) return outer?.state.site ?? DEFAULT_SITE_APPEARANCE;
  return outer ? outer.state.site : undefined;
}

const noSubscribe = () => () => undefined;
const readDocumentCookie = () => (typeof document === "undefined" ? "" : document.cookie);
const serverCookie = () => "";

/** 免闪 cookie 里的外观(服务端与水合首帧为 null,随后取浏览器里的 cookie)。只在外观未知时拿来当生效值。 */
function useAppearanceCookie(): AppearanceSettings | null {
  const raw = useSyncExternalStore(noSubscribe, readDocumentCookie, serverCookie);
  return useMemo(() => parseAppearanceCookie(raw), [raw]);
}

function resolveFromCookie(cookie: AppearanceSettings | null, prefersDark: boolean): ResolvedAppearance {
  return resolveAppearance({ ...DEFAULT_SITE_APPEARANCE, ...cookie, locked: true }, null, prefersDark);
}

/** 要写进 DOM 的那一份(外观未知时为 null);按三项取值记忆,引用稳定。 */
function useOwnSettings(resolved: ResolvedAppearance, known: boolean): AppearanceSettings | null {
  const { theme, accent, colorSchemeSetting } = resolved;
  return useMemo(() => (known ? { theme, accent, colorScheme: colorSchemeSetting } : null), [known, theme, accent, colorSchemeSetting]);
}

/** 挂一次即可(`EasyUIProvider` 的 `appearance` 属性会替你挂);外壳的 `AccountPreferenceProvider` 自带一层。 */
export function AppearanceProvider(props: AppearanceProviderProps) {
  const outer = useContext(AppearanceContext);
  const site = siteOf(props.site, outer);
  const locked = site?.locked ?? false;
  const { user, setUser, saving } = useUserPreference(props, locked);
  const prefersDark = usePrefersDark();
  const parsedCookie = useAppearanceCookie();
  // 外观已知 = 全站已知且个人偏好已落定。只在未知时依赖 cookie:已知时自己写 cookie 不该让生效值重算。
  const known = site !== undefined && !props.userPending;
  const cookie = known ? null : parsedCookie;
  const resolved = useMemo(
    () => (site && known ? resolveAppearance(site, user, prefersDark) : resolveFromCookie(cookie, prefersDark)),
    [site, known, user, prefersDark, cookie],
  );
  const own = useOwnSettings(resolved, known);
  const outerClaims = outer ? outer.claims : null;
  const rootClaims = useRootClaims(own, outerClaims === null);
  useForwardClaim(outerClaims, own);
  const claims = outerClaims ?? rootClaims;
  const value = useMemo<AppearanceContextValue>(
    () => ({ state: { site, user, resolved, locked, setUser, saving }, claims }),
    [site, user, resolved, locked, setUser, saving, claims],
  );
  return <AppearanceContext.Provider value={value}>{props.children}</AppearanceContext.Provider>;
}

const FALLBACK_STATE: AppearanceState = {
  site: DEFAULT_SITE_APPEARANCE,
  user: DEFAULT_USER_APPEARANCE,
  resolved: resolveAppearance(DEFAULT_SITE_APPEARANCE, null),
  locked: false,
  setUser: () => undefined,
  saving: false,
};

/** 当前外观 + 改个人偏好的口;没有 Provider 时返回缺省外观与空实现。 */
export function useAppearance(): AppearanceState {
  return useContext(AppearanceContext)?.state ?? FALLBACK_STATE;
}
