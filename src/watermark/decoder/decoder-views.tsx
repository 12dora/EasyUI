"use client";

import { useEffect, useId, useRef, useState } from "react";

import { partId as part } from "../../primitives/test-id";
import { TabList, TabPanel, type TabDefinition } from "../../primitives/tabs";
import { paintPixels } from "./image-io";
import type { DecodeResult, PixelBuffer } from "./types";
import type { WatermarkDecoderLabels } from "./watermark-decoder-labels";

type ViewKey = "original" | "enhanced" | "folded";

const FRAME = "flex min-h-40 items-center justify-center overflow-auto rounded-md border border-hairline bg-paper-deep p-2";

interface PixelCanvasProps {
  pixels: PixelBuffer;
  label: string;
  /** 折叠砖很小:按整数倍放大、不插值。 */
  pixelated?: boolean;
  testId?: string;
}

/** 把解码管线的像素缓冲画成 `<canvas role="img">`。 */
export function PixelCanvas({ pixels, label, pixelated, testId }: PixelCanvasProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (ref.current) paintPixels(ref.current, pixels);
  }, [pixels]);
  const size = pixelated ? "w-80 max-w-full [image-rendering:pixelated]" : "h-auto max-w-full";
  return <canvas ref={ref} role="img" aria-label={label} className={`block ${size}`} data-test-id={testId} />;
}

export interface DecoderViewsProps {
  /** 原文件 URL。 */
  sourceUrl: string;
  /** 实际送去解码的像素(原图或矫正后)。 */
  decoded: PixelBuffer;
  /** 四角矫正过:原图页签显示矫正后的图。 */
  rectified: boolean;
  result: DecodeResult | null;
  labels: WatermarkDecoderLabels;
  testId?: string;
}

/** 原图(或矫正后)/ 增强(高通 × 权重拉伸图)/ 折叠砖(对齐后的格值图)三个页签;还没解完时后两个禁用。宿主按 `sourceUrl` 设 key,换图回到「原图」页签。 */
export function DecoderViews({ sourceUrl, decoded, rectified, result, labels, testId }: DecoderViewsProps) {
  const idBase = useId();
  const [active, setActive] = useState<ViewKey>("original");
  const current: ViewKey = result ? active : "original";
  const tabs: TabDefinition[] = [
    { key: "original", label: labels.original, testId: part(testId, "tab-original") },
    { key: "enhanced", label: labels.enhanced, disabled: !result, testId: part(testId, "tab-enhanced") },
    { key: "folded", label: labels.folded, disabled: !result, testId: part(testId, "tab-folded") },
  ];
  return (
    <div className="flex min-w-0 flex-col gap-3" data-test-id={testId}>
      <TabList idBase={idBase} aria-label={labels.views} tabs={tabs} activeKey={current} onSelect={(key) => setActive(key as ViewKey)} testId={part(testId, "tabs")} />
      <TabPanel idBase={idBase} activeKey={current} className={FRAME} testId={part(testId, `panel-${current}`)}>
        {current === "original" ? <OriginalView sourceUrl={sourceUrl} decoded={decoded} rectified={rectified} label={labels.original} testId={testId} /> : null}
        {current === "enhanced" && result ? <PixelCanvas pixels={result.enhanced} label={labels.enhanced} testId={part(testId, "enhanced")} /> : null}
        {current === "folded" && result ? <PixelCanvas pixels={result.folded} label={labels.folded} pixelated testId={part(testId, "folded")} /> : null}
      </TabPanel>
    </div>
  );
}

function OriginalView({ sourceUrl, decoded, rectified, label, testId }: { sourceUrl: string; decoded: PixelBuffer; rectified: boolean; label: string; testId?: string }) {
  if (rectified) return <PixelCanvas pixels={decoded} label={label} testId={part(testId, "rectified")} />;
  return <img src={sourceUrl} alt={label} className="block h-auto max-h-[70dvh] max-w-full object-contain" data-test-id={part(testId, "original")} />;
}
