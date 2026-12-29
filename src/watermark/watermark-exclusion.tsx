"use client";

/**
 * 明水印「让位区」:站点明水印铺满外壳,盖在所有内容之上;内容里需要只显示自己水印的区域(设置卡片的预览框)
 * 经 `useWatermarkExclusion` 向最近的 `EasyWatermark` 登记,覆盖层在该区域按 `clip-path` 挖洞,框内只剩草稿的水印。
 *
 * - 不靠 z-index:覆盖层仍是包裹层里的绝对定位层,不与宿主的层叠上下文较劲;外壳里没有 `EasyWatermark`(无上下文)时登记是空操作。
 * - 洞 = 登记节点与所有裁剪祖先(`overflow` 非 `visible`,含半滚出滚动区的情形)及覆盖层自身矩形的交集:
 *   节点被滚出一半,洞只挖可见的那一半,不会把顶栏 / 滚动区外的站点水印也挖掉;完全看不见则不挖。
 * - 不轮询:登记节点与包裹层的尺寸变化经 `useElementSize`(ResizeObserver)触发重算,滚动(捕获阶段,任意滚动区)与窗口缩放经事件触发;
 *   只在洞变化时写 `clip-path`。没有登记时不挂任何监听,撤掉最后一个登记即还原整层。
 * - 打印:`beforeprint` 去掉洞(纸面上站点水印要完整),`afterprint` 按当前位置重新挖。
 * - 洞按 `evenodd` 叠加,**不支持互相重叠的让位区**(重叠处会被填回);预览框这类互不相交的用法没有问题。
 * - 隐水印是肉眼不可见的固定层,不让位,仍盖在让位区上。
 */
import { createContext, useContext, useEffect, useState, type RefObject } from "react";

import { useElementSize } from "../primitives/use-element-size";

export interface WatermarkExclusions {
  /** 登记一个让位节点;返回撤销函数。 */
  register(element: HTMLElement): () => void;
  /** 登记节点或覆盖层的尺寸 / 出现与否变了:立即重算洞。 */
  invalidate(): void;
}

const ExclusionContext = createContext<WatermarkExclusions | null>(null);
export const WatermarkExclusionProvider = ExclusionContext.Provider;

/** 只需要这六个量的矩形(`DOMRect` 满足)。 */
export type RectLike = Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width" | "height">;

function px(value: number): string {
  return `${Math.round(value * 100) / 100}px`;
}

/**
 * 整层减去若干矩形的 `clip-path`(偶奇填充:外框 + 每个洞各走一圈,洞之间都回到原点,连接线重合、面积为零)。
 * 洞用相对覆盖层左上角的 px 坐标;没有有效的洞返回空串。
 */
export function exclusionClipPath(layer: RectLike, holes: readonly RectLike[]): string {
  const rings: string[] = [];
  for (const hole of holes) {
    if (hole.width <= 0 || hole.height <= 0) continue;
    const left = px(hole.left - layer.left);
    const top = px(hole.top - layer.top);
    const right = px(hole.right - layer.left);
    const bottom = px(hole.bottom - layer.top);
    rings.push(`${left} ${top}, ${right} ${top}, ${right} ${bottom}, ${left} ${bottom}, ${left} ${top}, 0 0`);
  }
  return rings.length === 0 ? "" : `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${rings.join(", ")})`;
}

