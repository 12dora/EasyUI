/**
 * cropToBlob 画布路径测试共用夹具:记录 2D 上下文调用序列。happy-dom 没有真画布。
 * 只给测试用,不进任何导出入口。
 */
import { vi } from "vitest";

export type CanvasCall = [string, ...unknown[]];

export interface CanvasRecorder {
  calls: CanvasCall[];
  canvases: Set<HTMLCanvasElement>;
  /** toBlob 产出的 MIME(模拟浏览器不支持目标格式时退回 PNG)。 */
  outputType: string | null;
}

export const canvasRecorder: CanvasRecorder = { calls: [], canvases: new Set(), outputType: null };

export const cropSource = new Blob([new Uint8Array(4)], { type: "image/png" });

function recordingContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  canvasRecorder.canvases.add(canvas);
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      canvasRecorder.calls.push([name, ...args]);
    };
  const ctx = {
    scale: record("scale"),
    translate: record("translate"),
    rotate: record("rotate"),
    drawImage: record("drawImage"),
    fillRect: record("fillRect"),
    set fillStyle(value: string) {
      canvasRecorder.calls.push(["fillStyle", value]);
    },
    set imageSmoothingQuality(value: string) {
      canvasRecorder.calls.push(["imageSmoothingQuality", value]);
    },
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

export function stubCropCanvas() {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    return recordingContext(this);
  } as unknown as HTMLCanvasElement["getContext"]);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, callback: BlobCallback, type?: string, quality?: number) {
    canvasRecorder.calls.push(["toBlob", this.width, this.height, type, quality]);
    callback(new Blob([new Uint8Array(10)], { type: canvasRecorder.outputType ?? type ?? "image/png" }));
  });
}

export function bitmapOf(width: number, height: number) {
  return { width, height, close: vi.fn() };
}

export const callsNamed = (name: string) => canvasRecorder.calls.filter((call) => call[0] === name);
export const transformCalls = () => canvasRecorder.calls.filter((call) => ["scale", "translate", "rotate", "drawImage"].includes(call[0]));

export function resetCropCanvasRecorder() {
  canvasRecorder.calls = [];
  canvasRecorder.canvases = new Set();
  canvasRecorder.outputType = null;
  stubCropCanvas();
  URL.createObjectURL = vi.fn(() => "blob:crop-source");
  URL.revokeObjectURL = vi.fn();
}
