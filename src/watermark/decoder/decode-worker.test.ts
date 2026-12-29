/**
 * 用户风险:还原工具在主线程上解大图把页面卡死;Worker 脚本加载失败就没结果;中止后 Worker 还在后台吃 CPU;
 * 一张难解的图让「正在还原」一直转下去(没有超时)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { DECODE_TIMEOUT_MS, DecodeTimeoutError, runDecodeInWorker, type DecodeWorkerRequest, type DecodeWorkerResponse } from "./decode-worker";
import type { DecodeResult, PixelBuffer } from "./types";

type Mode = "reply" | "error" | "silent" | "error-reply" | "stray-then-reply";

const IMAGE: PixelBuffer = { width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4).fill(255) };
const REPLY = { ok: true, digits: "0".repeat(24) } as unknown as DecodeResult;

class FakeWorker {
  static mode: Mode = "reply";
  static last: FakeWorker | null = null;
  readonly url: string;
  readonly options: WorkerOptions | undefined;
  terminated = false;
  posted: DecodeWorkerRequest[] = [];
  private listeners = new Map<string, Set<(event: Event) => void>>();

  constructor(url: URL | string, options?: WorkerOptions) {
    this.url = String(url);
    this.options = options;
    FakeWorker.last = this;
  }

  addEventListener(type: string, listener: (event: Event) => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }

  removeEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  postMessage(request: DecodeWorkerRequest): void {
    this.posted.push(request);
    queueMicrotask(() => this.respond(request));
  }

  terminate(): void {
    this.terminated = true;
  }

  private respond(request: DecodeWorkerRequest): void {
    if (FakeWorker.mode === "reply") this.emit("message", { data: { id: request.id, result: REPLY } satisfies Partial<MessageEvent<DecodeWorkerResponse>> });
    if (FakeWorker.mode === "error") this.emit("error", { preventDefault: () => undefined });
    if (FakeWorker.mode === "error-reply") this.emit("message", { data: { id: request.id, error: "boom" } });
    if (FakeWorker.mode === "stray-then-reply") {
      this.emit("message", { data: { id: request.id + 1000, result: { ok: false } } });
      this.emit("message", { data: { id: request.id, result: REPLY } });
    }
  }

  private emit(type: string, event: object): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event as Event);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.last = null;
});

describe("runDecodeInWorker", () => {
  it("有 Worker 时按模块 Worker 加载独立入口,回包后终止", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "reply";
    const onPath = vi.fn();
    const corners = [{ x: 0, y: 0 }, { x: 7, y: 0 }, { x: 7, y: 7 }, { x: 0, y: 7 }] as const;
    const result = await runDecodeInWorker(IMAGE, { onPath, corners });
    expect(result).toBe(REPLY);
    expect(onPath).toHaveBeenCalledWith("worker");
    expect(FakeWorker.last!.posted[0]?.corners).toEqual(corners);
    const worker = FakeWorker.last!;
    expect(worker.url).toContain("decode-worker-entry");
    expect(worker.options).toEqual({ type: "module" });
    expect(worker.posted[0]?.imageData).toBe(IMAGE);
    expect(worker.terminated).toBe(true);
  });

  it("Worker 脚本出错时回退同线程解码", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "error";
    const onPath = vi.fn();
    const result = await runDecodeInWorker(IMAGE, { onPath });
    expect(onPath).toHaveBeenCalledWith("main");
    expect(result.ok).toBe(false);
    expect(result.diagnostics.error).toBe("too_small");
    expect(FakeWorker.last?.terminated).toBe(true);
  });

  it("中止:终止 Worker 并以 AbortError 拒绝", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "silent";
    const controller = new AbortController();
    const pending = runDecodeInWorker(IMAGE, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(FakeWorker.last?.terminated).toBe(true);
  });

  it("超时:到点终止 Worker,以 DecodeTimeoutError(timeout)拒绝,不回退同线程", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "silent";
    const onPath = vi.fn();
    const pending = runDecodeInWorker(IMAGE, { onPath });
    const settled = expect(pending).rejects.toBeInstanceOf(DecodeTimeoutError);
    await vi.advanceTimersByTimeAsync(DECODE_TIMEOUT_MS);
    await settled;
    await expect(pending).rejects.toMatchObject({ code: "timeout" });
    expect(FakeWorker.last?.terminated).toBe(true);
    expect(onPath).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("回包早于超时:计时器撤掉,不会再拒绝", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "reply";
    const pending = runDecodeInWorker(IMAGE, { timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);
    await expect(pending).resolves.toBe(REPLY);
    await vi.advanceTimersByTimeAsync(2000);
    vi.useRealTimers();
  });

  it("Worker 回 {id, error}:以该错误拒绝,不回退同线程", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "error-reply";
    const onPath = vi.fn();
    await expect(runDecodeInWorker(IMAGE, { onPath })).rejects.toThrow("boom");
    expect(onPath).not.toHaveBeenCalled();
    expect(FakeWorker.last?.terminated).toBe(true);
  });

  it("忽略别的 id 的回包,只认本次请求", async () => {
    vi.stubGlobal("Worker", FakeWorker);
    FakeWorker.mode = "stray-then-reply";
    await expect(runDecodeInWorker(IMAGE)).resolves.toBe(REPLY);
  });
});
