"use client";

/**
 * 尾槽的内部实现(不对外导出,不在 package.json 子路径里):上下文、槽状态、`FilterBar` 与 `TabList` 用的钩子。
 * 对外组件见 `trailing-slot.tsx`。
 */
import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useState } from "react";

export interface SlotHost {
  readonly target: HTMLElement | null;
  readonly attach: (element: HTMLElement | null) => void;
  /** 有 FilterBar 申请槽(槽才会被渲染)。 */
  readonly requested: boolean;
  readonly request: (on: boolean) => void;
  /** 作用域里有几个可以当槽的 TabList(挂载即登记,与是否有申请无关):兜底槽只在没有候选时渲染。 */
  readonly candidates: number;
  readonly register: (on: boolean) => void;
  /** 当前「当槽」的 TabList(`useId`),没有时为 null。 */
  readonly owner: string | null;
  readonly claim: (id: string) => void;
  readonly release: (id: string) => void;
}

export const HostContext = createContext<SlotHost | null>(null);
export const ConsumerContext = createContext<SlotHost | null>(null);

/** 计数器式登记:`on` 加一,否则减一(不小于 0)。 */
function useCounter(): [number, (on: boolean) => void] {
  const [count, setCount] = useState(0);
  const bump = useCallback((on: boolean) => setCount((current) => Math.max(0, current + (on ? 1 : -1))), []);
  return [count, bump];
}

export function useSlotHostState(enabled: boolean): SlotHost | null {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [requests, request] = useCounter();
  const [candidates, register] = useCounter();
  const [owner, setOwner] = useState<string | null>(null);
  const claim = useCallback((id: string) => setOwner((current) => current ?? id), []);
  const release = useCallback((id: string) => setOwner((current) => (current === id ? null : current)), []);
  return useMemo(
    () => (enabled ? { target, attach: setTarget, requested: requests > 0, request, candidates, register, owner, claim, release } : null),
    [enabled, target, requests, request, candidates, register, owner, claim, release],
  );
}

/** `FilterBar` 用:不在消费域为 `undefined`;在域内,`wants` 为真时申请槽,返回槽节点(未挂载为 null)。 */
export function useTrailingSlotConsumer(wants: boolean): HTMLElement | null | undefined {
  const host = useContext(ConsumerContext);
  const request = host?.request;
  useLayoutEffect(() => {
    if (!wants || !request) return;
    request(true);
    return () => request(false);
  }, [wants, request]);
  return host === null ? undefined : host.target;
}

export interface TabListSlot {
  /** 在尾槽作用域里且自己可以当槽(没带 trailing、非竖排):无论有没有申请都要保持外框,页签条的元素树才不会在申请出现 / 消失时重挂。 */
  readonly candidate: boolean;
  /** 已被认领为槽时,要挂到自己 `tab-list-trailing` 上的 ref;否则 null。 */
  readonly slotRef: ((element: HTMLElement | null) => void) | null;
}

/** `TabList` 用:登记为候选;有申请且是第一个认领的 `TabList` 时当槽。 */
export function useTabListSlot(disabled: boolean): TabListSlot {
  const host = useContext(HostContext);
  const id = useId();
  const candidate = host !== null && !disabled;
  const wanted = candidate && host.requested;
  const register = host?.register;
  const claim = host?.claim;
  const release = host?.release;
  useLayoutEffect(() => {
    if (!candidate || !register) return;
    register(true);
    return () => register(false);
  }, [candidate, register]);
  useLayoutEffect(() => {
    if (!wanted || !claim || !release) return;
    claim(id);
    return () => release(id);
  }, [wanted, claim, release, id]);
  return { candidate, slotRef: wanted && host.owner === id ? host.attach : null };
}
