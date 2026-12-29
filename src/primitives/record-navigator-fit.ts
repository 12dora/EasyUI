"use client";

/**
 * RecordNavigator(逐条导航条)的排版判定:几行、窄时先收哪一项。纯几何量取,不进 React 状态 ——
 * 结果写成导航条根节点上的属性(`data-fit` = `single` / `stacked`,以及 `data-drop-label` 等收项标记),样式按祖先属性生效(`in-data-[…]:`)。
 *
 * 两组:主组 = 〔上一条〕〔下一条〕 计数 位置(组内永不折行、永远在第 1 行最左);副组 = 记录名 + 队列名 + 动作 + 返回(整组同进退)。
 * 收起按钮钉在第 1 行最右。可用宽度 = min(档位上限, 视口 − 2rem)(悬浮)或 min(档位上限, 容器内容宽)(原位),减去表面的边框与内边距。
 *
 * - `auto`:主组 + 副组 + 收起放得下 → 一行;放不下 → 副组整组换到第 2 行(第 2 行记录名可截断到最小宽);第 1 行仍放不下时位置收进读屏文字、再把按钮收成图标;
 *   第 2 行仍放不下时先收队列名、再收动作。
 * - `single`:始终一行,依次:收队列名 → 位置收进读屏文字 → 记录名可截断 → 收记录名 → 按钮收成图标 → 收动作。
 * - `stacked`:始终两行(副组在第 2 行),各行按 `auto` 的第二步收项。
 *
 * 稳定:宽度只取决于保留宽度(计数 / 位置按总数位数占位、记录名定宽槽),换记录不变;内容引起的重算(如「定位」动作出现)只会让 `auto`
 * 从一行变两行、不会变回,导航条最小宽度只增不减(`min-width`,不超过可用宽);视口 / 容器尺寸变化、换队列(保留宽度变了)、字体加载完时从头算。
 * 没有布局的环境(happy-dom)量出 0 → 一行、不收项。
 */

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export type RecordNavigatorLayout = "auto" | "single" | "stacked";

type FitFlag = "drop-label" | "drop-position" | "shrink-caption" | "drop-caption" | "icon-buttons" | "drop-actions";

const FLAGS: readonly FitFlag[] = ["drop-label", "drop-position", "shrink-caption", "drop-caption", "icon-buttons", "drop-actions"];
const SINGLE_STEPS: readonly FitFlag[] = ["drop-label", "drop-position", "shrink-caption", "drop-caption", "icon-buttons", "drop-actions"];
const LINE1_STEPS: readonly FitFlag[] = ["drop-position", "icon-buttons"];
const LINE2_STEPS: readonly FitFlag[] = ["drop-label", "drop-actions"];
/** 记录名可截断时的最小宽度(与样式 `min-w-16` 同值,rem)。 */
const CAPTION_MIN_REM = 4;
/** 余量,px(宽度按亚像素量,这里只防浮点误差)。 */
const SAFETY_PX = 1;

export interface FitOptions {
  layout: RecordNavigatorLayout;
  /** 档位宽度上限(rem):标准 40、紧凑 32。 */
  maxRem: number;
  /** 记录名定宽槽(rem)。 */
  captionRem: number;
  fixed: boolean;
}

interface Parts {
  surface: HTMLElement;
  primary: HTMLElement;
  secondary: HTMLElement | null;
  caption: HTMLElement | null;
  collapse: HTMLElement | null;
  /** 收项标记对应的部件在不在(不在的那一步不用试)。 */
  present: Record<FitFlag, boolean>;
  /** 表面的缩放比(收起动画里 transform 缩小时 < 1),量到的矩形宽除以它还原成布局宽。 */
  scale: number;
}

function partsOf(nav: HTMLElement): Parts | null {
  const q = (part: string) => nav.querySelector<HTMLElement>(`[data-part='${part}']`);
  const surface = q("record-navigator-surface");
  const primary = q("record-navigator-main");
  if (!surface || !primary) return null;
  const caption = q("record-navigator-caption");
  const present: Record<FitFlag, boolean> = {
    "drop-label": q("record-navigator-label") !== null,
    "drop-position": q("record-navigator-position") !== null,
    "shrink-caption": caption !== null,
    "drop-caption": caption !== null,
    "icon-buttons": true,
    "drop-actions": q("record-navigator-actions") !== null,
  };
  const scale = surface.offsetWidth > 0 ? surface.getBoundingClientRect().width / surface.offsetWidth : 1;
  return { surface, primary, secondary: q("record-navigator-detail"), caption, collapse: q("record-navigator-collapse"), present, scale: scale > 0 ? scale : 1 };
}

/** 亚像素布局宽(offsetWidth 取整,累加几项就可能差出几像素)。 */
function widthOf(node: HTMLElement, parts: Parts): number {
  return node.getBoundingClientRect().width / parts.scale;
}

