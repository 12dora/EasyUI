"use client";

import { createContext, useContext, useMemo, type ReactNode, useCallback } from "react";
import { defaultLabelsOf, type UiLocale } from "../label-locale";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { PERMISSION_LABEL_CATALOG, type PermissionLabels } from "./permission-labels";
import { decideGuard, evaluateRule, type GuardDecision, type GuardInput, type PermissionRule } from "./permission-core";

interface PermissionContextValue {
  has: (code: string) => boolean;
  deniedReason?: string;
  actionDeniedReason: string;
}

const PermissionContext = createContext<PermissionContextValue | null>(null);

/** 没有 Provider 时视为全部允许: 前端判断只是体验层, 真正的拦截由服务端完成。 */
const ALLOW_ALL = (): boolean => true;

export interface PermissionProviderProps {
  /** 当前用户是否拥有某个权限码。 */
  has: (code: string) => boolean;
  /** 客户端权限码判否时的默认原因; 不给则默认隐藏。只管客户端判否, 不参与服务端拒绝的兜底。 */
  deniedReason?: string;
  /** 文案覆盖; `actionDenied` = 服务端 `{ allowed: false }` 没给原因时的兜底原因。 */
  labels?: Partial<PermissionLabels>;
  /** 默认文案语言; 不给时跟随 `UiLocaleProvider`, 再缺省中文。 */
  locale?: UiLocale;
  children: ReactNode;
}

/**
 * 服务端拒绝且无原因时的兜底: labels.actionDenied → 按语言的内置默认。
 * 不用 `deniedReason`: 那是客户端权限码判否的原因(如「无此操作权限」), 套到服务端拒绝上会说错原因。
 */
export function PermissionProvider({ has, deniedReason, labels, locale, children }: PermissionProviderProps) {
  const actionDeniedReason = useDefaultLabels(PERMISSION_LABEL_CATALOG, labels, locale).actionDenied;
  // 稳定 value, 避免 Provider 所在组件每次渲染都让所有消费者重渲染。
  const value = useMemo(() => ({ has, deniedReason, actionDeniedReason }), [has, deniedReason, actionDeniedReason]);
  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>;
}

/**
 * 判断规则是否满足。**没有 PermissionProvider 时恒为 true** —— UI 只做提示,
 * 服务端负责真正的鉴权; 宿主未接入权限时不应把整套界面藏掉。
 */
export function useHasPermission(rule: PermissionRule): boolean {
  const ctx = useContext(PermissionContext);
  return evaluateRule(rule, ctx?.has ?? ALLOW_ALL);
}

/** 结合 Provider(客户端权限码 + 默认原因)与服务端裁决, 得出展示状态。 */
export type GuardRequest = Omit<GuardInput, "has" | "deniedReason" | "actionDeniedReason">;

/**
 * 取一个按当前 Provider 判定的纯函数:一次渲染里要判定多项(菜单项、按钮组)时用它,
 * 避免在循环里调用 Hook。
 */
export function useGuardDecider(): (input: GuardRequest) => GuardDecision {
  const ctx = useContext(PermissionContext);
  // 没有 PermissionProvider 时兜底原因仍跟随应用级语言。
  const uiLocale = useUiLocale();
  const has = ctx?.has ?? ALLOW_ALL;
  const deniedReason = ctx?.deniedReason;
  const actionDeniedReason = ctx?.actionDeniedReason ?? defaultLabelsOf(PERMISSION_LABEL_CATALOG, uiLocale).actionDenied;
  return useCallback((input: GuardRequest) => decideGuard({ ...input, has, deniedReason, actionDeniedReason }), [has, deniedReason, actionDeniedReason]);
}

export function useGuard(input: GuardRequest): GuardDecision {
  return useGuardDecider()(input);
}
