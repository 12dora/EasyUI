"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast, toastBus } from "../../toast";
import type { ShellIdentityStore } from "./identity-store";
import { defaultIsShellAuthError } from "./session-rules";
import type { EnterpriseShellEjectReason, EnterpriseShellFailureHooks, EnterpriseShellSessionIdentity, EnterpriseShellSessionOptions } from "./types";
import { usePublicZoneFailure, type EnterpriseShellPublicZoneBlock } from "./use-public-zone-failure";

export interface LoadFailurePolicy {
  /** 身份加载失败:按凭据失效 / 服务不可达分流。 */
  onLoadFailure: (cause: unknown) => void;
  /** 凭据失效(401 或平台失效事件):先问 `onAuthFailure`,没接手才踢出。 */
  onAuthFailure: (cause: unknown) => void;
  /** 一次身份加载成功:若之前不可达(保留了身份或冷启动不可达),收起提示 / 整页并通知宿主已恢复。 */
  onLoadSucceeded: () => void;
  /** 宿主主动登出(`session.signOut`):直接踢出,不问 `onAuthFailure`;在途的接手结论作废,直到下一次成功加载。 */
  signOut: (reason: EnterpriseShellEjectReason) => void;
  /** 冷启动不可达(没有身份可保留,凭据照留):发生时的界面语言与原因;成功加载或踢出时清掉。 */
  unavailable: ShellUnavailableMark | null;
  /** 外网拒绝(会话选项 `publicZone` 开启时);下一次成功加载时清掉。 */
  publicZone: EnterpriseShellPublicZoneBlock | null;
}

/** 冷启动不可达的记录:快照按语言分份,只在同一语言上算数。 */
export interface ShellUnavailableMark {
  locale: string;
  cause: unknown;
}

interface LoadFailureWiring<I extends EnterpriseShellSessionIdentity> {
  options: EnterpriseShellSessionOptions;
  /** 本次挂载的失败钩子(`useShellIdentity` 的同名参数):逐个优先于会话选项,每次失败时现读。 */
  hooks: EnterpriseShellFailureHooks;
  store: ShellIdentityStore<I>;
  locale: string;
  /** 保留身份时的常驻提示(已按界面语言与 `labels` 解析);`""` 不提示。 */
  unreachableNotice: string;
  eject: (reason: EnterpriseShellEjectReason) => void;
  /** 立即发一次例行身份加载(宿主接手凭据失效之后用来确认结果)。 */
  recheck: () => void;
}

/** 不可达提示的固定 toast id:不可达期间只有一张,恢复时按 id 收起。 */
export const SHELL_UNREACHABLE_TOAST_ID = "shell-session-unreachable";

/** 失败钩子按调用时解析:本次挂载给了就用它,否则退回创建会话时的选项。 */
function failureHook<K extends keyof EnterpriseShellFailureHooks>(wiring: { options: EnterpriseShellSessionOptions; hooks: EnterpriseShellFailureHooks }, key: K): EnterpriseShellFailureHooks[K] {
  return wiring.hooks[key] ?? wiring.options[key];
}

/** 不可达提示还在(可见或排队);用户手动关掉之后不再补出,直到下一轮不可达。 */
function noticeShowing(): boolean {
  const mine = (item: { id: string }) => item.id === SHELL_UNREACHABLE_TOAST_ID;
  return toastBus.getSnapshot().some(mine) || toastBus.getQueueSnapshot().some(mine);
}

/**
 * 不可达的两种落点:屏幕上有身份 → 保留并常驻一条提示(`keep`);没有身份可保留 → 记下冷启动不可达(`markCold`),
 * 外壳画「连不上服务器」整页,凭据不动。`recover` 收尾两者,返回之前是否处于不可达。
 */
function useTransportDown(unreachableNotice: string) {
  const kept = useRef(false);
  const cold = useRef(false);
  const [unavailable, setUnavailable] = useState<ShellUnavailableMark | null>(null);
  // 卸载(如客户端跳到外壳之外)时不留一张没人收的常驻提示;保留标记不动,StrictMode 重挂后恢复照常通知宿主。
  useEffect(() => () => { if (kept.current) toast.dismiss(SHELL_UNREACHABLE_TOAST_ID); }, []);
  // 保留期间界面语言变了:提示仍在(没被用户关掉)就按同 id 换成新文案;新文案为空则收起。
  useEffect(() => {
    if (!kept.current || !noticeShowing()) return;
    if (unreachableNotice) toast.warning(unreachableNotice, { id: SHELL_UNREACHABLE_TOAST_ID, duration: 0 });
    else toast.dismiss(SHELL_UNREACHABLE_TOAST_ID);
  }, [unreachableNotice]);
  const keep = useCallback((notice: string) => {
    cold.current = false;
    setUnavailable(null);
    // 已在提示中的不可达不再弹:同 id 替换也会重置提示的位置与计时。
    if (!kept.current && notice) toast.warning(notice, { id: SHELL_UNREACHABLE_TOAST_ID, duration: 0 });
    kept.current = true;
  }, []);
  const markCold = useCallback((mark: ShellUnavailableMark) => {
    // 换到没有快照的语言:原语言「页面已保留」的提示不再成立,让位给整页。
    if (kept.current) { kept.current = false; toast.dismiss(SHELL_UNREACHABLE_TOAST_ID); }
    cold.current = true;
    setUnavailable(mark);
  }, []);
  // 换了语言:别的语言的记录作废(不清 `cold`,恢复照常通知宿主)。否则换回那个语言时,新加载在途期间会闪出旧的整页。
  const forgetOtherLocales = useCallback((locale: string) => {
    setUnavailable((mark) => (mark && mark.locale !== locale ? null : mark));
  }, []);
  const recover = useCallback((): boolean => {
    const wasDown = kept.current || cold.current;
    if (kept.current) toast.dismiss(SHELL_UNREACHABLE_TOAST_ID);
    kept.current = false;
    cold.current = false;
    setUnavailable(null);
    return wasDown;
  }, []);
  return { unavailable, keep, markCold, recover, forgetOtherLocales };
}

