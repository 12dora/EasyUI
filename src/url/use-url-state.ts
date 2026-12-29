"use client";

/**
 * React bindings for `url-state.ts`.
 *
 * `useUrlState(schema, history)` 把一组值镜像进地址栏(刷新、分享、前进后退都还原同一屏);
 * `history` 传 `null` 则只存在组件状态里(对话框、内存里的选择器,不污染宿主链接);
 * 省略 `history` 则走路由层:读 `EasyRouterProvider` 的 `useLocation`(服务端首屏正确、跟随宿主每次跳转),
 * 写用它的 navigate(replace、不滚动);没挂 Provider 时直接读写 `window.location` —— 服务端首屏按缺省值渲染、
 * 水合后再切换,需要服务端首屏就对的宿主请给 Provider 传 `useLocation`,或传下面这种显式 adapter。
 * 两种模式返回完全相同的形状,调用方分不出区别。
 *
 * EasyUI 从不 import 路由。宿主把自己的路由收敛成 `HistoryAdapter`,Next 里约 12 行:
 *
 *   "use client";
 *   import { usePathname, useRouter, useSearchParams } from "next/navigation";
 *   import type { HistoryAdapter } from "@easy-enterprise/ui/url";
 *
 *   export function useAppHistory(): HistoryAdapter {
 *     const pathname = usePathname();
 *     const router = useRouter();
 *     const search = useSearchParams().toString();
 *     return { pathname, search, replace: (href) => router.replace(href, { scroll: false }) };
 *   }
 *   // 用法:const [view, setView] = useUrlState(VIEW_SCHEMA, useAppHistory());
 *
 * 每次渲染新建 adapter 没关系(内部用 ref 持有最新值);`schema` 则必须引用稳定
 * (模块常量或 `useMemo`),与 `useTableQueryWith` 的 `config` 同理。`prefix` 变化会重新读取地址栏。
 *
 * 同一页面的多个实例(不同 `prefix`)在同一 tick 内连续写地址栏也会互相叠加,不会冲掉对方。
 */

import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { hrefOf, clearPendingSearch, pendingQuery, recordPendingWrite } from "./pending-search";
import {
  applyUrlPatch,
  normalizeUrlState,
  normaliseSearch,
  parseUrlState,
  resetUrlState,
  type HistoryAdapter,
  type UrlStateOptions,
  type UrlStateSchema,
} from "./url-state";
import { useRouterHistory } from "../router/router";

export type UrlStatePatch<T> = Partial<T> | ((prev: T) => Partial<T>);

export interface UrlStateControls<T> {
  /** 指定键(默认全部)恢复缺省值;别人的参数不动。 */
  reset(keys?: readonly (keyof T)[]): void;
  /**
   * 应用补丁后的完整 href(给 `<a href>` / 导航项用,不会改变当前状态)。
   * `history` 为 `null` 时没有 pathname,返回的是 `?query`。
   */
  hrefFor(patch: Partial<T>): string;
}

/** 本钩子最多记住多少次尚未落地的写入(正常情况下只有一两次)。 */
const MAX_PENDING_WRITES = 32;

/** `raw` 是本钩子写过、但后面又写了新的那一次(中间态)? 是则不能回退本地状态。 */
function isSupersededWrite(writes: readonly string[], raw: string): boolean {
  const index = writes.lastIndexOf(raw);
  return index !== -1 && index < writes.length - 1;
}

/**
 * 本地镜像 + 渲染期追上地址栏(绝不在 effect 里 `setState`)。
 *
 * 追上的条件:`raw` 或 `prefix` 变了,且 `raw` 不是本钩子写出的中间态
 * (连续两次写入时,第一次先落地不应把第二次的结果顶掉)。
 */
function useMirror<T>(
  parsed: T,
  key: { raw: string; prefix: string | undefined },
  writes: MutableRefObject<string[]>,
): readonly [T, (next: T) => void] {
  const [state, setState] = useState(parsed);
  const [seen, setSeen] = useState(key);
  if (seen.raw !== key.raw || seen.prefix !== key.prefix) {
    setSeen(key);
    const intermediate = seen.prefix === key.prefix && isSupersededWrite(writes.current, key.raw);
    if (!intermediate) {
      setState(parsed);
      return [parsed, setState];
    }
  }
  return [state, setState];
}

/**
 * 地址栏状态。返回 `[state, update, controls]`。
 *
 * `replace` 是异步的,而受控控件(tab、筛选)必须在点击的同一帧就变 —— 所以先写本地镜像,
 * 地址栏追上后再以 URL 为准。写入的值先经 `parse(serialize(v))` 规整(`page: 0` → 缺省值),
 * 本地显示永远等于 URL 读回的样子。
 * 同一 tick 内连续调用 `update` 会叠加:第二次拿到的 `prev` 已包含第一次的结果。
 */
export function useUrlState<T>(
  schema: UrlStateSchema<T>,
  explicitHistory?: HistoryAdapter | null,
  options?: UrlStateOptions,
): readonly [T, (patch: UrlStatePatch<T>) => void, UrlStateControls<T>] {
  // 不传(undefined)= 走 EasyRouterProvider / 原生地址栏;传 null = 只存组件状态;显式 adapter 永远优先。
  const routerHistory = useRouterHistory();
  const history = explicitHistory === undefined ? routerHistory : explicitHistory;
  const prefix = options?.prefix;
  const opts = useMemo(() => ({ prefix }), [prefix]);
  const raw = normaliseSearch(history?.search ?? "");
  const pathname = history?.pathname ?? "";
  const writes = useRef<string[]>([]);
  const [state, setState] = useMirror(parseUrlState(raw, schema, opts), { raw, prefix }, writes);

  // 最新值放 ref 而不是依赖:宿主每次渲染都新建 history,依赖它会让 update 每次都换身份。
  const latestHistory = useRef(history);
  latestHistory.current = history;
  // 同一 tick 的多次 update 要互相看见,不能等重渲染 —— 同步写 ref。
  const latestState = useRef(state);
  latestState.current = state;

  // 路由落地后:丢掉已落地(及更早)的写入记录与跨实例的待落地查询串
  useEffect(() => {
    const index = writes.current.lastIndexOf(raw);
    writes.current = index === -1 ? [] : writes.current.slice(index + 1);
    clearPendingSearch(pathname);
  }, [raw, pathname]);

  const commit = useCallback(
    (next: T) => {
      const normal = normalizeUrlState(next, schema);
      latestState.current = normal;
      setState(normal);
      const current = latestHistory.current;
      if (!current) return;
      const query = pendingQuery(current, normal, schema, opts);
      recordPendingWrite(current, query);
      writes.current = [...writes.current, query].slice(-MAX_PENDING_WRITES);
      current.replace(hrefOf(current.pathname, query));
    },
    [schema, opts, setState],
  );

  const update = useCallback(
    (patch: UrlStatePatch<T>) => {
      const prev = latestState.current;
      commit(applyUrlPatch(prev, typeof patch === "function" ? patch(prev) : patch));
    },
    [commit],
  );

  const controls = useMemo<UrlStateControls<T>>(
    () => ({
      reset: (keys) => commit(resetUrlState(latestState.current, schema, keys)),
      hrefFor: (patch) => {
        const current = latestHistory.current;
        const next = normalizeUrlState(applyUrlPatch(latestState.current, patch), schema);
        const base: HistoryAdapter = current ?? { pathname: "", search: "", replace: () => undefined };
        return hrefOf(base.pathname, pendingQuery(base, next, schema, opts));
      },
    }),
    [commit, schema, opts],
  );

  return useMemo(() => [state, update, controls] as const, [state, update, controls]);
}
