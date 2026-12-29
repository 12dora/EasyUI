"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { entrySize, observeElements, readElementSize, resolveTargets, type ElementSize, type ElementSizeBox, type ElementSizeTarget } from "./element-width-core";

// 量法与观察器在 `element-width-core.ts`(与只量宽度的 `useElementWidth` 共用);这里保留原导出路径。
export { readElementSize, type ElementSize, type ElementSizeBox, type ElementSizeTarget } from "./element-width-core";

export interface UseElementSizeOptions {
  /** 量哪个盒,缺省 `content`。 */
  box?: ElementSizeBox;
  /** 宽高都变化小于这个值(px)时不重渲染,吸收亚像素抖动;缺省 0.5。 */
  hysteresis?: number;
  /** 未挂载、SSR、或量到 0(未布局 / `display: none`)时返回的尺寸;缺省 `{ width: 0, height: 0 }`。 */
  fallback?: ElementSize;
  /** `false` 时不观察,返回 `fallback`。 */
  enabled?: boolean;
  /**
   * 跟踪哪个方向,缺省 `both`。`width` = 只跟踪宽度:返回的 `height` 恒为 0,高度变化沿用原尺寸对象(React 跳过子树重渲染)
   * (只用宽度的调用方,如表格列宽预算:表格高度随每次加载 / 展开 / 行退场变化,不该带着整张表重渲染)。
   */
  axis?: "both" | "width";
  /**
   * `true` = 挂在全库共用的一个 ResizeObserver 上(按元素分发),不为这个调用方单独 new 一个。
   * 同屏成百上千个小元素都要量时用(表格省略单元格);缺省 `false`,每个调用方自己的观察器。
   */
  shared?: boolean;
}


/**
 * 只要派生值时用:`select(size, previous)` 把尺寸换算成调用方关心的值(如「是否窄于阈值」),
 * 尺寸变化且结果与上次不等价(`equal` 判定;缺省原始值 `Object.is`、数组 / 普通对象逐项浅比较)才重渲染,等价时沿用上次的引用。`previous` = 上一次的结果(首次为 `undefined`),
 * 量到 0(隐藏)时可原样返回它以沿用上次判定。给了 `select` 就不再按 `hysteresis` 比较原始尺寸,也不用 `fallback`。
 */
export interface UseElementSizeSelectOptions<T> extends Omit<UseElementSizeOptions, "hysteresis" | "fallback"> {
  select: (size: ElementSize, previous: T | undefined) => T;
  equal?: (a: T, b: T) => boolean;
}

const ZERO: ElementSize = { width: 0, height: 0 };
const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** `width` 方向:高度置 0,比较时只看宽度。 */
function onAxis(size: ElementSize, axis: "both" | "width"): ElementSize {
  return axis === "width" ? { width: size.width, height: 0 } : size;
}

/** 多个元素:宽、高分别相加,任一元素变化都改变结果。 */
function sumSizes(sizes: Iterable<ElementSize>): ElementSize {
  let width = 0;
  let height = 0;
  for (const size of sizes) {
    width += size.width;
    height += size.height;
  }
  return { width, height };
}

type Select = (size: ElementSize, previous: unknown) => unknown;
type Equal = (a: unknown, b: unknown) => boolean;

const identity: Select = (size) => size;

/** 原始尺寸的比较:宽高都变化小于 `hysteresis` 视为未变(吸收亚像素抖动)。 */
function withinHysteresis(hysteresis: number): Equal {
  return (a, b) => {
    const prev = a as ElementSize;
    const next = b as ElementSize;
    return Math.abs(prev.width - next.width) < hysteresis && Math.abs(prev.height - next.height) < hysteresis;
  };
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;

function sameArray(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((item, index) => Object.is(item, b[index]));
}

function sameRecord(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && Object.is(a[key], b[key]));
}

/** `select` 缺省的结果比较:原始值用 `Object.is`,数组 / 普通对象逐项浅比较。 */
function shallowEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return sameArray(a, b);
  return isPlainObject(a) && isPlainObject(b) && sameRecord(a, b);
}