/**
 * 失败分流,没有宿主分支(三个钩子都先取 `useShellIdentity` 的同名参数,再退回会话选项):
 * - 凭据失效 → `onAuthFailure`(如静默 IdP 复查)可以否决这次踢出;在途期间的再次失效并入同一次。
 *   接手之后立即复查一次身份(冷启动没有快照时不能一直停在骨架屏);复查成功前再次失效且又被接手,
 *   说明接手没有生效 —— 不再复查(避免死循环),直接踢出。
 * - 服务不可达(`keepIdentityOnTransportError` 缺省开)→ 屏幕上已有身份时保留,并常驻一条「连不上服务器」提示
 *   (固定 id,不可达期间只出一张;界面语言变了就地换文案;用户关掉后本轮不再弹);恢复、被踢出或外壳卸载时收起。
 *   没有身份可保留(冷启动、快照过期、换到没有快照的语言)时**不踢出、不动凭据**,记下冷启动不可达,
 *   外壳画「连不上服务器」整页等重试。显式 `keepIdentityOnTransportError: false` 时两种情形都踢出(`unavailable`)。
 */
export function useLoadFailurePolicy<I extends EnterpriseShellSessionIdentity>(wiring: LoadFailureWiring<I>): LoadFailurePolicy {
  const latest = useRef(wiring);
  useEffect(() => { latest.current = wiring; });
  const pendingAuth = useRef<Promise<void> | null>(null);
  /** 本轮失效已接手并发出复查,尚未等到成功加载。 */
  const rechecking = useRef(false);
  /** 宿主已主动登出:之后的失效不再问 `onAuthFailure`,在途接手的结论也不再落地。 */
  const signedOut = useRef(false);
  const down = useTransportDown(wiring.unreachableNotice);
  const { keep, markCold, recover, forgetOtherLocales } = down;
  const { locale } = wiring;
  useEffect(() => { forgetOtherLocales(locale); }, [locale, forgetOtherLocales]);

  const eject = useCallback((reason: EnterpriseShellEjectReason) => {
    recover();
    latest.current.eject(reason);
  }, [recover]);

  const publicZone = usePublicZoneFailure({ options: wiring.options, recheck: () => latest.current.recheck(), eject });
  const { handle: handlePublicZone, clear: clearPublicZone } = publicZone;

  const afterHook = useCallback((handled: boolean | void) => {
    if (signedOut.current) return;
    const { recheck } = latest.current;
    if (handled !== true || rechecking.current) { rechecking.current = false; eject("auth"); return; }
    rechecking.current = true;
    recheck();
  }, [eject]);

  const onAuthFailure = useCallback((cause: unknown) => {
    if (handlePublicZone(cause)) return;
    const { store, locale } = latest.current;
    const hook = signedOut.current ? undefined : failureHook(latest.current, "onAuthFailure");
    if (!hook) { eject("auth"); return; }
    if (pendingAuth.current) return;
    const accountId = store.read(locale)?.accountId ?? null;
    // 复查期间快照还留在屏幕上,但错误上报不再归到这个账号名下。
    store.markSessionEnded();
    // 先放开合并闩再处置:复查发出的加载若再次失效,必须能进入下一轮判定。
    pendingAuth.current = Promise.resolve()
      .then(() => hook({ cause, accountId }))
      .then((handled) => { pendingAuth.current = null; afterHook(handled); }, () => { pendingAuth.current = null; afterHook(false); });
  }, [afterHook, eject, handlePublicZone]);

  const onLoadFailure = useCallback((cause: unknown) => {
    if (handlePublicZone(cause)) return;
    const { options, store, locale, unreachableNotice } = latest.current;
    if ((options.isAuthError ?? defaultIsShellAuthError)(cause)) { onAuthFailure(cause); return; }
    // 接手凭据失效后的复查没拿到答复:那一轮判定没有结论,下一次 401 要重新问 `onAuthFailure`,
    // 否则宿主刚续上的令牌会被「接手无效」的判定直接踢掉。
    rechecking.current = false;
    const keepEnabled = options.keepIdentityOnTransportError !== false;
    const hasIdentity = store.read(locale) !== null;
    failureHook(latest.current, "onTransportError")?.({ cause, kept: keepEnabled && hasIdentity });
    if (!keepEnabled) eject("unavailable");
    else if (hasIdentity) keep(unreachableNotice);
    else markCold({ locale, cause });
  }, [onAuthFailure, eject, keep, markCold, handlePublicZone]);

  const onLoadSucceeded = useCallback(() => {
    rechecking.current = false;
    signedOut.current = false;
    clearPublicZone();
    if (recover()) failureHook(latest.current, "onTransportRecovered")?.();
  }, [recover, clearPublicZone]);

  const signOut = useCallback((reason: EnterpriseShellEjectReason) => {
    signedOut.current = true;
    rechecking.current = false;
    eject(reason);
  }, [eject]);

  return { onLoadFailure, onAuthFailure, onLoadSucceeded, signOut, unavailable: down.unavailable, publicZone: publicZone.block };
}
