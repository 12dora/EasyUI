"use client";

import type { ReactNode } from "react";
import { Icon } from "../icons/icon";
import { Button } from "../primitives/button";
import { formatPdfLabel } from "./pdf-model";
import type { PdfPreviewLabels } from "./pdf-preview-labels";
import { partId } from "../primitives/test-id";

export interface PdfToolbarProps {
  labels: PdfPreviewLabels;
  testId?: string;
  /** 文档未就绪时 0:翻页与缩放全部不可用。 */
  numPages: number;
  page: number;
  /** 当前生效的缩放百分比。 */
  percent: number;
  fit: boolean;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onPage: (page: number) => void;
  onZoom: (direction: "in" | "out") => void;
  onFit: () => void;
  /** 查找开关(`find` 打开时给);null = 不显示。 */
  find?: { open: boolean; onToggle: () => void } | null;
  /** 全屏开关;null = 不显示(宿主关了 `fullscreen` 或浏览器不支持)。 */
  fullscreen?: { active: boolean; onToggle: () => void } | null;
  actions?: ReactNode;
}

function FindToggle({ labels, testId, numPages, find }: Pick<PdfToolbarProps, "labels" | "testId" | "numPages"> & { find: NonNullable<PdfToolbarProps["find"]> }) {
  return (
    <Button
      iconOnly
      variant={find.open ? "outline" : "ghost"}
      size="sm"
      aria-label={labels.find}
      title={labels.find}
      aria-pressed={find.open}
      aria-keyshortcuts="Control+F Meta+F"
      disabled={numPages === 0}
      onClick={find.onToggle}
      testId={partId(testId, "find")}
    >
      <Icon glyph="search" />
    </Button>
  );
}

function FullscreenToggle({ labels, testId, fullscreen }: Pick<PdfToolbarProps, "labels" | "testId"> & { fullscreen: NonNullable<PdfToolbarProps["fullscreen"]> }) {
  const label = fullscreen.active ? labels.exitFullscreen : labels.fullscreen;
  return (
    <Button iconOnly variant="ghost" size="sm" aria-label={label} title={label} aria-keyshortcuts="F" onClick={fullscreen.onToggle} testId={partId(testId, "fullscreen")}>
      <Icon glyph={fullscreen.active ? "minimize" : "maximize"} />
    </Button>
  );
}

function PageControls({ labels, testId, numPages, page, onPage }: Pick<PdfToolbarProps, "labels" | "testId" | "numPages" | "page" | "onPage">) {
  const ready = numPages > 0;
  return (
    <div className="flex items-center gap-1">
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.prevPage} title={labels.prevPage} disabled={!ready || page <= 1} onClick={() => onPage(page - 1)} testId={partId(testId, "prev")}>
        <Icon glyph="chevronLeft" />
      </Button>
      <span className="min-w-14 text-center text-body tabular-nums text-ink" aria-live="polite" data-test-id={partId(testId, "counter")}>
        {ready ? formatPdfLabel(labels.pageCounter, { page, pages: numPages }) : "–"}
      </span>
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.nextPage} title={labels.nextPage} disabled={!ready || page >= numPages} onClick={() => onPage(page + 1)} testId={partId(testId, "next")}>
        <Icon glyph="chevronRight" />
      </Button>
    </div>
  );
}

function ZoomControls(props: Pick<PdfToolbarProps, "labels" | "testId" | "numPages" | "percent" | "fit" | "canZoomIn" | "canZoomOut" | "onZoom" | "onFit">) {
  const { labels, testId, numPages, percent, fit, canZoomIn, canZoomOut, onZoom, onFit } = props;
  const ready = numPages > 0;
  return (
    <div className="flex items-center gap-1">
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.zoomOut} title={labels.zoomOut} disabled={!ready || !canZoomOut} onClick={() => onZoom("out")} testId={partId(testId, "zoom-out")}>
        <Icon glyph="minus" />
      </Button>
      <span className="min-w-12 text-center text-body tabular-nums text-ink-soft" data-test-id={partId(testId, "zoom")}>
        {ready ? `${Math.round(percent)}%` : "–"}
      </span>
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.zoomIn} title={labels.zoomIn} disabled={!ready || !canZoomIn} onClick={() => onZoom("in")} testId={partId(testId, "zoom-in")}>
        <Icon glyph="plus" />
      </Button>
      <Button variant={fit ? "outline" : "ghost"} size="sm" aria-pressed={fit} disabled={!ready} onClick={onFit} testId={partId(testId, "fit")}>
        {labels.fitWidth}
      </Button>
    </div>
  );
}

/** 顶部细工具栏:左 翻页 · 中 缩放 / 适合宽度 ·(查找)· 右 宿主动作(下载、新窗口打开)·(全屏)。 */
export function PdfToolbar({ actions, find, fullscreen, ...props }: PdfToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label={props.labels.toolbarLabel}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline px-2 py-1"
      data-part="pdf-toolbar"
      data-test-id={partId(props.testId, "toolbar")}
    >
      <PageControls {...props} />
      <ZoomControls {...props} />
      {find ? <FindToggle {...props} find={find} /> : null}
      {actions || fullscreen ? (
        <div className="ml-auto flex items-center gap-1">
          {actions ? <div className="flex items-center gap-1" data-test-id={partId(props.testId, "actions")}>{actions}</div> : null}
          {fullscreen ? <FullscreenToggle labels={props.labels} testId={props.testId} fullscreen={fullscreen} /> : null}
        </div>
      ) : null}
    </div>
  );
}
