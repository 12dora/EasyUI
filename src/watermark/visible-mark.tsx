"use client";

/**
 * 明水印的 antd 部分(只在 `./watermark/react` 入口里;外壳 / 打印 / enterprise 入口不依赖 antd)。
 *
 * antd `Watermark` 本身就是覆盖层:容器绝对定位铺满 `EasyWatermark` 的外层,水印块由 antd 画成背景并用
 * MutationObserver 防删防改。画好后回调 `onDrawn`,外层据此撤掉 `aria-busy`(打印页等它落定再打印)。
 */
import { Watermark } from "antd";
import { useEffect, useMemo, useRef, type RefObject } from "react";

import { WATERMARK_ROTATE, watermarkStyleKey, type WatermarkVisualStyle } from "./watermark-style";

export interface VisibleMarkProps {
  lines: readonly string[];
  style: WatermarkVisualStyle;
  /** 水印块已画进容器(或已等够帧数)时调用一次。 */
  onDrawn: () => void;
}

/** 等 antd 画好的上限帧数(约 2 秒);到了照样放行,不让打印一直等。 */
const MAX_WAIT_FRAMES = 120;

const CONTAINER_STYLE = { position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" } as const;

/** antd 把水印块追加为容器的子节点,背景图写在行内样式里。 */
function hasMark(container: Element | null): boolean {
  const mark = container?.lastElementChild;
  return mark instanceof HTMLElement && mark.style.backgroundImage !== "";
}

function useDrawnSignal(holder: RefObject<HTMLDivElement | null>, onDrawn: () => void, key: string) {
  const drawnRef = useRef(onDrawn);
  useEffect(() => {
    drawnRef.current = onDrawn;
  }, [onDrawn]);
  useEffect(() => {
    let frames = 0;
    let handle = 0;
    const poll = () => {
      frames += 1;
      if (hasMark(holder.current?.firstElementChild ?? null) || frames >= MAX_WAIT_FRAMES) drawnRef.current();
      else handle = requestAnimationFrame(poll);
    };
    handle = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(handle);
  }, [holder, key]);
}

export function VisibleMark({ lines, style, onDrawn }: VisibleMarkProps) {
  const holder = useRef<HTMLDivElement | null>(null);
  const content = useMemo(() => [...lines], [lines]);
  const font = useMemo(() => ({ color: style.color, fontSize: style.fontSize, fontFamily: style.fontFamily }), [style]);
  const gap = useMemo<[number, number]>(() => [style.gap, style.gap], [style.gap]);
  // 与外层 aria-busy 同一个键:文字、配色、字号或间距变了都重新等画好
  useDrawnSignal(holder, onDrawn, `${lines.join("\n")}#${watermarkStyleKey(style)}`);
  return (
    <div ref={holder} className="contents">
      <Watermark content={content} font={font} rotate={WATERMARK_ROTATE} gap={gap} inherit={false} style={CONTAINER_STYLE} />
    </div>
  );
}
