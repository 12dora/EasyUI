/**
 * 权限可见性的纯逻辑(无 React, 服务端也可 import)。
 *
 * 设计约定: 服务端会拦截的动作 **置灰并给出原因**, 而不是藏起来;
 * `allowed_actions` 里压根没有这个 key 才隐藏。前端判断只是体验层, 真正的鉴权在服务端。
 */

/** 客户端权限码规则: 单个码, 或任一 / 全部满足。 */
export type PermissionRule = string | { readonly anyOf: readonly string[] } | { readonly allOf: readonly string[] };

/** 服务端 `allowed_actions` 的一项。 */
export interface AllowedAction {
  allowed: boolean;
  reason?: string | null;
}

/** 无权限时的展示方式。 */
export type DeniedDisplay = "disabled" | "text" | "hidden";
export type GuardState = "enabled" | DeniedDisplay;

export interface GuardDecision {
  state: GuardState;
  reason: string | null;
}

/** 空 anyOf → false(没有任何可满足的码), 空 allOf → true(空真)。 */
export function evaluateRule(rule: PermissionRule, has: (code: string) => boolean): boolean {
  if (typeof rule === "string") return has(rule);
  if ("anyOf" in rule) return rule.anyOf.some(has);
  return rule.allOf.every(has);
}

/** 服务端 allowed_actions 的列表形态(`[{ key, allowed, reason }]`)。 */
export interface AllowedActionEntry extends AllowedAction {
  key: string;
}

export type AllowedActionsSource =
  | readonly AllowedActionEntry[]
  | Readonly<Record<string, AllowedAction>>
  | null
  | undefined;

function isEntryList(source: AllowedActionsSource): source is readonly AllowedActionEntry[] {
  return Array.isArray(source);
}

function findEntry(
  source: readonly AllowedActionEntry[] | Readonly<Record<string, AllowedAction>>,
  key: string,
): AllowedAction | undefined {
  if (isEntryList(source)) return source.find((item) => item.key === key);
  // 只认自有属性, 避免 "toString" 之类原型 key 被当成服务端给的动作。
  return Object.prototype.hasOwnProperty.call(source, key) ? source[key] : undefined;
}

/**
 * 从 allowed_actions(列表或按 key 的对象)取出某个动作。
 * - `undefined`: 数据还没加载(source 为 null/undefined), 由调用方决定先不渲染还是先可用;
 * - `null`: 已加载但缺这个 key → 交给 decideGuard 即为隐藏。
 * 直接用 `list.find()` 拿到的是 undefined, 会被当成"没有服务端裁决"而显示成可用, 所以要走这里。
 */
export function allowedActionOf(source: AllowedActionsSource, key: string): AllowedAction | null | undefined {
  if (source === null || source === undefined) return undefined;
  const entry = findEntry(source, key);
  return entry ? { allowed: entry.allowed, reason: entry.reason ?? null } : null;
}

export interface GuardInput {
  /** 客户端权限码(经 Provider 的 `has` 判断)。 */
  rule?: PermissionRule;
  /**
   * 服务端裁决; `null` = allowed_actions 缺这个 key → 隐藏。给出时以它为准, 忽略 rule。
   * 数据加载后缺少该操作要传 null(用 allowedActionOf); `undefined` 视为没有服务端裁决。
   */
  action?: AllowedAction | null;
  /** 无权限时覆盖展示方式。 */
  denied?: DeniedDisplay;
  has: (code: string) => boolean;
  /** 客户端判定无权限时的默认原因(Provider 级)。 */
  deniedReason?: string | null;
  /**
   * 服务端判为不可用但没给原因时的兜底原因(Provider 级, useGuard 默认「当前不可用」)。
   * 设计约定: 服务端会拦的动作必须置灰并说明原因, 不能是无法解释的灰按钮。
   */
  actionDeniedReason?: string | null;
}

const ENABLED: GuardDecision = { state: "enabled", reason: null };
const HIDDEN: GuardDecision = { state: "hidden", reason: null };

function normalizeReason(reason: string | null | undefined): string | null {
  return reason ? reason : null;
}

/** 返回 null 表示有权限; 否则返回无权限时的原因(可能为 null)。 */
function deniedReasonOf(input: GuardInput): { reason: string | null } | null {
  if (input.action) {
    if (input.action.allowed) return null;
    return { reason: normalizeReason(input.action.reason) ?? normalizeReason(input.actionDeniedReason) };
  }
  if (input.rule === undefined || evaluateRule(input.rule, input.has)) return null;
  return { reason: normalizeReason(input.deniedReason) };
}

export function decideGuard(input: GuardInput): GuardDecision {
  // key 缺失 = 服务端不认为这里有这个动作, 一律隐藏(不受 denied 覆盖)。
  if (input.action === null) return HIDDEN;
  const denial = deniedReasonOf(input);
  if (!denial) return ENABLED;
  const { reason } = denial;
  // 默认: 有原因 → 置灰 + 提示; 没原因 → 隐藏(无法向用户解释的灰按钮只会制造困惑)。
  const state: DeniedDisplay = input.denied ?? (reason ? "disabled" : "hidden");
  return { state, reason };
}
