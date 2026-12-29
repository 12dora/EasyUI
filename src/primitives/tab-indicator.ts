"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Ref } from "react";

import { measureStamp, useMeasureGate } from "./measure-gate";
import { useElementSize, useElementSizeVersion } from "./use-element-size";

/**
 * The single sliding indicator for `TabList` (all variants, both axes).
 *
 * `underline` / `plain`: a line along the bottom edge (horizontal) or the start
 * edge (vertical). `pill`: the active tab's background box. Both read the same
 * metrics: position + length along the axis, and the box on the cross axis.
 * Measurement is split from rendering so the placement rule stays a pure,
 * testable function (`tabIndicatorMetrics`) and the hook only wires DOM reads.
 */

export type TabIndicatorAxis = "x" | "y";

/** Where the indicator sits inside the strip, in px: along `axis` and across it (the pill box). */
export interface TabIndicatorMetrics {
  readonly axis: TabIndicatorAxis;
  readonly offset: number;
  readonly size: number;
  readonly crossOffset: number;
  readonly crossSize: number;
}

/** One tab's box inside the strip (`offsetLeft` / `offsetTop` / `offsetWidth` / `offsetHeight`). */
export interface TabRect {
  readonly key: string;
  readonly left: number;
  readonly width: number;
  /** `offsetTop`; on a horizontal strip, tabs on different rows mean the strip wrapped. */
  readonly top?: number;
  /** `offsetHeight`; the indicator length on a vertical strip, the pill height on a horizontal one. */
  readonly height?: number;
}

/**
 * A wrapped strip has no single edge to slide along: horizontal tabs must share
 * one row (`top`), vertical tabs one column (`left`).
 */
function isSingleLine(rects: readonly TabRect[], axis: TabIndicatorAxis): boolean {
  const cross = (rect: TabRect) => (axis === "x" ? rect.top ?? 0 : rect.left);
  const first = rects[0] ? cross(rects[0]) : 0;
  return rects.every((rect) => cross(rect) === first);
}

/**
 * Pick the indicator position from the measured tab boxes.
 *
 * Returns null when `activeKey` is not on the strip (permission-filtered tabs,
 * stale deep links, a tab moved into the overflow menu) or the active tab has
 * no extent yet (first frame, a `display:none` ancestor) — callers hide the
 * indicator instead of flashing a zero-length line or sliding it in from 0.
 * Also null when the tabs wrap onto more than one row / column.
 */
export function tabIndicatorMetrics(rects: readonly TabRect[], activeKey: string, axis: TabIndicatorAxis = "x"): TabIndicatorMetrics | null {
  const active = rects.find((rect) => rect.key === activeKey);
  if (!active || !isSingleLine(rects, axis)) return null;
  const metrics = axis === "x" ? horizontalBox(active) : verticalBox(active);
  return metrics.size > 0 ? metrics : null;
}

function horizontalBox(rect: TabRect): TabIndicatorMetrics {
  return { axis: "x", offset: rect.left, size: rect.width, crossOffset: rect.top ?? 0, crossSize: rect.height ?? 0 };
}

function verticalBox(rect: TabRect): TabIndicatorMetrics {
  return { axis: "y", offset: rect.top ?? 0, size: rect.height ?? 0, crossOffset: rect.left, crossSize: rect.width };
}

const METRIC_FIELDS = ["axis", "offset", "size", "crossOffset", "crossSize"] as const;

function sameMetrics(a: TabIndicatorMetrics | null, b: TabIndicatorMetrics | null): boolean {
  if (a === null || b === null) return a === b;
  return METRIC_FIELDS.every((field) => a[field] === b[field]);
}

/** 条上的触发器(TabList 的页签);SegmentedToggle 传自己的选项选择器。 */
export const TAB_SELECTOR = '[role="tab"]';

/** Read tab boxes from the DOM; buttons render in `keys` order. */
export function readTabRects(strip: HTMLElement, keys: readonly string[], selector: string = TAB_SELECTOR): TabRect[] {
  const rects: TabRect[] = [];
  strip.querySelectorAll<HTMLElement>(selector).forEach((button, index) => {
    const key = keys[index];
    if (key === undefined) return;
    rects.push({ key, left: button.offsetLeft, width: button.offsetWidth, top: button.offsetTop, height: button.offsetHeight });
  });
  return rects;
}

/** The tab buttons on the strip, in DOM (= `keys`) order. */
function tabNodes(strip: HTMLElement, selector: string): HTMLElement[] {
  return Array.from(strip.querySelectorAll<HTMLElement>(selector));
}

function sameNodes(a: readonly HTMLElement[], b: readonly HTMLElement[]): boolean {
  return a.length === b.length && a.every((node, index) => node === b[index]);
}

/** 指示条要落到哪一项上,以及决定它位置的全部输入。 */
export interface TabIndicatorTarget {
  /** 条上触发器的 key(按渲染顺序)。 */
  readonly keys: readonly string[];
  readonly activeKey: string;
  readonly axis: TabIndicatorAxis;
  /** 为真时保留上一次的位置不重测(选中项暂时不在条上、马上回来)。 */
  readonly hold?: boolean;
  /** 触发器选择器,缺省 `[role="tab"]`。 */
  readonly selector?: string;
  /** 文字之外会改变触发器几何的数据(类名、禁用、尺寸档……);变了就重量。 */
  readonly signature?: string;
}

function useFontsReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void document.fonts?.ready
      .then(() => {
        if (alive) setReady(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return ready;
}

/**
 * 量指示条位置,只在几何可能变化时量(`useMeasureGate`):条节点、key、选中项、方向、`hold`、
 * 条的尺寸快照(`useElementSize`:侧栏收起、工作区缩放)与每个页签各自的盒子(`useElementSizeVersion`:任一页签自己变宽 —— 选中项之前的变宽会推动它)、
 * 网页字体就绪(回退字体与最终字体宽度不同)、`signature`,以及条上的文字(计数药丸后到)。父级无关的重渲染不读布局。
 * 结果相同时保留原对象。`hold` 时不重量:选中页签正从溢出菜单回到条上,这一帧量不到它,保持原位,下一帧量到后滑过去。
 */
function useIndicatorMetrics(strip: HTMLElement | null, target: TabIndicatorTarget): TabIndicatorMetrics | null {
  const { keys, activeKey, axis, hold = false, selector = TAB_SELECTOR, signature = "" } = target;
  const [metrics, setMetrics] = useState<TabIndicatorMetrics | null>(null);
  // 条上全部触发器(稳定数组引用:节点不变就不换,免得每次渲染重新观察)。
  const [tabs, setTabs] = useState<readonly HTMLElement[]>([]);
  const fontsReady = useFontsReady();
  const stripSize = useElementSize(strip, { box: "border" });
  // 逐个页签比较(不是总和):前一个变宽、后一个同时变窄时总和不变,选中页签却移动了。
  const tabsVersion = useElementSizeVersion(tabs, { box: "border", shared: true });
  const stamp = measureStamp([keys.join("\u0000"), activeKey, axis, hold, selector, signature, stripSize.width, stripSize.height, tabsVersion, fontsReady]);
  useMeasureGate(strip, stamp, () => {
    if (!strip) return;
    const nodes = tabNodes(strip, selector);
    setTabs((current) => (sameNodes(current, nodes) ? current : nodes));
    if (hold) return;
    const next = tabIndicatorMetrics(readTabRects(strip, keys, selector), activeKey, axis);
    setMetrics((current) => (sameMetrics(current, next) ? current : next));
  });
  return metrics;
}

/**
 * Measure the indicator and keep transitions off until the first placement.
 *
 * Entering is not a state change — a TabList mounting with a new page (client
 * navigation), or the indicator reappearing after it had no place on the strip —
 * so it lands without animation and transitions switch on a frame later; only
 * a selection change inside the same placed instance slides it.
 */
export function useTabIndicator(strip: HTMLElement | null, target: TabIndicatorTarget) {
  const metrics = useIndicatorMetrics(strip, target);
  const [animate, setAnimate] = useState(false);
  const placed = useRef(false);

  // 指示条消失(激活页签不在条上、条被隐藏、页签折行)后再出现,同样是「进场」:原地落位,不从 0 长出来。
  // 用 layout effect:消失那次提交在绘制前就撤掉过渡类,紧接着的再出现不会带着旧类名走过渡。
  useLayoutEffect(() => {
    if (metrics !== null) return;
    placed.current = false;
    setAnimate(false);
  }, [metrics]);

  useEffect(() => {
    if (metrics === null || placed.current) return;
    const enable = () => {
      placed.current = true;
      setAnimate(true);
    };
    // Place and enable the transition on separate frames: setting transform and
    // transition in the same frame still animates. `placed` flips inside the
    // callback so a re-measure that cancels this frame schedules a new one.
    if (typeof window.requestAnimationFrame !== "function") {
      enable();
      return;
    }
    const frame = window.requestAnimationFrame(enable);
    return () => window.cancelAnimationFrame(frame);
  }, [metrics]);

  return { metrics, animate };
}

function assignRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (typeof ref === "function") ref(node);
  else if (ref) (ref as { current: T | null }).current = node;
}

/**
 * Track the tablist element in state (the indicator measures it) while still
 * forwarding it to the host's `ref`. The callback ref is stable so an
 * inline host ref does not re-attach every render; a swapped `ref` is
 * detached and the new one receives the current node.
 */
export function useForwardedStripRef(forwarded: Ref<HTMLDivElement> | undefined) {
  const [strip, setStrip] = useState<HTMLDivElement | null>(null);
  const hostRef = useRef(forwarded);
  useLayoutEffect(() => {
    if (hostRef.current === forwarded) return;
    assignRef(hostRef.current, null);
    hostRef.current = forwarded;
    assignRef(forwarded, strip);
  }, [forwarded, strip]);
  const attach = useCallback((node: HTMLDivElement | null) => {
    setStrip(node);
    assignRef(hostRef.current, node);
  }, []);
  return [strip, attach] as const;
}
