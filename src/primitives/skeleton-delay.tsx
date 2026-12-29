"use client";

import { createContext, useContext, type ReactNode } from "react";

import { DELAYED_FLAG_DEFAULT_MS, useDelayedFlag } from "./use-delayed-flag";

const SkeletonDelayContext = createContext<number | undefined>(undefined);

/** 测试用的模块级覆盖(`@easy-enterprise/ui/testing` 的 `setSkeletonDelayMs`);undefined = 不覆盖。 */
let moduleOverrideMs: number | undefined;

/** 测试开关:不挂 Provider 的宿主测试里统一改骨架延迟(常用 0)。生产代码不要调用。 */
export function setSkeletonDelayMs(ms: number): void {
  moduleOverrideMs = ms;
}

/** 复位 `setSkeletonDelayMs`,回到默认 200ms。 */
export function resetSkeletonDelayMs(): void {
  moduleOverrideMs = undefined;
}

export interface SkeletonDelayProviderProps {
  /** 子树内 Skeleton / DataRegion 骨架的缺省延迟(毫秒);组件自身传的 delayMs 仍优先。测试里传 0 跳过延迟。 */
  delayMs: number;
  children: ReactNode;
}

/** 给子树设骨架缺省延迟(EasyUIProvider 的 `skeletonDelayMs` 即挂这个)。 */
export function SkeletonDelayProvider({ delayMs, children }: SkeletonDelayProviderProps) {
  return <SkeletonDelayContext.Provider value={delayMs}>{children}</SkeletonDelayContext.Provider>;
}

/** 解析延迟:显式 prop > 最近的 Provider > `setSkeletonDelayMs` > 默认 200。 */
export function useSkeletonDelay(explicitMs?: number): number {
  const contextMs = useContext(SkeletonDelayContext);
  return explicitMs ?? contextMs ?? moduleOverrideMs ?? DELAYED_FLAG_DEFAULT_MS;
}

/**
 * 外层已经等过延迟(如 DataRegion 的骨架槽):到期后再挂子树,并把子树缺省延迟置 0,
 * 内层未显式传 delayMs 的 Skeleton 立即出现,不会 200 + 200 叠加。
 */
export function DelayedSkeletonGate({ delayMs, children }: { delayMs: number; children: ReactNode }) {
  const visible = useDelayedFlag(true, delayMs);
  if (!visible) return null;
  return <SkeletonDelayContext.Provider value={0}>{children}</SkeletonDelayContext.Provider>;
}
