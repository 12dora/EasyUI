"use client";

/**
 * 外网模式的失败分流(会话选项 `publicZone` 开启时):身份加载 / 平台层 401 事件的错误带外网拒绝码时,
 * 不按「连不上服务器」也不直接踢出,而是记下外网状态页,或在钉钉内就地重新免登一次。没开启时什么也不做。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { isInDingTalk } from "../../dingtalk/jsapi";
import { publicZoneCodeOf, publicZoneStateKindOf, type PublicZoneStateKind } from "../../public-zone/codes";
import type { EnterpriseShellEjectReason, EnterpriseShellPublicZoneOptions, EnterpriseShellSessionOptions } from "./types";

/** 外网里进不去:`useShellIdentity().publicZone`,身份门画外网状态页(此时 `identity` 为 null)。 */
export interface EnterpriseShellPublicZoneBlock {
  kind: PublicZoneStateKind;
  /** 触发它的错误(日志 / 上报用)。 */
  cause: unknown;
}

const DEFAULT_RELOGIN_GUARD_MS = 30_000;

/** 最近一次就地重新免登的时刻,按会话存储键分开;页面生命周期内有效(客户端路由切换、外壳重挂都不丢)。 */
const reloginAt = new Map<string, number>();

type DingTalkRelogin = NonNullable<EnterpriseShellPublicZoneOptions["dingTalk"]>;

function configOf(value: EnterpriseShellSessionOptions["publicZone"]): EnterpriseShellPublicZoneOptions | null {
  if (!value) return null;
  return value === true ? {} : value;
}

function reloginAllowed(key: string, guardMs: number): boolean {
  const at = reloginAt.get(key);
  if (at === undefined) return true;
  const elapsed = Date.now() - at;
  return elapsed < 0 || elapsed >= guardMs;
}

type PublicZoneDecision =
  | { kind: "unhandled" }
  | { kind: "block"; state: PublicZoneStateKind }
  | { kind: "relogin"; dingTalk: DingTalkRelogin }
  | { kind: "waiting" };

/** 外网拒绝码 → 画状态页 / 钉钉内重新免登 / 已在重登中 / 不归外网模式管(照常分流)。 */
function decide(cause: unknown, options: EnterpriseShellSessionOptions, inflight: boolean): PublicZoneDecision {
  const config = configOf(options.publicZone);
  const code = config ? publicZoneCodeOf(cause) : null;
  if (!config || !code) return { kind: "unhandled" };
  // 会话过期(`public_session_expired`)与「须钉钉免登」同一处理:钉钉内就地重新免登,钉钉外画「请在钉钉中打开」。
  if (code !== "public_login_required" && code !== "public_session_expired") return { kind: "block", state: publicZoneStateKindOf(code) };
  if (!(config.isInDingTalk ?? isInDingTalk)()) return { kind: "block", state: "open-in-dingtalk" };
  return inflight ? { kind: "waiting" } : decideRelogin(config, options.storageKey);
}

/** 钉钉内收到「须钉钉免登」:配了重新免登且未在防抖窗口内 → 重登,否则照常踢回登录页。 */
function decideRelogin(config: EnterpriseShellPublicZoneOptions, storageKey: string): PublicZoneDecision {
  if (!config.dingTalk || !reloginAllowed(storageKey, config.reloginGuardMs ?? DEFAULT_RELOGIN_GUARD_MS)) return { kind: "unhandled" };
  return { kind: "relogin", dingTalk: config.dingTalk };
}

interface PublicZoneWiring {
  options: EnterpriseShellSessionOptions;
  /** 重新免登成功后复查身份。 */
  recheck: () => void;
  /** 重新免登失败:照常踢回登录页。 */
  eject: (reason: EnterpriseShellEjectReason) => void;
}

export interface PublicZoneFailure {
  block: EnterpriseShellPublicZoneBlock | null;
  /** 处理了返回 true(调用方不再按凭据失效 / 不可达分流)。 */
  handle: (cause: unknown) => boolean;
  /** 一次成功加载之后收起。 */
  clear: () => void;
}

/** 钉钉内:丢掉被拒的令牌与会话在途结果,重新免登;成功复查身份,失败踢回登录页。会话模块按需加载,不进首包。 */
function useDingTalkRelogin(latest: { current: PublicZoneWiring }) {
  const inflight = useRef(false);
  const start = useCallback((dingTalk: DingTalkRelogin) => {
    reloginAt.set(latest.current.options.storageKey, Date.now());
    inflight.current = true;
    dingTalk.adapter.clearToken();
    const settle = (ok: boolean) => {
      inflight.current = false;
      if (ok) latest.current.recheck();
      else latest.current.eject("auth");
    };
    void import("../../dingtalk/session")
      .then(({ ensureDingTalkH5Session, resetDingTalkH5Session }) => {
        resetDingTalkH5Session();
        return ensureDingTalkH5Session(dingTalk.adapter, dingTalk.ensureOptions);
      })
      .then((result) => settle(result.ok), () => settle(false));
  }, [latest]);
  return { inflight, start };
}

export function usePublicZoneFailure(wiring: PublicZoneWiring): PublicZoneFailure {
  const latest = useRef(wiring);
  useEffect(() => { latest.current = wiring; });
  const [block, setBlock] = useState<EnterpriseShellPublicZoneBlock | null>(null);
  const relogin = useDingTalkRelogin(latest);
  const { inflight, start } = relogin;

  const handle = useCallback((cause: unknown): boolean => {
    const decision = decide(cause, latest.current.options, inflight.current);
    if (decision.kind === "block") setBlock({ kind: decision.state, cause });
    if (decision.kind === "relogin") start(decision.dingTalk);
    return decision.kind !== "unhandled";
  }, [inflight, start]);

  const clear = useCallback(() => setBlock(null), []);
  return { block, handle, clear };
}
