"use client";

import { useState, type CSSProperties } from "react";
import { useElementSize } from "../primitives/use-element-size";

export interface SheetFit {
  /** 挂在画布上(量可用宽度)。 */
  canvasRef: (element: HTMLDivElement | null) => void;
  /** 挂在纸面上(量未缩放的纸宽纸高;transform 不改变布局尺寸,不会自激)。 */
  sheetRef: (element: HTMLElement | null) => void;
  /** 纸面放不下时 `scaled`,否则 undefined。 */
  fit: "scaled" | undefined;
  /** 缩放比例与缩放后占位尺寸(只在屏幕媒体下由 print.css 读取,打印不受影响)。 */
  style: CSSProperties | undefined;
}

/** 缩放比例保留三位小数,吸收亚像素抖动。 */
function fitScale(available: number, natural: number): number {
  if (available <= 0 || natural <= 0 || natural <= available) return 1;
  return Math.floor((available / natural) * 1000) / 1000;
}

/**
 * 整张纸面在窄屏上等比缩小到画布宽度(不横向滚动),占位高度同步缩小,打印版面不变。
 * `enabled = false`(文档形态,窄屏下纸面随宽度重排)时不观察。
 */
export function useSheetFit(enabled: boolean): SheetFit {
  const [canvas, setCanvas] = useState<HTMLDivElement | null>(null);
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  const available = useElementSize(canvas, { enabled, axis: "width" });
  const natural = useElementSize(sheet, { enabled });
  const scale = enabled ? fitScale(available.width, natural.width) : 1;
  if (scale >= 1) return { canvasRef: setCanvas, sheetRef: setSheet, fit: undefined, style: undefined };
  const style = {
    "--print-fit-scale": String(scale),
    "--print-fit-width": `${Math.round(natural.width * scale)}px`,
    "--print-fit-height": `${Math.round(natural.height * scale)}px`,
  } as CSSProperties;
  return { canvasRef: setCanvas, sheetRef: setSheet, fit: "scaled", style };
}
