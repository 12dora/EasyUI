"use client";

import { useEffect, useRef } from "react";

import { clearAsyncDataCache } from "../data/async-data-cache";
import type { DemoIdentity } from "./identity";

export interface CrossTabDemoRoleOptions {
  /** 清完数据缓存、重载之前调用:宿主在此清自己的身份快照(如 `clearCachedIdentity`)。 */
  onReset?: () => void;
  /** 默认 true;false 时不监听。 */
  enabled?: boolean;
  /** 默认 `window.location.reload()`;测试或宿主自定义跳转时注入。 */
  reload?: () => void;
}

function reloadPage(): void {
  window.location.reload();
}

/** 存储事件是否与本身份有关:key 为 null 表示其他标签页清空了整个存储;身份对象没给键时一律复核。 */
function concernsIdentity(event: StorageEvent, storageKey: string | undefined): boolean {
  return storageKey === undefined || event.key === null || event.key === storageKey;
}

/**
 * 别的标签页换了演示身份:本页还画着旧身份的导航与数据,而之后的请求已按新身份应答。
 * 监听 `storage` 事件(只在其他标签页写入时触发),身份与本页所知不同就清数据缓存(不重取)、
 * 调 `onReset`、整页重载。`DemoRoleSwitch` 默认已挂;切换器可能被卸载(如侧栏收起)的宿主在外壳层再挂一次。
 */
export function useCrossTabDemoRole<K extends string>(identity: DemoIdentity<K>, options: CrossTabDemoRoleOptions = {}): void {
  const enabled = options.enabled ?? true;
  // 回调取最新值,但不因宿主每次渲染传新函数而反复重挂监听
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    let known = identity.current();
    const onStorage = (event: StorageEvent) => {
      if (!concernsIdentity(event, identity.storageKey)) return;
      const next = identity.current();
      if (next === known) return;
      known = next;
      clearAsyncDataCache({ refetch: false });
      latest.current.onReset?.();
      (latest.current.reload ?? reloadPage)();
    };
    // 先挂 storage 再订阅:同一事件里本监听先比对,订阅回调随后才把 known 更新为新身份
    window.addEventListener("storage", onStorage);
    // 本页自己切换(CustomEvent)只更新 known,不重载
    const unsubscribe = identity.subscribe((key) => {
      known = key;
    });
    return () => {
      window.removeEventListener("storage", onStorage);
      unsubscribe();
    };
  }, [identity, enabled]);
}
