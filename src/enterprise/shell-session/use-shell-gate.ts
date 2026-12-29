"use client";

import { useMemo, useRef } from "react";
import { resolveShellGate, type EnterpriseShellGateInput, type EnterpriseShellGateOptions, type EnterpriseShellGateResult } from "./shell-gate";
import type { EnterpriseShellSessionIdentity } from "./types";

type Predicates<I> = Pick<EnterpriseShellGateOptions<I>, "hasBusinessAccess" | "isAppAccessBlocked">;

/**
 * 身份门的钩子版:`useShellGate(shellSession.useShellIdentity(params), options)`。
 *
 * 结果只按会话状态与 `gates` 各开关重算,输入不变时返回同一个对象。判定函数可以内联写:按「最新值」读取
 * (每次渲染先写进 ref),换了函数本身不触发重算;判定逻辑随渲染外的数据变化时,换会话状态(如 `refreshIdentity`)才生效。
 * 只有「给没给」判定函数会触发重算。
 */
export function useShellGate<I extends EnterpriseShellSessionIdentity>(state: EnterpriseShellGateInput<I>, options: EnterpriseShellGateOptions<I> = {}): EnterpriseShellGateResult<I> {
  const { identity, permissionUrlPending, unavailable, publicZone = null } = state;
  const { hasBusinessAccess, isAppAccessBlocked, gates } = options;
  const predicates = useRef<Predicates<I>>({ hasBusinessAccess, isAppAccessBlocked });
  // 渲染期写入:下面的 useMemo 在同一次渲染里读,必须是这一轮的函数。
  predicates.current = { hasBusinessAccess, isAppAccessBlocked };
  const hasAccessPredicate = hasBusinessAccess !== undefined;
  const hasBlockedPredicate = isAppAccessBlocked !== undefined;
  const { unavailable: unavailableGate, appDisabled, passwordChange, onboarding } = gates ?? {};
  return useMemo(
    () => {
      // 判定函数「给没给」已在依赖里;函数本身取这一轮渲染写入的最新值。
      const { hasBusinessAccess: access, isAppAccessBlocked: blocked } = predicates.current;
      return resolveShellGate({ identity, permissionUrlPending, unavailable, publicZone }, {
        hasBusinessAccess: access,
        isAppAccessBlocked: blocked,
        gates: { unavailable: unavailableGate, appDisabled, passwordChange, onboarding },
      });
    },
    [identity, permissionUrlPending, unavailable, publicZone, hasAccessPredicate, hasBlockedPredicate, unavailableGate, appDisabled, passwordChange, onboarding],
  );
}
