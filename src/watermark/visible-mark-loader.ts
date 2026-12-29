"use client";

/**
 * 明水印 antd 部分(`visible-mark.tsx`)的按需加载:只在明水印打开、覆盖层真正挂上时才 `import()`,
 * 关着明水印的页面(以及只开隐水印的页面)不加载 antd `Watermark`。
 * 模块级缓存:加载过一次后再挂载同步可用;失败不缓存。
 * 挂着期间失败自动重试(`VISIBLE_MARK_RETRY_DELAYS_MS` 退避,共 4 次);用尽后进入失败态(`failed`),
 * 由外层报出并给出「重试」;`retry()` 重新开始一轮。
 * 同一时刻全部实例共用一次在途导入与一轮重试:多处同时挂载不会叠加请求;全部实例卸载才取消这一轮。
 * 不用 Suspense / 错误边界:覆盖层包着整个应用外壳,分包失败绝不把外壳带崩。
 */
import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";

import type { VisibleMarkProps } from "./visible-mark";

type MarkComponent = ComponentType<VisibleMarkProps>;

/**
 * 首次失败后各次自动重试前的等待(ms)。整轮(末次加载在 17 秒后才开始)须短于打印对必需部件的等待上限
 * (`print-ready.ts` 的 `REQUIRED_PART_TIMEOUT_MS`,有测试守着):重试期间打印只等不拦,末次取到、画好即打印。
 */
export const VISIBLE_MARK_RETRY_DELAYS_MS: readonly number[] = [2_000, 5_000, 10_000];

export interface VisibleMarkState {
  /** 就绪的部件;加载中 / 失败时为 `null`。 */
  component: MarkComponent | null;
  /** 自动重试已用尽。 */
  failed: boolean;
  /** 失败后手动重试(新一轮,含自动重试)。 */
  retry: () => void;
}

/** 按退避重试加载;成功 / 用尽各回调一次。返回取消函数。 */
function loadWithRetry(preload: () => Promise<MarkComponent>, onReady: (component: MarkComponent) => void, onFailed: (cause: unknown) => void): () => void {
  let alive = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const attempt = (index: number) => {
    preload().then(
      (component) => {
        if (alive) onReady(component);
      },
      (cause: unknown) => {
        if (!alive) return;
        const delay = VISIBLE_MARK_RETRY_DELAYS_MS[index];
        if (delay === undefined) onFailed(cause);
        else timer = setTimeout(() => attempt(index + 1), delay);
      },
    );
  };
  attempt(0);
  return () => {
    alive = false;
    clearTimeout(timer);
  };
}

/** 一轮(含退避重试)加载:实例共享,`users` 归零时取消。 */
interface RetryCycle {
  promise: Promise<MarkComponent>;
  cancel: () => void;
  users: number;
}

/** 一个加载器(模块级缓存 + 挂载用的 hook);`importer` 只在测试里换。 */
export function createVisibleMarkLoader(importer: () => Promise<{ VisibleMark: MarkComponent }>) {
  let loaded: MarkComponent | null = null;
  let pending: Promise<MarkComponent> | null = null;
  let cycle: RetryCycle | null = null;

  function preload(): Promise<MarkComponent> {
    if (pending) return pending;
    const current = importer().then(
      (module) => {
        loaded = module.VisibleMark;
        return module.VisibleMark;
      },
      (error: unknown) => {
        if (pending === current) pending = null;
        throw error;
      },
    );
    pending = current;
    return current;
  }

  function startCycle(): RetryCycle {
    let cancel = () => {};
    const promise = new Promise<MarkComponent>((resolve, reject) => {
      cancel = loadWithRetry(preload, resolve, reject);
    });
    const current: RetryCycle = { promise, cancel, users: 0 };
    // 先于各实例的回调登记:实例收到失败时这一轮已让出,「重试」即开新一轮
    const release = () => {
      if (cycle === current) cycle = null;
    };
    promise.then(release, release);
    return current;
  }

  /** 加入在途的一轮(没有就开一轮);返回离开函数。 */
  function joinCycle(onReady: (component: MarkComponent) => void, onFailed: (cause: unknown) => void): () => void {
    cycle ??= startCycle();
    const current = cycle;
    current.users += 1;
    let alive = true;
    current.promise.then(
      (component) => {
        if (alive) onReady(component);
      },
      (cause: unknown) => {
        if (alive) onFailed(cause);
      },
    );
    return () => {
      alive = false;
      current.users -= 1;
      if (current.users > 0) return;
      current.cancel();
      if (cycle === current) cycle = null;
    };
  }

  /** 取明水印部件;最终失败时调一次 `onFailed`(不在 render 中调)。 */
  function useVisibleMark(onFailed: (cause: unknown) => void): VisibleMarkState {
    const [component, setComponent] = useState<MarkComponent | null>(() => loaded);
    const [failed, setFailed] = useState(false);
    const [round, setRound] = useState(0);
    const failedRef = useRef(onFailed);
    useEffect(() => {
      failedRef.current = onFailed;
    }, [onFailed]);
    useEffect(() => {
      if (component) return undefined;
      return joinCycle(
        (next) => setComponent(() => next),
        (cause) => {
          setFailed(true);
          failedRef.current(cause);
        },
      );
    }, [component, round]);
    const retry = useCallback(() => {
      setFailed(false);
      setRound((value) => value + 1);
    }, []);
    return { component, failed, retry };
  }

  return { preload, useVisibleMark };
}

const DEFAULT_LOADER = createVisibleMarkLoader(() => import("./visible-mark"));

/** 预取明水印部件(之后挂载同步可用);也给测试在挂载前把分包备好。 */
export const preloadVisibleMark = DEFAULT_LOADER.preload;

/** 取明水印部件(见 `VisibleMarkState`)。 */
export const useVisibleMark = DEFAULT_LOADER.useVisibleMark;