const sameSize = (a: ElementSize | null, b: ElementSize): boolean => a !== null && a.width === b.width && a.height === b.height;

/** 上一次提交的结果(未测到时为 `undefined`)与下一结果:等价时沿用上一次的引用。 */
function settle(select: Select, equal: Equal, measured: ElementSize, committed: unknown): unknown {
  const next = select(measured, committed);
  return committed !== undefined && equal(committed, next) ? committed : next;
}

interface Selection {
  select: Select;
  equal: Equal;
}

/**
 * 观察 `target`;只在测量值变化、且按当前 `select` 换算的结果与上次提交的不等价时才重渲染(版本号 +1)。
 * 渲染时用最新测量值与**本次渲染的** `select` 求值(按 [版本, select, equal] 记忆):`select` 换引用只在渲染里重算,
 * 从不 setState —— 内联 select 返回新对象也不会循环,最多随真实尺寸变化重渲染。
 */
interface ObserveConfig {
  box: ElementSizeBox;
  enabled: boolean;
  axis: "both" | "width";
  shared: boolean;
}

function useSelectedSize(target: ElementSizeTarget, { box, enabled, axis, shared }: ObserveConfig, { select, equal }: Selection): unknown {
  const [version, setVersion] = useState(0);
  const measuredRef = useRef<ElementSize | null>(null);
  const committedRef = useRef<unknown>(undefined);
  const selectionRef = useRef<Selection>({ select, equal });
  const value = useMemo(
    () => (measuredRef.current ? settle(select, equal, measuredRef.current, committedRef.current) : committedRef.current),
    // version:测量值变了;select / equal:换算方式变了
    [version, select, equal],
  );
  useIsomorphicLayoutEffect(() => {
    committedRef.current = value;
    selectionRef.current = { select, equal };
  });
  useIsomorphicLayoutEffect(() => {
    const apply = (measured: ElementSize): void => {
      const next = onAxis(measured, axis);
      if (sameSize(measuredRef.current, next)) return;
      measuredRef.current = next;
      const { select: current, equal: same } = selectionRef.current;
      const committed = committedRef.current;
      if (committed !== undefined && same(committed, current(next, committed))) return;
      setVersion((count) => count + 1);
    };
    const observed = enabled ? resolveTargets(target) : [];
    // 关着且从没量过:什么都不记、不重渲染(挂载时不为一个关着的观察多渲染一次;结果保持「未测到」,
    // 关着时不调 `select`;之后打开再按 0×0 / 实测值正常量)。
    if (!enabled && measuredRef.current === null) return undefined;
    if (observed.length === 0) {
      apply(ZERO);
      return undefined;
    }
    const sizes = new Map(observed.map((element) => [element, readElementSize(element, box)] as const));
    apply(sumSizes(sizes.values()));
    if (typeof ResizeObserver === "undefined") return undefined;
    return observeElements(
      observed,
      (entries) => {
        for (const entry of entries) sizes.set(entry.target, entrySize(entry, box));
        apply(sumSizes(sizes.values()));
      },
      shared,
      box,
    );
  }, [target, enabled, box, axis, shared]);
  return value;
}

/**
 * 元素尺寸(ResizeObserver 跟踪)—— 全库通用的量尺寸钩子(量法与观察器在 `element-width-core.ts`,只要「宽度 → 一个派生值」的小组件用那里的 `useElementWidth`),图表量宽、截断检测、吸底栏、页签指示、浮窗停靠都用它。
 *
 * `target` 传 ref 对象(挂载时读 `current`,元素须与组件同时挂载)或元素本身(callback ref 存进 state 的写法,
 * 元素会晚到 / 会被换掉时用它,换了会重新观察)。
 * 也可传一组元素(稳定引用的数组):观察每一个,返回各自尺寸之和(宽、高分别相加),
 * 用于「其中任一个变大小都要重量」的场景(如页签条:前面某个页签变宽,选中页签的位置随之改变)。
 * 挂载时在 layout 阶段同步量一次(首帧不闪),之后跟随 ResizeObserver;没有 ResizeObserver 的环境只量这一次。
 * 量到 0×0 时返回 `fallback`,调用方据此区分「还没布局」与真实尺寸。
 *
 * 传 `select` 时返回派生值(测到之前为 `undefined`),见 `UseElementSizeSelectOptions`。重渲染只由测量值变化驱动:
 * 尺寸变了且结果与上次不等价(`equal`)才重渲染;`select` 换引用(内联函数)只在渲染时用最新测量值重算,
 * 不重连 ResizeObserver、不额外 setState(`useCallback` 固定引用可省去重算)。
 */
