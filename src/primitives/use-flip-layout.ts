"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

import type { MotionSpec } from "../motion-policy";

/**
 * useFlipLayout —— 增删 / 重排后,其余项从旧位置平移到新位置(FLIP:First、Last、Invert、Play)。
 *
 * - 只动 transform(Web Animations API),不动宽高 / 边距 / 定位,符合 `no-layout-animation`。
 * - 只在「项的集合或顺序变了」的那次提交里动:普通重渲染不量尺寸、不打断进行中的动画。
 *   项以 DOM 元素身份识别(React key 稳定时元素不变),不需要宿主额外打标记。
 * - 量的是排版位置(offset 链,见 measure):不含 transform(入场 / 位移动画进行中也准)与任何滚动偏移;
 *   容器尺寸变化(窗口缩放、内容变高)时重新记一次位置。
 * - `spec === null`(级别 none / `motion="none"` / 系统减少动态)时不量也不动。
 * - 动画途中再次变化:取消旧动画,从上一次记录的位置重新出发(可能有轻微跳动,但不会叠加位移)。
 */
export interface FlipLayoutOptions {
  /** 位移动效规格;null = 不动。 */
  spec: MotionSpec | null;
  /** 容器内参与位移的项(`querySelectorAll` 选择器,可用 `:scope > …` 只取直接子元素)。 */
  selector: string;
  /** 实际施加 transform 的元素;缺省就是项本身(表格行传 `td`:`tr` 上的 transform 在部分浏览器里不可靠)。 */
  targetsOf?: (item: HTMLElement) => readonly HTMLElement[];
  /** 宿主已有的容器 ref(如表格根节点);缺省由本钩子创建并返回。 */
  containerRef?: RefObject<HTMLElement | null>;
  /** 跳过本次提交的 FLIP(仅刷新快照),例如该次提交已由其他位移动效接管时。 */
  skip?: (container: HTMLElement) => boolean;
}

interface Point {
  x: number;
  y: number;
}

interface Snapshot {
  order: HTMLElement[];
  points: Map<HTMLElement, Point>;
}

/** 低于这个像素的位移不播(亚像素取整误差)。 */
const MIN_SHIFT_PX = 0.5;

const running = new WeakMap<HTMLElement, Animation>();

function sameOrder(prev: readonly HTMLElement[], next: readonly HTMLElement[]): boolean {
  return prev.length === next.length && prev.every((item, index) => item === next[index]);
}

/**
 * 版面位置:沿 offsetParent 链累加 offsetLeft / offsetTop。与 getBoundingClientRect 不同,它不含 transform
 * (入场动画的 translateY、进行中的位移动画)也不含任何祖先的滚动偏移(表格 `.ant-table-body` 内滚动、
 * 页面滚动),所以量到的是「排版位置」而不是「此刻画在哪」。链在到达容器时停下;容器不在链上
 * (容器没有定位)时两边都累加到顶,再相减。
 */
function offsetChain(node: HTMLElement, stop: HTMLElement | null): { point: Point; reached: boolean } {
  let x = 0;
  let y = 0;
  let current: HTMLElement | null = node;
  while (current && current !== stop) {
    x += current.offsetLeft;
    y += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  return { point: { x, y }, reached: current !== null && current === stop };
}

function layoutPoint(container: HTMLElement, item: HTMLElement, origin: Point): Point {
  const chain = offsetChain(item, container);
  if (chain.reached) return chain.point;
  return { x: chain.point.x - origin.x, y: chain.point.y - origin.y };
}

function measure(container: HTMLElement, order: HTMLElement[]): Snapshot {
  const origin = offsetChain(container, null).point;
  const points = new Map<HTMLElement, Point>();
  for (const item of order) points.set(item, layoutPoint(container, item, origin));
  return { order, points };
}

const SCOPE_CHILD = ":scope > ";

/** `:scope > x` 直接按子元素过滤(不依赖各环境对 :scope 的支持),其余走 querySelectorAll。 */
function itemsOf(container: HTMLElement, selector: string): HTMLElement[] {
  if (selector.startsWith(SCOPE_CHILD)) {
    const rest = selector.slice(SCOPE_CHILD.length);
    return (Array.from(container.children) as HTMLElement[]).filter((child) => child.matches(rest));
  }
  return Array.from(container.querySelectorAll<HTMLElement>(selector));
}

function cancelRunning(targets: readonly HTMLElement[]): void {
  for (const target of targets) {
    running.get(target)?.cancel();
    running.delete(target);
  }
}

function play(targets: readonly HTMLElement[], shift: Point, spec: MotionSpec): void {
  for (const target of targets) {
    // happy-dom / 老浏览器没有 WAAPI:直接落在新位置。
    if (typeof target.animate !== "function") continue;
    const animation = target.animate([{ transform: `translate(${shift.x}px, ${shift.y}px)` }, { transform: "none" }], {
      duration: Math.round(spec.duration * 1000),
      easing: `cubic-bezier(${spec.ease.join(",")})`,
    });
    running.set(target, animation);
    animation.onfinish = () => {
      if (running.get(target) === animation) running.delete(target);
    };
  }
}

const SELF = (item: HTMLElement): readonly HTMLElement[] => [item];

/** 集合 / 顺序变了:取消旧动画 → 量新位置 → 对有旧位置且移动了的项播反向平移。 */
function flip(container: HTMLElement, prev: Snapshot, order: HTMLElement[], options: FlipLayoutOptions): Snapshot {
  const targetsOf = options.targetsOf ?? SELF;
  for (const item of order) cancelRunning(targetsOf(item));
  const next = measure(container, order);
  if (!options.spec) return next;
  for (const item of order) {
    const before = prev.points.get(item);
    const after = next.points.get(item);
    if (!before || !after) continue;
    const shift = { x: before.x - after.x, y: before.y - after.y };
    if (Math.abs(shift.x) < MIN_SHIFT_PX && Math.abs(shift.y) < MIN_SHIFT_PX) continue;
    play(targetsOf(item), shift, options.spec);
  }
  return next;
}

export function useFlipLayout<E extends HTMLElement = HTMLElement>(options: FlipLayoutOptions): RefObject<E | null> {
  const ownRef = useRef<E | null>(null);
  const ref = (options.containerRef ?? ownRef) as RefObject<E | null>;
  const snapshot = useRef<Snapshot | null>(null);
  const latest = useRef(options);
  const enabled = options.spec !== null;

  // 每次提交后比较项的顺序;只有变了才量尺寸(普通重渲染零开销)。
  useLayoutEffect(() => {
    latest.current = options;
    const container = ref.current;
    if (!container || !enabled) {
      snapshot.current = null;
      return;
    }
    const order = itemsOf(container, options.selector);
    const prev = snapshot.current;
    const suppress = Boolean(options.skip?.(container));
    if (prev && sameOrder(prev.order, order) && !suppress) return;
    snapshot.current = prev && !suppress ? flip(container, prev, order, options) : measure(container, order);
  });

  // 容器尺寸变化后旧位置作废:重新记一次(不播动画)。
  useEffect(() => {
    const container = ref.current;
    if (!container || !enabled || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const current = snapshot.current;
      if (!current) return;
      snapshot.current = measure(container, itemsOf(container, latest.current.selector));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [ref, enabled]);

  return ref;
}
