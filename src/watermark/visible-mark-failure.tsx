"use client";

/**
 * 明水印加载失败的提示条:贴在 `EasyWatermark` 包裹层右下角(不占版面、不印),给出「重试」。
 * 覆盖层本身 `aria-hidden` 且不吃指针,所以提示放在覆盖层之外。
 */
import { InlineNotice } from "../primitives/inline-notice";
import { LAYER_Z_CLASS } from "../primitives/layer-tiers";
import type { EasyWatermarkLabels } from "./watermark-labels";

export function VisibleMarkFailure({ labels, onRetry, testId }: { labels: EasyWatermarkLabels; onRetry: () => void; testId?: string }) {
  return (
    <div className={`absolute bottom-3 right-3 max-w-[calc(100%-1.5rem)] print:hidden ${LAYER_Z_CLASS.toast}`}>
      <InlineNotice tone="error" message={labels.loadFailed} actionLabel={labels.retry} onAction={onRetry} testId={testId} />
    </div>
  );
}
