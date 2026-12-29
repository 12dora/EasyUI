/**
 * 外壳身份门(纯函数):把 `useShellIdentity()` 的结果判成「此刻该画哪一页」。
 *
 * 各宿主过去各抄一份 `!identity` → 改密 → 应用停用 → 零授权引导的
 * 阶梯,顺序与细节逐渐走样。这里收成一条规则,`useShellGate` 是它的钩子版,`EnterpriseShellGate` 是组件版。
 *
 * 判定顺序(每一道都可经 `gates` 关掉 —— 关掉即跳过这道判定,不只是不画):
 * 0. 外网拒绝(会话选项 `publicZone` 开启时才会出现)→ `publicZone`,先于一切(此时身份已被扣成 null)。
 * 1. 没有身份:冷启动不可达 → `unavailable`;否则 `pending`(含强制改密在改密页外扣下身份、会话正在跳转)。
 * 2. 应用级拦截(管理员停用本应用 / 接入凭据失效,本地超管除外)→ `appDisabled`。排在引导页之前,也不等 `/auth/session`。
 * 3. 强制改密且身份可见(即已在改密页;在别处时会话已把身份扣成 null)→ `passwordChangeRequired`。
 * 4. 宿主给了业务权限判定且判为没有 → `/auth/session` 未落定且还没有申请地址时 `pending`,否则 `onboarding`。
 * 5. 其余 → `ready`。
 */

import type { EnterpriseAppAccessBlockedState } from "../app-access-state";
import type { EnterprisePermissionOnboardingIdentity } from "../onboarding-chrome";
import { onboardingReady } from "./session-rules";
import type { EnterpriseShellSessionIdentity } from "./types";
import type { EnterpriseShellPublicZoneBlock } from "./use-public-zone-failure";
import type { EnterpriseShellIdentityState, EnterpriseShellUnavailableState } from "./use-shell-identity";

export type EnterpriseShellGateKind = "publicZone" | "unavailable" | "pending" | "appDisabled" | "passwordChangeRequired" | "onboarding" | "ready";

/**
 * 身份门按结构读取的可选字段:库的会话身份类型不含它们,各宿主的 `ShellIdentity` 一般都有。
 * 缺失时:`appAccessState` 视同 active,徽章姓名回落到邮箱。
 */
export interface EnterpriseShellGateIdentityFields {
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  /** `/auth/me.appAccessState`:`active` 之外(如 `disabled` / `credential_invalid`)即应用级拦截。 */
  appAccessState?: string | null;
  isLocalSuperadmin?: boolean | null;
}

/** 各道判定的开关,缺省全开;`false` 跳过该道判定(身份继续往下走)。 */
export interface EnterpriseShellGateSwitches {
  /** 关掉后冷启动不可达也按 `pending` 画(会话照常自动重试)。 */
  unavailable?: boolean;
  appDisabled?: boolean;
  /** 关掉后改密页上的身份按后续判定处理(一般直接 `ready`)。 */
  passwordChange?: boolean;
  /** 考试、打印、钉钉 H5 等由后端按 403 裁定的框架关掉它。没给 `hasBusinessAccess` 时本道自动关闭。 */
  onboarding?: boolean;
}

export interface EnterpriseShellGateOptions<I> {
  /**
   * 宿主的业务权限判定(各宿主的 `businessPermissionCodes` 不同),一般用 `hasEnterpriseBusinessAccess`。
   * 不给则不判零授权引导(等同 `gates.onboarding: false`)。
   */
  hasBusinessAccess?: (identity: I) => boolean;
  /**
   * 应用级拦截判定;给了就完全替代缺省规则(含本地超管豁免)。
   * 缺省:`appAccessState` 存在且不是 `active`,并且不是本地超管(凭据失效时正是他要进去修)。
   */
  isAppAccessBlocked?: (identity: I) => boolean;
  gates?: EnterpriseShellGateSwitches;
}