const px = (value: string): number => Number.parseFloat(value) || 0;

function remPx(): number {
  return px(getComputedStyle(document.documentElement).fontSize) || 16;
}

/** 根节点上当前的收项标记(单向增长时从它出发)。 */
function currentFlags(nav: HTMLElement): Set<FitFlag> {
  return new Set(FLAGS.filter((flag) => nav.hasAttribute(`data-${flag}`)));
}

function apply(nav: HTMLElement, fit: "single" | "stacked", flags: ReadonlySet<FitFlag>): void {
  nav.setAttribute("data-fit", fit);
  for (const flag of FLAGS) nav.toggleAttribute(`data-${flag}`, flags.has(flag));
}

/** 不参与排版的子节点(display:none、读屏专用的绝对定位)。 */
function laidOut(node: HTMLElement): boolean {
  const style = getComputedStyle(node);
  return style.display !== "none" && style.position !== "absolute";
}

interface Widths {
  primary: number;
  /** 副组按定宽记录名槽的自然宽度;没有副组为 0。 */
  secondary: number;
  /** 副组在记录名截到最小宽时的宽度。 */
  secondaryMin: number;
  /** 收起按钮 + 它前面的间距;没有为 0。 */
  collapse: number;
  gap: number;
}

function measure(parts: Parts, captionPx: number, rem: number): Widths {
  const gap = px(getComputedStyle(parts.surface).columnGap);
  const collapse = parts.collapse ? widthOf(parts.collapse, parts) + gap : 0;
  let secondary = 0;
  let secondaryMin = 0;
  if (parts.secondary) {
    const innerGap = px(getComputedStyle(parts.secondary).columnGap);
    let count = 0;
    for (const child of Array.from(parts.secondary.children) as HTMLElement[]) {
      if (!laidOut(child)) continue;
      const isCaption = child === parts.caption;
      const width = isCaption ? captionPx : widthOf(child, parts);
      secondary += width;
      secondaryMin += isCaption ? Math.min(captionPx, CAPTION_MIN_REM * rem) : width;
      count += 1;
    }
    const gaps = Math.max(0, count - 1) * innerGap;
    secondary += gaps;
    secondaryMin += gaps;
  }
  return { primary: widthOf(parts.primary, parts), secondary, secondaryMin, collapse, gap };
}

function availableWidth(nav: HTMLElement, surface: HTMLElement, options: FitOptions, rem: number): number {
  let container: number;
  if (options.fixed) container = window.innerWidth - 2 * rem;
  else {
    const parent = nav.parentElement;
    const style = parent ? getComputedStyle(parent) : null;
    container = parent && style ? parent.clientWidth - px(style.paddingLeft) - px(style.paddingRight) : Number.POSITIVE_INFINITY;
  }
  const surfaceStyle = getComputedStyle(surface);
  const chrome = surface.offsetWidth - surface.clientWidth + px(surfaceStyle.paddingLeft) + px(surfaceStyle.paddingRight);
  return Math.min(options.maxRem * rem, container) - chrome - SAFETY_PX;
}

/** 一行时的总宽;`shrinkCaption` 时记录名按最小宽计。 */
function singleNeed(w: Widths, shrinkCaption: boolean): number {
  const secondary = shrinkCaption ? w.secondaryMin : w.secondary;
  return w.primary + (secondary > 0 ? w.gap + secondary : 0) + w.collapse;
}

/** 依次加收项直到 `fits`;`flags` 是起点(单向增长时为当前已收的项),已收的、部件不在的步骤跳过。 */
interface GrowPlan {
  fit: "single" | "stacked";
  steps: readonly FitFlag[];
  fits: () => boolean;
}

function grow(nav: HTMLElement, parts: Parts, flags: Set<FitFlag>, { fit, steps, fits }: GrowPlan): void {
  apply(nav, fit, flags);
  for (const step of steps) {
    if (fits()) return;
    if (flags.has(step) || !parts.present[step]) continue;
    flags.add(step);
    apply(nav, fit, flags);
  }
}

function fitSingle(nav: HTMLElement, parts: Parts, size: Sizing, flags: Set<FitFlag>): void {
  const fits = () => singleNeed(measure(parts, size.captionPx, size.rem), flags.has("shrink-caption")) <= size.avail;
  grow(nav, parts, flags, { fit: "single", steps: SINGLE_STEPS, fits });
}

function fitStacked(nav: HTMLElement, parts: Parts, size: Sizing, flags: Set<FitFlag>): void {
  const line1 = () => {
    const w = measure(parts, size.captionPx, size.rem);
    return w.primary + w.collapse <= size.avail;
  };
  const line2 = () => measure(parts, size.captionPx, size.rem).secondaryMin <= size.avail;
  grow(nav, parts, flags, { fit: "stacked", steps: LINE1_STEPS, fits: line1 });
  grow(nav, parts, flags, { fit: "stacked", steps: LINE2_STEPS, fits: line2 });
}

