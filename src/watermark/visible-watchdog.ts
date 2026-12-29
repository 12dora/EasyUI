"use client";

/**
 * 明水印覆盖层看门狗(与隐水印共用 `layer-watchdog.ts`):
 * 覆盖层被移除记为 `removed`,被隐藏记为 `hidden`,发现异常时恢复节点与关键行内样式并回调 `onTamper`(同一原因在恢复前只报一次)。
 * 通过 DOM 观察器、页面可见性切换及周期性兜底复查(页面在后台时暂停)检测状态变化。
 * antd 自带的水印块保护仍由 antd 负责。
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

import { LAYER_WATCHDOG_FALLBACK_MS, hiddenByComputedStyle, removedNode, startLayerWatchdog, type ObservedTarget } from "./layer-watchdog";
import type { WatermarkTamperReason } from "./types";

const FORCED_STYLE = [
  ["display", "block"],
  ["visibility", "visible"],
  ["opacity", "1"],
] as const;

/** 把关键显示属性写成行内 `!important`。 */
export function hardenVisibleLayer(layer: HTMLElement): void {
  for (const [property, value] of FORCED_STYLE) layer.style.setProperty(property, value, "important");
}

/** 行内的关键显示声明是否仍是写死的值且带 `!important`。 */
function forcedStyleIntact(layer: HTMLElement): boolean {
  return FORCED_STYLE.every(([property, value]) => layer.style.getPropertyValue(property) === value && layer.style.getPropertyPriority(property) === "important");
}

/** 覆盖层的篡改情况;完好返回 null。行内声明被动过也算 `hidden`(即使此刻计算样式仍可见)。 */
export function visibleLayerTamper(layer: HTMLElement, wrapper: HTMLElement): WatermarkTamperReason | null {
  if (!layer.isConnected || layer.parentNode !== wrapper) return "removed";
  return !forcedStyleIntact(layer) || hiddenByComputedStyle(layer) ? "hidden" : null;
}

interface WatchdogInput {
  layerRef: RefObject<HTMLElement | null>;
  wrapperRef: RefObject<HTMLElement | null>;
  /** 覆盖层是否应当存在(`settings.visibleEnabled`)。 */
  active: boolean;
  onTamper?: (reason: WatermarkTamperReason) => void;
}

function restore(layer: HTMLElement, wrapper: HTMLElement): void {
  if (layer.parentNode !== wrapper) wrapper.appendChild(layer);
  hardenVisibleLayer(layer);
}

/** 观察目标:包裹层的直接子节点(覆盖层被移走)与覆盖层自身的 style / class(被藏起)。 */
function visibleTargets(layer: HTMLElement | null, wrapper: HTMLElement | null): ObservedTarget[] {
  const targets: ObservedTarget[] = [];
  if (wrapper) targets.push([wrapper, { childList: true }]);
  if (layer) targets.push([layer, { attributes: true, attributeFilter: ["style", "class"] }]);
  return targets;
}

export function useVisibleLayerWatchdog({ layerRef, wrapperRef, active, onTamper }: WatchdogInput): void {
  const tamperRef = useRef(onTamper);
  useEffect(() => {
    tamperRef.current = onTamper;
  }, [onTamper]);
  useLayoutEffect(() => {
    if (active && layerRef.current) hardenVisibleLayer(layerRef.current);
  }, [active, layerRef]);
  useEffect(() => {
    if (!active) return;
    return startLayerWatchdog({
      inspect: () => {
        const layer = layerRef.current;
        const wrapper = wrapperRef.current;
        // 整个包裹层都不在文档里(宿主已撤掉)时没有可恢复的
        if (!layer || !wrapper || !wrapper.isConnected) return undefined;
        return visibleLayerTamper(layer, wrapper);
      },
      restore: () => {
        if (layerRef.current && wrapperRef.current) restore(layerRef.current, wrapperRef.current);
      },
      targets: () => visibleTargets(layerRef.current, wrapperRef.current),
      // 包裹层的子节点变动只认覆盖层被移走;宿主内容增删不触发检查
      relevant: (record) => record.target !== wrapperRef.current || (layerRef.current !== null && removedNode(record, layerRef.current)),
      onTamper: (reason) => tamperRef.current?.(reason),
      fallbackMs: LAYER_WATCHDOG_FALLBACK_MS,
    });
  }, [active, layerRef, wrapperRef]);
}
