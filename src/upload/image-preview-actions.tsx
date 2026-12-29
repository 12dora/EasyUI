"use client";

/**
 * ImagePreview 底部工具条(内部模块):缩小 / 放大 / 旋转 / 下载。antd 自带的操作按钮只有英文类型名作读屏名,
 * 这里按文案目录自绘,带 aria-label 与 testId;字形取 Lucide(ISC,见 src/icons/LICENSE-lucide.txt)。
 */
import type { ReactNode } from "react";

import { ICON_STROKE } from "../icons/icon-metrics";
import { partId } from "../primitives/test-id";
import type { ImagePreviewLabels } from "./image-preview-labels";

/** 传给 antd 的 minScale / maxScale,按钮到头时禁用。 */
export const PREVIEW_MIN_SCALE = 1;
export const PREVIEW_MAX_SCALE = 50;

/** antd `actionsRender` 第二个参数里用到的部分。 */
export interface PreviewActionInfo {
  actions: { onZoomIn: () => void; onZoomOut: () => void; onRotateRight: () => void };
  transform: { scale: number };
}

const ZOOM_IN = (
  <>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
    <path d="M11 8v6" />
    <path d="M8 11h6" />
  </>
);
const ZOOM_OUT = (
  <>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
    <path d="M8 11h6" />
  </>
);
const ROTATE = (
  <>
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </>
);
const DOWNLOAD = (
  <>
    <path d="M12 15V3" />
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <path d="m7 10 5 5 5-5" />
  </>
);

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={ICON_STROKE} strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
      {children}
    </svg>
  );
}

interface ActionButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  testId?: string;
  children: ReactNode;
}

function ActionButton({ label, onClick, disabled = false, testId, children }: ActionButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      data-test-id={testId}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink hover:bg-paper-subtle disabled:cursor-not-allowed disabled:text-ink-faint disabled:hover:bg-transparent"
    >
      <Glyph>{children}</Glyph>
    </button>
  );
}

export interface PreviewActionsProps {
  info: PreviewActionInfo;
  labels: ImagePreviewLabels;
  /** 不给则不画「下载」(外网模式)。 */
  onDownload?: () => void;
  canDownload?: boolean;
  testId?: string;
}

export function PreviewActions({ info, labels, onDownload, canDownload = false, testId }: PreviewActionsProps) {
  const { actions, transform } = info;
  return (
    <div className="flex items-center gap-1 rounded-full bg-paper px-2 py-1 shadow-overlay" data-test-id={partId(testId, "actions")}>
      <ActionButton label={labels.zoomOut} onClick={actions.onZoomOut} disabled={transform.scale <= PREVIEW_MIN_SCALE} testId={partId(testId, "zoom-out")}>
        {ZOOM_OUT}
      </ActionButton>
      <ActionButton label={labels.zoomIn} onClick={actions.onZoomIn} disabled={transform.scale >= PREVIEW_MAX_SCALE} testId={partId(testId, "zoom-in")}>
        {ZOOM_IN}
      </ActionButton>
      <ActionButton label={labels.rotate} onClick={actions.onRotateRight} testId={partId(testId, "rotate")}>
        {ROTATE}
      </ActionButton>
      {onDownload ? (
        <ActionButton label={labels.download} onClick={onDownload} disabled={!canDownload} testId={partId(testId, "download")}>
          {DOWNLOAD}
        </ActionButton>
      ) : null}
    </div>
  );
}
