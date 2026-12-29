"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { UserAvatar } from "../primitives/avatar";

/**
 * 整页「进不去」类页面的共用骨架:无业务权限引导页与应用停用 / 凭据失效页。
 *
 * 两者都是「你确实登进来了(头像 + 姓名),但这里用不了」,都给「重试」与「退出登录」,
 * 回到前台节流复查。差别只在文案与是否给申请入口,所以把身份徽章与复查 / 退出的忙态放这里。
 */

/** 回到前台的复查节流:同一次切标签会同时触发 focus 与 visibilitychange。 */
export const PERMISSION_ONBOARDING_RECHECK_THROTTLE_MS = 10_000;

function noop() {}

export interface EnterprisePermissionOnboardingIdentity {
  displayName: string;
  secondaryLabel?: string | null;
  avatarUrl?: string | null;
}

type RecheckBusy = { rechecking: boolean; loggingOut: boolean };

export interface OnboardingActions {
  rechecking: boolean;
  loggingOut: boolean;
  recheck: () => void;
  logout: () => void;
}

/** 复查 / 退出按钮的忙态与防重入;`recheckOnFocus` 为真时回前台节流复查。 */
export function useOnboardingActions(
  onRecheck: () => Promise<void> | void,
  onLogout: () => void,
  recheckOnFocus: boolean,
): OnboardingActions {
  const [loggingOut, setLoggingOut] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const lastRecheckAtRef = useRef(0);
  const busyRef = useRef<RecheckBusy>({ rechecking: false, loggingOut: false });
  useRecheckOnReturn(onRecheck, recheckOnFocus, lastRecheckAtRef, busyRef);

  const recheck = () => {
    if (busyRef.current.rechecking || busyRef.current.loggingOut) return;
    busyRef.current.rechecking = true;
    setRechecking(true);
    lastRecheckAtRef.current = Date.now();
    void Promise.resolve(onRecheck()).then(noop, noop).finally(() => {
      busyRef.current.rechecking = false;
      setRechecking(false);
    });
  };

  const logout = () => {
    if (busyRef.current.loggingOut) return;
    busyRef.current.loggingOut = true;
    setLoggingOut(true);
    onLogout();
  };

  return { rechecking, loggingOut, recheck, logout };
}

/** 头像 + 姓名 + 次要行;测试标识为 `${testIdPrefix}-user|avatar|name|secondary`。 */
export function OnboardingUserBadge({ identity, testIdPrefix }: { identity: EnterprisePermissionOnboardingIdentity; testIdPrefix: string }) {
  const secondary = identity.secondaryLabel?.trim();
  const showSecondary = Boolean(secondary && secondary !== identity.displayName);
  return (
    <div className="flex flex-col items-center gap-3 text-center" data-test-id={`${testIdPrefix}-user`}>
      <UserAvatar name={identity.displayName} avatarUrl={identity.avatarUrl} size="lg" testId={`${testIdPrefix}-avatar`} />
      <div>
        <p className="text-prose leading-6 font-medium text-ink" data-test-id={`${testIdPrefix}-name`}>{identity.displayName}</p>
        {showSecondary ? <p className="mt-0.5 text-caption text-ink-faint" data-test-id={`${testIdPrefix}-secondary`}>{secondary}</p> : null}
      </div>
    </div>
  );
}

function useRecheckOnReturn(
  onRecheck: () => Promise<void> | void,
  enabled: boolean,
  lastRecheckAtRef: MutableRefObject<number>,
  busyRef: MutableRefObject<RecheckBusy>,
) {
  // 监听器只挂一次:回调用 ref 承接,免得每次渲染都重建监听并把节流清零。
  const recheckRef = useRef(onRecheck);
  useEffect(() => {
    recheckRef.current = onRecheck;
  });
  useEffect(() => {
    if (!enabled) return;
    const recheck = () => {
      if (document.visibilityState !== "visible") return;
      if (busyRef.current.rechecking || busyRef.current.loggingOut) return;
      const now = Date.now();
      if (now - lastRecheckAtRef.current < PERMISSION_ONBOARDING_RECHECK_THROTTLE_MS) return;
      lastRecheckAtRef.current = now;
      void Promise.resolve(recheckRef.current()).catch(noop);
    };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [busyRef, enabled, lastRecheckAtRef]);
}
