"use client";

import { useEffect, useRef, useState } from "react";

import { FLOAT_AVOID_ATTRIBUTE, scrollContainerOf } from "./form-footer-scroll-padding";

/**
 * 悬浮条(RecordNavigator)要让开的「底部障碍物」有多高,像素;没有要让的时是 0。
 *
 * 几何口径,不读高度变量:吸底栏只有吸附在视口底边时「高度 = 占用」;滚到底时它脱离吸附、停在更高处
 * (卡片内边距 + 主区底内边距 + AppShell 版权页脚都在它下面),只按高度抬就会压住它的按钮。所以直接量:
 * 每个可见、与悬浮条横向相交、且会落进悬浮条所在高度带的障碍物,要求抬升 = 视口底 − 障碍物顶边;取最大。
 * 抬升后悬浮条的高度带上移,可能碰到更上面的障碍物,所以迭代到不再变化(障碍物数 + 1 次封顶)。
 *
 * 障碍物 = 滚动容器里带 `data-easy-float-avoid` 的节点(吸底的 FormFooter / SaveBar、AppShell 版权页脚;宿主自建的底栏也可加)。
 * 重算时机:任一层滚动(document 捕获,passive,按帧合并)、窗口尺寸、障碍物 / 容器 / 悬浮条尺寸(ResizeObserver)、
 * 障碍物挂上 / 卸下(MutationObserver,只看子节点与标记属性)。没有布局的环境(jsdom / happy-dom)量出 0 → 不抬。
 *
 * `anchor` 是留在原位置的节点(找滚动容器用);`target` 是当前显示的悬浮元素(展开时是导航条,收起时是停靠标签),
 * 用它的横向范围、高度与当前底边判断与谁相交。
 */
export const FLOAT_AVOID_SELECTOR = `[${FLOAT_AVOID_ATTRIBUTE}]:not([${FLOAT_AVOID_ATTRIBUTE}="false"])`;

/** 悬浮条与障碍物之间、以及无障碍物时离视口底的基础间距(与 CSS 的 1rem 同值)。 */
const GAP_PX = 16;

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

/**
 * 纯函数:`viewport` 视口高,`target` 悬浮条盒,`base` 悬浮条不抬时离视口底的距离(含手机底栏 / 安全区),`obstacles` 障碍物盒。
 * 悬浮条底边 = max(base, GAP + lift);返回 lift(向上取整的像素),封顶到悬浮条顶边不出视口(障碍物很高 / 视口很矮时)。
 */
export function floatAvoidLift(viewport: number, target: Box, base: number, obstacles: readonly Box[]): number {
  if (target.width <= 0 || target.height <= 0 || viewport <= 0) return 0;
  const candidates = obstacles.filter((box) => box.width > 0 && box.height > 0 && box.left < target.right && box.right > target.left);
  let lift = 0;
  for (let round = 0; round <= candidates.length; round += 1) {
    const bandTop = viewport - Math.max(base, GAP_PX + lift) - target.height;
    let next = lift;
    for (const box of candidates) {
      if (box.bottom > bandTop && box.top < viewport) next = Math.max(next, viewport - box.top);
    }
    if (next === lift) break;
    lift = next;
  }
  return Math.min(Math.ceil(lift), Math.max(0, Math.floor(viewport - target.height - GAP_PX)));
}

/** 有界滚动容器里被裁掉的部分看不见,不算障碍物:按容器的可视范围截取(容器没有布局时不截)。 */
function clipTo(box: Box, clip: Box | null): Box {
  if (!clip || clip.height <= 0) return box;
  const top = Math.max(box.top, clip.top);
  const bottom = Math.min(box.bottom, clip.bottom);
  return { left: box.left, right: box.right, width: box.width, top, bottom, height: Math.max(0, bottom - top) };
}

function documentScroller(element: HTMLElement): boolean {
  return element === document.scrollingElement || element === document.documentElement || element === document.body;
}