export type EnterpriseShellGateResult<I> =
  | { kind: "publicZone"; publicZone: EnterpriseShellPublicZoneBlock }
  | { kind: "unavailable"; unavailable: EnterpriseShellUnavailableState }
  | { kind: "pending" }
  | { kind: "appDisabled"; identity: I; appAccessState: EnterpriseAppAccessBlockedState }
  | { kind: "passwordChangeRequired"; identity: I }
  | { kind: "onboarding"; identity: I }
  | { kind: "ready"; identity: I };

export type EnterpriseShellGateInput<I> = Pick<EnterpriseShellIdentityState<I>, "identity" | "permissionUrlPending" | "unavailable" | "publicZone">;

const PENDING = Object.freeze({ kind: "pending" as const });

function fieldsOf(identity: object): EnterpriseShellGateIdentityFields {
  return identity as EnterpriseShellGateIdentityFields;
}

/** 缺省的应用级拦截判定。 */
export function defaultIsAppAccessBlocked(identity: object): boolean {
  const { appAccessState, isLocalSuperadmin } = fieldsOf(identity);
  return typeof appAccessState === "string" && appAccessState !== "" && appAccessState !== "active" && isLocalSuperadmin !== true;
}

/** 拦截页画哪一种:`credential_invalid` 之外一律按「已停用」。 */
export function enterpriseAppAccessBlockedState(identity: object): EnterpriseAppAccessBlockedState {
  return fieldsOf(identity).appAccessState === "credential_invalid" ? "credential_invalid" : "disabled";
}

/** 整页「进不去」类页面的身份徽章:姓名 + (与姓名不同时)邮箱 + 头像。 */
export function enterpriseIdentityBadge(identity: object): EnterprisePermissionOnboardingIdentity {
  const { name, email, avatarUrl } = fieldsOf(identity);
  const displayName = name || email || "";
  return { displayName, secondaryLabel: email && email !== displayName ? email : undefined, avatarUrl: avatarUrl ?? null };
}

function resolveWithoutIdentity<I>(unavailable: EnterpriseShellUnavailableState | null, gateOn: boolean): EnterpriseShellGateResult<I> {
  return unavailable && gateOn ? { kind: "unavailable", unavailable } : PENDING;
}

function resolveOnboarding<I extends EnterpriseShellSessionIdentity>(identity: I, permissionUrlPending: boolean, options: EnterpriseShellGateOptions<I>): EnterpriseShellGateResult<I> | null {
  const { hasBusinessAccess, gates } = options;
  if (gates?.onboarding === false || !hasBusinessAccess || hasBusinessAccess(identity)) return null;
  return onboardingReady(identity, permissionUrlPending) ? { kind: "onboarding", identity } : PENDING;
}

/** 身份门判定(纯函数)。见文件头的顺序说明。 */
export function resolveShellGate<I extends EnterpriseShellSessionIdentity>(state: EnterpriseShellGateInput<I>, options: EnterpriseShellGateOptions<I> = {}): EnterpriseShellGateResult<I> {
  if (state.publicZone) return { kind: "publicZone", publicZone: state.publicZone };
  return resolveIdentityGate(state, options);
}

function resolveIdentityGate<I extends EnterpriseShellSessionIdentity>(state: EnterpriseShellGateInput<I>, options: EnterpriseShellGateOptions<I>): EnterpriseShellGateResult<I> {
  const { identity, permissionUrlPending, unavailable } = state;
  const gates = options.gates ?? {};
  if (!identity) return resolveWithoutIdentity<I>(unavailable, gates.unavailable !== false);
  const blocked = options.isAppAccessBlocked ?? defaultIsAppAccessBlocked;
  if (gates.appDisabled !== false && blocked(identity)) {
    return { kind: "appDisabled", identity, appAccessState: enterpriseAppAccessBlockedState(identity) };
  }
  if (gates.passwordChange !== false && identity.mustChangePassword) return { kind: "passwordChangeRequired", identity };
  return resolveOnboarding(identity, permissionUrlPending, options) ?? { kind: "ready", identity };
}