export function useElementSize<T>(target: ElementSizeTarget, options: UseElementSizeSelectOptions<T>): T | undefined;
export function useElementSize(target: ElementSizeTarget, options?: UseElementSizeOptions): ElementSize;
export function useElementSize<T>(
  target: ElementSizeTarget,
  options: UseElementSizeOptions | UseElementSizeSelectOptions<T> = {},
): ElementSize | T | undefined {
  const value = useSelectedSize(target, observeOptionsOf(options), useSelection(options));
  if ("select" in options) return value as T | undefined;
  const size = (value as ElementSize | undefined) ?? ZERO;
  return size.width > 0 || size.height > 0 ? size : (options.fallback ?? ZERO);
}

/** 观察参数的缺省值:content 盒、启用、两轴、每个实例自己的观察器。 */
function observeOptionsOf(options: UseElementSizeOptions | UseElementSizeSelectOptions<unknown>) {
  const { box = "content", enabled = true, axis = "both", shared = false } = options;
  return { box, enabled, axis, shared } as const;
}

/** 原始尺寸 = 恒等 select + 滞回比较;传了 `select` 就用它与 `equal`(缺省浅比较)。 */
function useSelection<T>(options: UseElementSizeOptions | UseElementSizeSelectOptions<T>): Selection {
  const select = "select" in options ? (options.select as Select) : identity;
  const equal = "select" in options ? ((options.equal as Equal | undefined) ?? shallowEqual) : undefined;
  const hysteresis = "select" in options ? 0 : (options.hysteresis ?? 0.5);
  const raw = useMemo(() => withinHysteresis(hysteresis), [hysteresis]);
  return { select, equal: equal ?? raw };
}

/** `useElementSizeVersion` 的参数:同 `useElementSize` 的观察参数与滞回。 */
export type UseElementSizeVersionOptions = Pick<UseElementSizeOptions, "box" | "enabled" | "shared" | "hysteresis">;

function boxMoved(previous: ElementSize | undefined, next: ElementSize, hysteresis: number): boolean {
  return !previous || Math.abs(previous.width - next.width) >= hysteresis || Math.abs(previous.height - next.height) >= hysteresis;
}

/**
 * 一组元素里**任一个**的尺寸变化(超过 `hysteresis`)就 +1 的版本号,给「只要有盒子变了就重量」的调用方(页签指示条、溢出菜单)。
 * 与传数组的 `useElementSize`(返回尺寸之和)不同:逐个元素比较,前一个变宽 20px、后一个同时变窄 20px 也算变化,不会互相抵消。
 * 观察方式与 `useElementSize` 相同(可走 `shared` 共用观察器);挂载时同步记下当前尺寸,观察器首次回报同样的尺寸不算变化。
 */
export function useElementSizeVersion(target: ElementSizeTarget, options: UseElementSizeVersionOptions = {}): number {
  const { box = "content", enabled = true, shared = false, hysteresis = 0.5 } = options;
  const [version, setVersion] = useState(0);
  useIsomorphicLayoutEffect(() => {
    const observed = enabled ? resolveTargets(target) : [];
    if (observed.length === 0 || typeof ResizeObserver === "undefined") return undefined;
    const sizes = new Map(observed.map((element) => [element, readElementSize(element, box)] as const));
    return observeElements(
      observed,
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const next = entrySize(entry, box);
          changed = boxMoved(sizes.get(entry.target), next, hysteresis) || changed;
          sizes.set(entry.target, next);
        }
        if (changed) setVersion((count) => count + 1);
      },
      shared,
      box,
    );
  }, [target, enabled, box, shared, hysteresis]);
  return version;
}