/** 按帧合并的调度:同一帧里多次触发只量一次。没有 rAF 的环境退回 16ms 定时器。 */
function frameScheduler(run: () => void): { schedule: () => void; cancel: () => void } {
  const raf = typeof requestAnimationFrame === "function";
  let handle: number | null = null;
  const fire = () => {
    handle = null;
    run();
  };
  return {
    schedule: () => {
      if (handle !== null) return;
      handle = raf ? requestAnimationFrame(fire) : (setTimeout(fire, 16) as unknown as number);
    },
    cancel: () => {
      if (handle === null) return;
      if (raf) cancelAnimationFrame(handle);
      else clearTimeout(handle);
      handle = null;
    },
  };
}

/** 观察一组会变的节点的尺寸(障碍物挂上 / 卸下时增删);没有 ResizeObserver 的环境什么都不做。 */
function resizeWatcher(onResize: () => void): { track: (elements: readonly Element[]) => void; disconnect: () => void } {
  if (typeof ResizeObserver === "undefined") return { track: () => undefined, disconnect: () => undefined };
  const observer = new ResizeObserver(onResize);
  let tracked = new Set<Element>();
  return {
    track: (elements) => {
      const next = new Set(elements);
      for (const element of tracked) if (!next.has(element)) observer.unobserve(element);
      for (const element of next) if (!tracked.has(element)) observer.observe(element);
      tracked = next;
    },
    disconnect: () => observer.disconnect(),
  };
}

interface WatchArgs {
  scroller: HTMLElement;
  floating: HTMLElement;
  measure: (obstacles: readonly Box[]) => void;
}

/** 接上全部重算时机,返回清理函数。滚动在 document 上捕获(任一层滚动容器都算,scroll 不冒泡),passive,量在下一帧做。 */
function watchFloatAvoid({ scroller, floating, measure }: WatchArgs): () => void {
  const whole = documentScroller(scroller);
  const searchRoot: ParentNode = whole ? document : scroller;
  const resize = resizeWatcher(() => frames.schedule());
  const run = () => {
    const obstacles = Array.from(searchRoot.querySelectorAll<HTMLElement>(FLOAT_AVOID_SELECTOR));
    resize.track([scroller, floating, ...obstacles]);
    const clip = whole ? null : scroller.getBoundingClientRect();
    measure(obstacles.map((element) => clipTo(element.getBoundingClientRect(), clip)));
  };
  const frames = frameScheduler(run);
  const schedule = frames.schedule;
  document.addEventListener("scroll", schedule, { passive: true, capture: true });
  window.addEventListener("resize", schedule, { passive: true });
  const mutations = typeof MutationObserver === "undefined" ? null : new MutationObserver(schedule);
  mutations?.observe(whole ? document.body : scroller, { childList: true, subtree: true, attributes: true, attributeFilter: [FLOAT_AVOID_ATTRIBUTE, "hidden"] });
  // 首次同步量一次:挂上就让开,不等第一次滚动。
  run();
  return () => {
    frames.cancel();
    document.removeEventListener("scroll", schedule, { capture: true });
    window.removeEventListener("resize", schedule);
    resize.disconnect();
    mutations?.disconnect();
  };
}

export function useFloatAvoidLift(anchor: HTMLElement | null, target: HTMLElement | null, enabled = true): number {
  const [lift, setLift] = useState(0);
  const applied = useRef(0);
  const base = useRef(GAP_PX);
  useEffect(() => {
    if (!anchor || !target || !enabled) {
      applied.current = 0;
      setLift(0);
      return undefined;
    }
    const floating = target;
    const measure = (obstacles: readonly Box[]) => {
      const viewport = window.innerHeight;
      const box = floating.getBoundingClientRect();
      // 当前底边离视口底的距离 = max(基础, GAP + 已抬):没抬、比已抬还高(基础更大)或比记下的基础还低(底栏 / 安全区变小)时,
      // 它就是(或不小于)基础距离。量的是不做变换的定位外壳,收起 / 展开动画途中不变。
      const gap = viewport - box.bottom;
      if (box.height > 0 && (applied.current === 0 || gap > GAP_PX + applied.current + 0.5 || gap < base.current)) base.current = gap;
      const next = floatAvoidLift(viewport, box, base.current, obstacles);
      if (next === applied.current) return;
      applied.current = next;
      setLift(next);
    };
    return watchFloatAvoid({ scroller: scrollContainerOf(anchor), floating, measure });
  }, [anchor, target, enabled]);
  return lift;
}
