"use client";

/**
 * 预览:一块示意页面,外面包的就是生产用的 `EasyWatermark`(只开明水印,不挂隐水印、不取会话)。
 * 深浅 / 字号 / 间距 / 配色都走真实覆盖层的同一个样式解析,预览与上线效果不会是两套公式。
 * 预览框向外层的站点明水印登记为让位区(`useWatermarkExclusion`):框内只有草稿的水印,站点水印在框外照常铺满;
 * 外壳里没有站点水印时登记什么也不做。站点的隐水印肉眼不可见,不让位。
 */
import { useRef } from "react";

import { EasyWatermark } from "../easy-watermark";
import { useWatermarkExclusion } from "../watermark-exclusion";
import type { WatermarkIdentity, WatermarkSettings } from "../types";
import type { WatermarkSettingsLabels } from "./watermark-settings-labels";

/** 示意页面里的几行占位条(宽度不同,像正文)。 */
const SAMPLE_ROWS = ["w-3/4", "w-full", "w-5/6", "w-2/3", "w-full", "w-1/2"] as const;

function SamplePage() {
  return (
    <div className="space-y-3 p-4" aria-hidden="true">
      {SAMPLE_ROWS.map((width, index) => (
        <div key={`${index}-${width}`} className={`h-2 rounded-full bg-ink/[0.06] ${width}`} />
      ))}
    </div>
  );
}

export interface WatermarkSettingsPreviewProps {
  labels: WatermarkSettingsLabels;
  draft: WatermarkSettings;
  identity: WatermarkIdentity;
  testId: string;
}

export function WatermarkSettingsPreview({ labels, draft, identity, testId }: WatermarkSettingsPreviewProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  useWatermarkExclusion(frameRef);
  return (
    <div className="min-w-0" data-test-id={`${testId}-preview`}>
      <p className="text-caption text-ink-soft">{labels.preview}</p>
      <div ref={frameRef} className="relative mt-1 h-56 overflow-hidden rounded-[var(--radius-control,6px)] border border-hairline bg-paper">
        {draft.visibleEnabled ? (
          <EasyWatermark settings={draft} identity={identity} invisible={false} className="h-full" testId={`${testId}-preview-mark`}>
            <SamplePage />
          </EasyWatermark>
        ) : (
          <div className="flex h-full items-center justify-center">
            <span className="text-caption text-ink-faint">{labels.previewOff}</span>
          </div>
        )}
      </div>
    </div>
  );
}
