"use client";

import type { JSX } from "react";
import { Icon } from "../icons/icon";
import { Button } from "./button";
import { partId } from "./test-id";
import type { ZoomDirection } from "./zoom-steps";

export type { ZoomDirection } from "./zoom-steps";

export interface ZoomControlsProps {
  /** 当前生效的缩放百分比。 */
  percent: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  onZoom: (direction: ZoomDirection) => void;
  onFit: () => void;
  /** 持续适配模式的按下态;`undefined` 表示一次性适配动作(不输出 `aria-pressed`)。 */
  fit?: boolean;
  /** `false` 时全部按钮禁用、百分比显示为 `"–"`,缺省 `true`。 */
  ready?: boolean;
  labels: { zoomIn: string; zoomOut: string; fit: string };
  testId?: string;
}

/** 缩小、百分比、放大、适配一组缩放控件;供 PDF 工具栏与画布缩放栏共用。 */
export function ZoomControls({
  percent,
  canZoomIn,
  canZoomOut,
  onZoom,
  onFit,
  fit,
  ready = true,
  labels,
  testId,
}: ZoomControlsProps): JSX.Element {
  return (
    <div className="flex items-center gap-1">
      <Button
        iconOnly
        variant="ghost"
        size="sm"
        aria-label={labels.zoomOut}
        title={labels.zoomOut}
        disabled={!ready || !canZoomOut}
        onClick={() => onZoom("out")}
        testId={partId(testId, "zoom-out")}
      >
        <Icon glyph="minus" />
      </Button>
      <span className="min-w-12 text-center text-body tabular-nums text-ink-soft" data-test-id={partId(testId, "zoom")}>
        {ready ? `${Math.round(percent)}%` : "–"}
      </span>
      <Button
        iconOnly
        variant="ghost"
        size="sm"
        aria-label={labels.zoomIn}
        title={labels.zoomIn}
        disabled={!ready || !canZoomIn}
        onClick={() => onZoom("in")}
        testId={partId(testId, "zoom-in")}
      >
        <Icon glyph="plus" />
      </Button>
      <Button
        variant={fit ? "outline" : "ghost"}
        size="sm"
        aria-pressed={fit}
        disabled={!ready}
        onClick={onFit}
        testId={partId(testId, "fit")}
      >
        {labels.fit}
      </Button>
    </div>
  );
}
