/**
 * Web Worker 入口:收 `{ id, imageData, corners? }`(有四角先矫正),回 `{ id, result }`(像素缓冲转移回主线程)或 `{ id, error }`。
 * 只由 `runDecodeInWorker` 经 `new Worker(new URL(...))` 加载,不从任何桶导出。
 */
import { decodeWithCorners } from "./decode-job";
import type { DecodeOutcome, DecodeWorkerRequest, DecodeWorkerResponse } from "./decode-worker";

interface DecodeWorkerScope {
  postMessage: (message: DecodeWorkerResponse, transfer?: Transferable[]) => void;
  addEventListener: (type: "message", listener: (event: MessageEvent<DecodeWorkerRequest>) => void) => void;
}

const scope = globalThis as unknown as DecodeWorkerScope;

scope.addEventListener("message", (event) => {
  const request = event.data;
  if (!request || typeof request.id !== "number" || !request.imageData) return;
  try {
    const result = decodeWithCorners(request.imageData, request.corners);
    scope.postMessage({ id: request.id, result }, transferables(result));
  } catch (error) {
    scope.postMessage({ id: request.id, error: error instanceof Error ? error.message : String(error) });
  }
});

/** 增强图 / 折叠砖的像素缓冲直接转移,不再复制一份。 */
function transferables(result: DecodeOutcome): Transferable[] {
  const buffers = new Set<ArrayBuffer>();
  for (const pixels of [result.enhanced, result.folded, result.rectified]) {
    if (pixels && pixels.data.buffer instanceof ArrayBuffer) buffers.add(pixels.data.buffer);
  }
  return [...buffers];
}
