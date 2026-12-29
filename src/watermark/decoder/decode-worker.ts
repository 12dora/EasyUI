/**
 * 主线程调度:优先在真 Web Worker(`decode-worker-entry.ts`)里解;环境没有 Worker、构造失败或 Worker 脚本加载出错时回退同线程。
 * `new Worker(new URL("./decode-worker-entry.ts", import.meta.url), { type: "module" })` 必须保持字面写法,Vite / Next(webpack、Turbopack)才会把入口单独打包。
 */
import type { DecodeResult, PixelBuffer, Point } from "./types";

/** 四角矫正的四个点:左上、右上、右下、左下(源图像素坐标)。 */
export type CornerQuad = readonly [Point, Point, Point, Point];

/** 实际在哪条路径上解的:真 Worker,或回退的同线程。 */
export type DecodePath = "worker" | "main";

export interface DecodeWorkerRequest {
  id: number;
  imageData: PixelBuffer;
  /** 有四角时先在 Worker 里矫正(输出长边封顶 `MAX_DECODE_EDGE`)再解。 */
  corners?: CornerQuad;
}

/** 解码结果 + 矫正后的图(给了 corners 时)。 */
export interface DecodeOutcome extends DecodeResult {
  rectified?: PixelBuffer;
}

export interface DecodeWorkerResponse {
  id: number;
  result?: DecodeOutcome;
  /** 解码在 Worker 里抛错时的消息。 */
  error?: string;
}

/** Worker 解码的硬超时:到点终止 Worker,以 `DecodeTimeoutError` 拒绝(界面「还原超时」)。 */
export const DECODE_TIMEOUT_MS = 30_000;

export class DecodeTimeoutError extends Error {
  readonly code = "timeout";

  constructor() {
    super("decode timeout");
    this.name = "DecodeTimeoutError";
  }
}

export interface RunDecodeOptions {
  /** Worker 解码超时(毫秒,缺省 DECODE_TIMEOUT_MS)。 */
  timeoutMs?: number;
  /** 中止:终止 Worker 并以 `AbortError` 拒绝。 */
  signal?: AbortSignal;
  /** 先四角矫正再解;矫正在 Worker(或回退线程)里做,不占点击处理。 */
  corners?: CornerQuad;
  /** 报告实际解码路径(界面写到 `data-decode-path`,端到端测试据此断言没有回退)。 */
  onPath?: (path: DecodePath) => void;
}

let nextId = 1;

export async function runDecodeInWorker(imageData: PixelBuffer, options: RunDecodeOptions = {}): Promise<DecodeOutcome> {
  throwIfAborted(options.signal);
  const worker = createDecodeWorker();
  const viaWorker = worker ? await decodeWithWorker(worker, { id: 0, imageData, corners: options.corners }, options) : null;
  if (viaWorker) {
    options.onPath?.("worker");
    return viaWorker;
  }
  const result = await decodeInThread(imageData, options.corners, options.signal);
  options.onPath?.("main");
  return result;
}

function createDecodeWorker(): Worker | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("./decode-worker-entry.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
}

/**
 * 同线程回退(没有 Worker / Worker 脚本加载失败):解码核按需加载,不进调用方首包。同步计算没法中途打断,
 * 调用方必须给已降到长边 ≤ MAX_DECODE_EDGE 的图(界面的 `decodePixels`;四角矫正的输出也封顶在这个尺寸),耗时因此有界。
 */
async function decodeInThread(imageData: PixelBuffer, corners: CornerQuad | undefined, signal?: AbortSignal): Promise<DecodeOutcome> {
  const { decodeWithCorners } = await import("./decode-job");
  throwIfAborted(signal);
  const result = decodeWithCorners(imageData, corners);
  throwIfAborted(signal);
  return result;
}

/** 结果 → resolve;Worker 脚本出错 → resolve(null) 让调用方回退;中止 → AbortError;超时 → 终止 Worker 并 DecodeTimeoutError。 */
function decodeWithWorker(worker: Worker, base: DecodeWorkerRequest, options: RunDecodeOptions): Promise<DecodeOutcome | null> {
  const id = nextId;
  nextId += 1;
  const { signal } = options;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      finish();
      reject(new DecodeTimeoutError());
    }, options.timeoutMs ?? DECODE_TIMEOUT_MS);
    const finish = () => {
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      worker.terminate();
    };
    const onAbort = () => {
      finish();
      reject(abortError());
    };
    const onError = (event: Event) => {
      event.preventDefault();
      finish();
      resolve(null);
    };
    const onMessage = (event: MessageEvent<DecodeWorkerResponse>) => {
      if (event.data?.id !== id) return;
      finish();
      settleResponse(event.data, resolve, reject);
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });
    const request: DecodeWorkerRequest = { ...base, id };
    worker.postMessage(request);
  });
}

function settleResponse(
  response: DecodeWorkerResponse,
  resolve: (result: DecodeOutcome) => void,
  reject: (error: Error) => void,
): void {
  if (response.result) resolve(response.result);
  else reject(new Error(response.error ?? "decode_failed"));
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

function abortError(): Error {
  return typeof DOMException === "function" ? new DOMException("Aborted", "AbortError") : Object.assign(new Error("Aborted"), { name: "AbortError" });
}
