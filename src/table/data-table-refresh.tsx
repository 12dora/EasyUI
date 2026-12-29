"use client";

/**
 * 列表刷新态 —— `DataTable` / `ClientTable` / `DataTableShell` / `TableCards` 共用的那一层外观。
 *
 * 两种"加载中"要分开:
 * - **首次加载**(手上还没有任何行):保留原样 —— 表格是 antd 的加载遮罩,卡片是三张骨架卡;
 * - **刷新**(翻页、筛选、排序、后台重取,屏上已有行):行留在原地,只把行区调暗,顶边一条
 *   2px 的不定量进度条。不许出盖在空表上的转圈,也不许先清空再闪回 —— 那正是用户看到的"闪一下"。
 *
 * 进度条复用 theme.css 的 `.easy-nav-progress-grow`(琥珀色、scaleX 增长,减少动态时直接整条显示);
 * 调暗走 `--duration-fast` 的透明度过渡,`motion-reduce` 下直接切换。
 */

import type { SpinProps } from "antd";
import { useMemo, type ReactNode } from "react";

import type { AsyncData } from "../data/use-async-data";
import { useSkeletonDelay } from "../primitives/skeleton-delay";

/**
 * 表格可直接吃的 `useAsyncData` 结果(只取三个字段,整个 AsyncData 原样传进来即可)。
 * `DataTable` 的 `D` 是 `Page<T>`,`ClientTable` 的 `D` 是行数组;与 `DataRegion` 的 `state` 同一个用法。
 */
export type TableAsyncState<D> = Pick<AsyncData<D>, "data" | "loading" | "refreshing">;

/** 加载中但屏上已有行 = 刷新;没有行时的加载算首次加载,由调用方保留原来的骨架 / 遮罩。 */
function isRefreshing(loading: boolean, rowCount: number): boolean {
  return loading && rowCount > 0;
}

/** 一张表的加载输入:`loading` 来自布尔属性或 `state.loading`;`refreshing` 只有给了 `state` 才有。 */
export interface TableLoad<D> {
  data: D | null;
  loading: boolean;
  refreshing: boolean;
}

/**
 * 数据与加载位的唯一来源:显式的数据属性(`page` / `rows`)或 `state`。
 * - 数据:显式属性(哪怕是 `null`)压过 `state.data`;都没有就是 `null`(= 还没加载)。
 * - 加载位:给了 `state` 就以它为准(布尔 `loading` 被忽略);否则用布尔 `loading`,刷新靠行数推断。
 */
export function tableLoad<D>(explicit: D | null | undefined, loading: boolean | undefined, state?: TableAsyncState<D>): TableLoad<D> {
  if (!state) return { data: explicit ?? null, loading: loading ?? false, refreshing: false };
  return { data: explicit !== undefined ? explicit : state.data, loading: state.loading, refreshing: state.refreshing };
}

/**
 * 表格形态的两种外观:`refreshing`(调暗 + 顶边进度条)与 `spinner`(antd 转圈 / 卡片骨架,只留给首次加载)。
 * 显式 `refreshing`(`state.refreshing`)直接算刷新 —— 空页重取也不再像首次加载那样转圈;
 * 只有布尔 `loading` 时按行数推断:屏上有行即刷新。
 */
export function loadState(load: { loading: boolean; refreshing?: boolean }, rowCount: number): { refreshing: boolean; spinner: boolean } {
  const refreshing = load.refreshing === true || isRefreshing(load.loading, rowCount);
  return { refreshing, spinner: load.loading && !refreshing };
}

/** antd `loading` 可以是布尔值也可以是 SpinProps;这里只关心"是否在转"。 */
export function loadingOn(loading: boolean | { spinning?: boolean } | undefined): boolean {
  if (typeof loading === "object") return loading.spinning !== false;
  return loading === true;
}

/** 首次加载遮罩的延迟:快速 / 缓存命中的加载不闪遮罩;宿主自己的 `SpinProps.delay` 优先。 */
export function withSpinDelay(loading: boolean | SpinProps | undefined, delayMs: number): boolean | SpinProps | undefined {
  if (!loading || delayMs <= 0) return loading;
  if (typeof loading === "object") return loading.delay === undefined ? { ...loading, delay: delayMs } : loading;
  return { spinning: true, delay: delayMs };
}

/** `withSpinDelay` 取 Provider 的 `skeletonDelayMs`(与 Skeleton / DataRegion 同一来源);刷新态传进来的是 `false`,原样返回。 */
export function useFirstLoadSpin(loading: boolean | SpinProps | undefined): boolean | SpinProps | undefined {
  const delayMs = useSkeletonDelay();
  return useMemo(() => withSpinDelay(loading, delayMs), [loading, delayMs]);
}

/**
 * 首次加载转圈期间的空状态:占住同样的高度但不可见、读屏不读 —— 否则「暂无数据」会和转圈同时出现,
 * 加载完再换成真实空状态或行时也不跳高。
 */
export function emptyWhileLoading(node: ReactNode, spinner: boolean): ReactNode {
  return spinner ? <div className="invisible" aria-hidden="true">{node}</div> : node;
}

/** 行区外观:刷新时调暗,首次加载与空闲时不动。 */
export function refreshBodyClass(refreshing: boolean): string {
  const base = "transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] motion-reduce:transition-none";
  return refreshing ? `${base} opacity-60` : base;
}

/** 顶边 2px 进度条;父元素须是 `relative`。读屏状态由父元素的 `aria-busy` 表达,这里是纯装饰。 */
export function RefreshBar({ testId }: { testId: string }) {
  return (
    <span
      className="easy-nav-progress-grow pointer-events-none absolute inset-x-0 top-0 z-[3] block h-0.5"
      aria-hidden="true"
      data-test-id={`${testId}-refreshing`}
    />
  );
}

interface RefreshFrameProps {
  testId: string;
  refreshing: boolean;
  children: ReactNode;
}

/** 表格形态的刷新外框:`relative` 容器 + 进度条 + 调暗的表格本体。 */
export function RefreshFrame({ testId, refreshing, children }: RefreshFrameProps) {
  return (
    <div className="relative" aria-busy={refreshing || undefined} data-refreshing={refreshing || undefined}>
      {refreshing ? <RefreshBar testId={testId} /> : null}
      <div className={refreshBodyClass(refreshing)}>{children}</div>
    </div>
  );
}
