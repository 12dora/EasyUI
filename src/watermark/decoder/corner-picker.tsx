"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";

import { isActivationKey } from "../../primitives/activation-key";
import { Button } from "../../primitives/button";
import { useEscapeCapture } from "../../primitives/escape-capture";
import { useFocusTrap } from "../../primitives/focus-trap";
import { markSiblingsInert } from "../../primitives/inert-siblings";
import { LAYER_Z_CLASS } from "../../primitives/layer-tiers";
import { Portal } from "../../primitives/portal";
import { partId as part } from "../../primitives/test-id";
import type { CornerQuad } from "./decode-worker";
import { paintPixels } from "./image-io";
import type { PixelBuffer, Point } from "./types";
import type { WatermarkDecoderLabels } from "./watermark-decoder-labels";

const CORNER_COUNT = 4;
/** 方向键一步 = 长边的 1/200;Shift 加大 10 倍。 */
const KEY_STEP_DIVISOR = 200;
const KEY_STEP_LARGE = 10;
const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export interface CornerPickerProps {
  /** 源图像素(EXIF 已转正):画进 canvas,点击 / 键盘坐标都换算到这份像素,与矫正取样同一几何。 */
  pixels: PixelBuffer;
  labels: WatermarkDecoderLabels;
  onCancel: () => void;
  /** 第 4 个点落下:左上、右上、右下、左下。 */
  onDone: (corners: CornerQuad) => void;
  testId?: string;
}

/**
 * 四角矫正全屏层:挂到 body,背景 inert,焦点圈在层内,Esc(经全库 Esc 层栈)取消。
 * 依次点击屏幕四角,点满 4 个即回调并关闭;「撤销」去掉最后一个点。
 * 键盘:图片区可聚焦,方向键移动十字准星(Shift 大步),Enter / 空格放点;进度「n/4」经 aria-live 播报。
 */
export function CornerPicker(props: CornerPickerProps) {
  return (
    <Portal>
      <CornerLayer {...props} />
    </Portal>
  );
}

function CornerLayer({ pixels, labels, onCancel, onDone, testId }: CornerPickerProps) {
  const { width, height } = pixels;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [cursor, setCursor] = useState<Point>({ x: (width - 1) / 2, y: (height - 1) / 2 });
  const [focused, setFocused] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keyHintId = useId();
  useEscapeCapture(true, onCancel, { root });
  useFocusTrap(root, true);
  useEffect(() => (root ? markSiblingsInert(root) : undefined), [root]);
  useEffect(() => {
    if (canvasRef.current) paintPixels(canvasRef.current, pixels);
  }, [pixels]);

  const place = (point: Point) => {
    const next = [...points, point];
    if (next.length < CORNER_COUNT) {
      setPoints(next);
      return;
    }
    setPoints([]);
    onDone([next[0]!, next[1]!, next[2]!, next[3]!]);
  };

  const onPick = (event: MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const point = {
      x: clamp(((event.clientX - rect.left) / rect.width) * width, width),
      y: clamp(((event.clientY - rect.top) / rect.height) * height, height),
    };
    setCursor(point);
    place(point);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      const step = Math.max(1, Math.round(Math.max(width, height) / KEY_STEP_DIVISOR)) * (event.shiftKey ? KEY_STEP_LARGE : 1);
      setCursor((prev) => ({ x: clamp(prev.x + arrow[0] * step, width), y: clamp(prev.y + arrow[1] * step, height) }));
      return;
    }
    if (!isActivationKey(event.key)) return;
    event.preventDefault();
    if (!event.repeat) place(cursor);
  };

  return (
    <div
      ref={setRoot}
      role="dialog"
      aria-modal="true"
      aria-label={labels.corners}
      tabIndex={-1}
      className={`fixed inset-0 ${LAYER_Z_CLASS.modal} flex flex-col bg-paper-deep text-ink outline-none`}
      data-test-id={testId}
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-hairline bg-paper px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-body" aria-live="polite" data-test-id={part(testId, "hint")}>
            {labels.cornersHint}
            <span className="ml-2 tabular-nums text-ink-faint">
              {points.length}/{CORNER_COUNT}
            </span>
          </p>
          <p id={keyHintId} className="text-caption text-ink-faint">
            {labels.cornersKeyboardHint}
          </p>
        </div>
        <Button variant="ghost" size="sm" disabled={points.length === 0} onClick={() => setPoints(points.slice(0, -1))} testId={part(testId, "undo")}>
          {labels.undo}
        </Button>
        <Button variant="outline" size="sm" onClick={onCancel} testId={part(testId, "cancel")}>
          {labels.cancel}
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4">
        <div className="relative inline-block max-h-full max-w-full">
          <canvas
            ref={canvasRef}
            role="application"
            aria-label={labels.original}
            aria-describedby={keyHintId}
            tabIndex={0}
            onClick={onPick}
            onKeyDown={onKeyDown}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className="block h-auto w-auto max-h-[calc(100dvh-9rem)] max-w-full cursor-crosshair select-none object-contain outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45"
            data-test-id={part(testId, "image")}
          />
          {points.map((point, index) => (
            <span
              key={index}
              aria-hidden="true"
              className="pointer-events-none absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[rgb(var(--signal))]"
              style={at(point, width, height)}
              data-test-id={part(testId, `point-${index}`)}
            />
          ))}
          {focused ? (
            <span aria-hidden="true" className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={at(cursor, width, height)} data-test-id={part(testId, "crosshair")}>
              <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-[rgb(var(--signal))] shadow-[0_0_0_1px_white]" />
              <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[rgb(var(--signal))] shadow-[0_0_0_1px_white]" />
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function at(point: Point, width: number, height: number): { left: string; top: string } {
  return { left: `${(point.x / width) * 100}%`, top: `${(point.y / height) * 100}%` };
}

function clamp(value: number, size: number): number {
  return Math.min(Math.max(value, 0), Math.max(0, size - 1));
}