/** `auto` 且有副组:一行只在不收任何项时成立(放不下就整组换行,不在一行里收项);单向增长时已是两行就不再试一行。 */
function fitAuto(nav: HTMLElement, parts: Parts, size: Sizing, flags: Set<FitFlag>, sticky: boolean): void {
  const wasStacked = sticky && nav.getAttribute("data-fit") === "stacked";
  if (!wasStacked) apply(nav, "single", flags);
  if (wasStacked || flags.size > 0 || singleNeed(measure(parts, size.captionPx, size.rem), false) > size.avail) fitStacked(nav, parts, size, flags);
}

interface Sizing {
  rem: number;
  captionPx: number;
  avail: number;
}

/**
 * 量一次并写回属性。`sticky`:内容引起的重算(非尺寸变化、非换队列)时单向增长 —— 从当前已收的项出发只加不减,
 * `auto` 已经是两行就不再试一行(换记录时行数、收项不来回跳);`sticky=false` 从头算。
 * 返回导航条量完后的宽度(供最小宽度只增不减)。
 */
export function fitRecordNavigator(nav: HTMLElement, options: FitOptions, sticky: boolean): number {
  const parts = partsOf(nav);
  if (!parts) return 0;
  // 没有布局(happy-dom、祖先 display:none):按版式定行数、不收项,等有了布局(尺寸变化)再量。
  if (parts.primary.offsetWidth === 0) {
    apply(nav, options.layout === "stacked" ? "stacked" : "single", new Set());
    return 0;
  }
  const rem = remPx();
  const size: Sizing = { rem, captionPx: options.captionRem * rem, avail: availableWidth(nav, parts.surface, options, rem) };
  const flags = sticky ? currentFlags(nav) : new Set<FitFlag>();
  if (options.layout === "stacked") fitStacked(nav, parts, size, flags);
  else if (options.layout === "single" || !parts.secondary) fitSingle(nav, parts, size, flags);
  else fitAuto(nav, parts, size, flags, sticky);
  return nav.offsetWidth;
}

/**
 * 排版判定的挂接:挂载 / 内容键变化时在绘制前量一次;视口(悬浮)或容器(原位)宽度变化、字体加载完时从头量。
 * `queueKey`(占位与版式)变了视为换队列,同样从头量;其余内容变化只让行数 / 最小宽度单向增长。
 */
export function useRecordNavigatorFit(nav: HTMLElement | null, options: FitOptions, contentKey: string, queueKey: string): void {
  const minWidth = useRef(0);
  const lastQueue = useRef<string | null>(null);
  const latest = useRef(options);
  useLayoutEffect(() => {
    latest.current = options;
  });
  const run = useCallback((node: HTMLElement, reset: boolean) => {
    const { fixed } = latest.current;
    if (reset) {
      minWidth.current = 0;
      node.style.minWidth = "";
    }
    const width = fitRecordNavigator(node, latest.current, !reset);
    if (width > minWidth.current) {
      minWidth.current = width;
      node.style.minWidth = `min(${width}px, ${fixed ? "calc(100vw - 2rem)" : "100%"})`;
    }
  }, []);
  const { layout, maxRem, captionRem, fixed } = options;
  useLayoutEffect(() => {
    if (!nav) return;
    const reset = lastQueue.current !== queueKey;
    lastQueue.current = queueKey;
    run(nav, reset);
  }, [nav, run, contentKey, queueKey, layout, maxRem, captionRem, fixed]);
  useEffect(() => {
    if (!nav) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => run(nav, true));
    };
    let cancelled = false;
    const fonts = typeof document.fonts === "undefined" ? null : document.fonts;
    void fonts?.ready.then(() => {
      if (!cancelled) schedule();
    });
    // 之后才加载的字体(如某条记录名里首次出现的字形触发的子集)同样从头量。
    fonts?.addEventListener("loadingdone", schedule);
    const parent = nav.parentElement;
    let observer: ResizeObserver | null = null;
    // 悬浮版只在视口宽度或根字号变化时从头量:手机地址栏伸缩、软键盘弹出只改高度,不该清掉单向增长的状态。
    let viewport = `${window.innerWidth}|${remPx()}`;
    const onResize = () => {
      const next = `${window.innerWidth}|${remPx()}`;
      if (next === viewport) return;
      viewport = next;
      schedule();
    };
    if (fixed) window.addEventListener("resize", onResize);
    else if (parent && typeof ResizeObserver !== "undefined") {
      let width = parent.clientWidth;
      observer = new ResizeObserver(() => {
        if (parent.clientWidth === width) return;
        width = parent.clientWidth;
        schedule();
      });
      observer.observe(parent);
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      fonts?.removeEventListener("loadingdone", schedule);
      observer?.disconnect();
    };
  }, [nav, fixed, run]);
}
