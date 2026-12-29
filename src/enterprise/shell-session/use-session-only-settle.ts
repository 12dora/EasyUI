"use client";

import { useCallback, useEffect, useRef } from "react";
import type { ShellIdentityStore } from "./identity-store";
import { withSettledSession } from "./reconcile";
import type { EnterpriseShellSessionIdentity, EnterpriseShellSessionSettled } from "./types";

interface SessionOnlySettleParams<I extends EnterpriseShellSessionIdentity> {
  loadSession?: () => Promise<EnterpriseShellSessionSettled>;
  store: ShellIdentityStore<I>;
  locale: string;
  applyIdentity: (fresh: I, sessionSettled?: boolean) => void;
  /** `/auth/session` 已落定(答复、失败都算);`accountId` 是发起时的账号(首屏即种子账号)。 */
  onSettled: (accountId: string | null) => void;
  /** `/auth/session` 被拒绝:放开等待,不把缺省偏好当作已确认。 */
  onUnreachable: (accountId: string | null) => void;
}

/**
 * 首屏跳过 `/auth/me`(服务端刚确认过身份)时单独补齐 `/auth/session`。
 * 答复只补进发起时的那个账号、语言与会话纪元:中途换了人、换了语言或登出就丢弃。没有 `loadSession` 时返回 undefined。
 */
export function useSessionOnlySettle<I extends EnterpriseShellSessionIdentity>(params: SessionOnlySettleParams<I>): (() => void) | undefined {
  const latest = useRef(params);
  useEffect(() => { latest.current = params; });
  const settle = useCallback(() => {
    const { loadSession, store, locale } = latest.current;
    if (!loadSession) return;
    const accountId = store.read(locale)?.accountId ?? null;
    const epoch = store.epoch();
    // 答复与失败同一道检查:登出后再登录,迟到的落定不能记到新会话名下。
    const stillCurrent = () => {
      const current = latest.current;
      const identity = current.store.read(locale);
      return current.locale === locale && current.store.epoch() === epoch && identity !== null && identity.accountId === accountId ? identity : null;
    };
    loadSession().then((settled) => {
      const identity = stillCurrent();
      if (!identity) return;
      latest.current.onSettled(accountId);
      latest.current.applyIdentity(withSettledSession(identity, settled), true);
    }, () => {
      if (stillCurrent()) latest.current.onUnreachable(accountId);
    });
  }, []);
  return params.loadSession ? settle : undefined;
}
