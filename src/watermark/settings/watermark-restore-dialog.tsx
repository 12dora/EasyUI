"use client";

/**
 * 「水印还原」对话框:还原工具(`WatermarkDecoder`,含解码核与 Worker)按需分包,点「还原」打开时才加载。
 * 对话框关闭即卸载正文,再打开是一份全新的还原工具(上一张截图与结果不残留)。Esc 走 Dialog 的层栈。
 */
import { lazy, Suspense } from "react";

import type { UiLocale } from "../../label-locale";
import { Dialog } from "../../primitives/dialog";
import { Skeleton } from "../../primitives/skeleton";
import type { WatermarkAdapter } from "../adapter";

/** 分包边界:还原工具不进本入口的首包。 */
const LazyWatermarkDecoder = /* @__PURE__ */ lazy(() => import("../decoder").then((module) => ({ default: module.WatermarkDecoder })));

export interface WatermarkRestoreDialogProps {
  open: boolean;
  onClose: () => void;
  resolve: NonNullable<WatermarkAdapter["resolve"]>;
  title: string;
  loadingLabel: string;
  locale?: UiLocale;
  testId: string;
}

function DecoderFallback({ label, testId }: { label: string; testId: string }) {
  return (
    <div role="status" aria-label={label} aria-busy="true" data-test-id={testId}>
      <Skeleton shape="rect" height={160} delayMs={0} />
    </div>
  );
}

export function WatermarkRestoreDialog({ open, onClose, resolve, title, loadingLabel, locale, testId }: WatermarkRestoreDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} size="xl" title={title} locale={locale} testId={testId}>
      <Suspense fallback={<DecoderFallback label={loadingLabel} testId={`${testId}-loading`} />}>
        <LazyWatermarkDecoder resolve={resolve} locale={locale} testId={`${testId}-decoder`} />
      </Suspense>
    </Dialog>
  );
}