function rectOf(left: number, top: number, right: number, bottom: number): RectLike {
  return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

const clips = (overflow: string): boolean => overflow !== "" && overflow !== "visible";

/** `rect` 与某个裁剪祖先矩形 `box` 求交:只在该祖先真的裁剪的方向上收窄。 */
function clipBy(rect: RectLike, box: RectLike, axes: { x: boolean; y: boolean }): RectLike {
  return rectOf(
    axes.x ? Math.max(rect.left, box.left) : rect.left,
    axes.y ? Math.max(rect.top, box.top) : rect.top,
    axes.x ? Math.min(rect.right, box.right) : rect.right,
    axes.y ? Math.min(rect.bottom, box.bottom) : rect.bottom,
  );
}

const isEmpty = (rect: RectLike): boolean => rect.width <= 0 || rect.height <= 0;

/** 祖先在哪些方向上裁剪内容(`overflow` 非 `visible`)。 */
function clipAxes(parent: HTMLElement): { x: boolean; y: boolean } {
  const style = getComputedStyle(parent);
  return { x: clips(style.overflowX || style.overflow), y: clips(style.overflowY || style.overflow) };
}

/** 向上找下一个祖先;到 `<body>` / `<html>` 或没有父级时返回 `null`。 */
function nextClipParent(node: HTMLElement): HTMLElement | null {
  const parent = node.parentElement;
  return parent === document.body || parent === document.documentElement ? null : parent;
}

/**
 * `element` 实际可见的那部分矩形:自己的边框盒依次与覆盖层、每个裁剪祖先(`overflow` 非 `visible`,到 `<body>` 为止)求交;
 * 交集为空(完全滚出 / 被裁掉)返回 `null`。
 */
export function visibleRect(element: HTMLElement, layer: RectLike): RectLike | null {
  let rect: RectLike = clipBy(element.getBoundingClientRect(), layer, { x: true, y: true });
  for (let parent = nextClipParent(element); parent; parent = nextClipParent(parent)) {
    const axes = clipAxes(parent);
    if (axes.x || axes.y) rect = clipBy(rect, parent.getBoundingClientRect(), axes);
    if (isEmpty(rect)) return null;
  }
  return isEmpty(rect) ? null : rect;
}

/** 窗口 / 文档级触发源:滚动(捕获阶段,任何滚动区)、窗口缩放。返回撤监听。 */
function listenViewportChanges(onChange: () => void): () => void {
  document.addEventListener("scroll", onChange, { capture: true, passive: true });
  window.addEventListener("resize", onChange);
  return () => {
    document.removeEventListener("scroll", onChange, { capture: true });
    window.removeEventListener("resize", onChange);
  };
}

/**
 * 让位登记表:有登记才挂监听(滚动 / 缩放 / 打印),把挖洞写到 `getLayer()` 当前的覆盖层上。
 * 尺寸变化由 `invalidate()` 触发(钩子经 `useElementSize` 驱动),这里没有定时器也没有逐帧轮询。
 */
export function createExclusionRegistry(getLayer: () => HTMLElement | null): WatermarkExclusions {
  const elements = new Set<HTMLElement>();
  let applied: { layer: HTMLElement; clip: string } | null = null;
  let printing = false;
  let stop: (() => void) | null = null;

  const clear = () => {
    applied?.layer.style.removeProperty("clip-path");
    applied = null;
  };
  const sync = () => {
    const layer = getLayer();
    if (!layer || printing) return;
    const layerRect = layer.getBoundingClientRect();
    const holes = [...elements].map((element) => visibleRect(element, layerRect)).filter((rect): rect is RectLike => rect !== null);
    const clip = exclusionClipPath(layerRect, holes);
    if (applied?.layer === layer && applied.clip === clip) return;
    if (applied && applied.layer !== layer) clear();
    if (clip === "") layer.style.removeProperty("clip-path");
    else layer.style.setProperty("clip-path", clip);
    applied = { layer, clip };
  };
  const beforePrint = () => {
    printing = true;
    clear();
  };
  const afterPrint = () => {
    printing = false;
    sync();
  };
  const start = () => {
    const stopViewport = listenViewportChanges(sync);
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    stop = () => {
      stopViewport();
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  };

  return {
    register(element) {
      elements.add(element);
      if (elements.size === 1) start();
      sync();
      return () => {
        elements.delete(element);
        if (elements.size > 0) {
          sync();
          return;
        }
        stop?.();
        stop = null;
        printing = false;
        clear();
      };
    },
    invalidate() {
      if (elements.size > 0) sync();
    },
  };
}

/**
 * `EasyWatermark` 用:建一份与覆盖层绑定的让位登记表(整个生命周期一份)。
 * 包裹层尺寸(覆盖层铺满它)变化、覆盖层出现 / 消失(`layerShown`)时重算。
 */
export function useExclusionRegistry(wrapperRef: RefObject<HTMLElement | null>, layerRef: RefObject<HTMLElement | null>, layerShown: boolean): WatermarkExclusions {
  const [registry] = useState(() => createExclusionRegistry(() => layerRef.current));
  const { width, height } = useElementSize(wrapperRef, { box: "border", hysteresis: 0.01 });
  useEffect(() => {
    registry.invalidate();
  }, [registry, width, height, layerShown]);
  return registry;
}

/** 内容用:`ref` 指向的节点登记为让位区(祖先没有 `EasyWatermark` 时什么也不做);节点尺寸变化时重算。 */
export function useWatermarkExclusion(ref: RefObject<HTMLElement | null>, enabled = true): void {
  const registry = useContext(ExclusionContext);
  const active = Boolean(registry) && enabled;
  const { width, height } = useElementSize(ref, { box: "border", hysteresis: 0.01, enabled: active });
  useEffect(() => {
    const element = ref.current;
    if (!registry || !element || !enabled) return;
    return registry.register(element);
  }, [registry, ref, enabled]);
  useEffect(() => {
    if (active) registry?.invalidate();
  }, [registry, active, width, height]);
}
