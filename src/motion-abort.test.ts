// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";

import { installMotionCancelCatch } from "./motion-abort";

/** 最小 Animation 桩:cancel() 让 finished 以给定原因拒绝(与规范 / happy-dom 20.14+ 一致)。 */
function createStub(reason: unknown) {
  const calls: string[] = [];
  class StubAnimation {
    finished: Promise<unknown>;
    private fail!: (value: unknown) => void;
    constructor() {
      this.finished = new Promise((_, reject) => {
        this.fail = reject;
      });
      const originalCatch = this.finished.catch.bind(this.finished);
      this.finished.catch = ((onRejected: (value: unknown) => unknown) => {
        calls.push("catch");
        return originalCatch(onRejected);
      }) as Promise<unknown>["catch"];
    }
    cancel(): void {
      calls.push("cancel");
      this.fail(reason);
    }
  }
  return { StubAnimation, calls };
}

const abortError = () => new DOMException("The animation was canceled.", "AbortError");
const flush = async () => {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
};

describe("installMotionCancelCatch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("cancel 的 AbortError 被吞掉,且 catch 先于原 cancel 挂上", async () => {
    const { StubAnimation, calls } = createStub(abortError());
    vi.stubGlobal("Animation", StubAnimation);
    installMotionCancelCatch();
    new StubAnimation().cancel();
    await flush();
    // 若 AbortError 被重新抛出,会成为未捕获错误让 vitest 整体失败
    expect(calls).toEqual(["catch", "cancel"]);
  });

  it("其它拒绝原因不吞,经 queueMicrotask 重新抛出", async () => {
    const boom = new Error("boom");
    const { StubAnimation } = createStub(boom);
    vi.stubGlobal("Animation", StubAnimation);
    const queued: Array<() => void> = [];
    vi.stubGlobal("queueMicrotask", (task: () => void) => queued.push(task));
    installMotionCancelCatch();
    new StubAnimation().cancel();
    await flush();
    const thrown: unknown[] = [];
    for (const task of queued) {
      try {
        task();
      } catch (error) {
        thrown.push(error);
      }
    }
    expect(thrown).toEqual([boom]);
  });

  it("同一构造器重复安装只补一次", () => {
    const { StubAnimation } = createStub(abortError());
    vi.stubGlobal("Animation", StubAnimation);
    installMotionCancelCatch();
    const once = StubAnimation.prototype.cancel;
    installMotionCancelCatch();
    expect(StubAnimation.prototype.cancel).toBe(once);
  });

  it("换了新的构造器会再次安装", () => {
    const first = createStub(abortError()).StubAnimation;
    const second = createStub(abortError()).StubAnimation;
    const secondOriginal = second.prototype.cancel;
    vi.stubGlobal("Animation", first);
    installMotionCancelCatch();
    vi.stubGlobal("Animation", second);
    installMotionCancelCatch();
    expect(second.prototype.cancel).not.toBe(secondOriginal);
  });

  it("实例没有 finished(polyfill / 旧引擎)时 cancel 仍然执行", () => {
    const calls: string[] = [];
    class BareAnimation {
      cancel(): void {
        calls.push("cancel");
      }
    }
    vi.stubGlobal("Animation", BareAnimation);
    installMotionCancelCatch();
    expect(() => new BareAnimation().cancel()).not.toThrow();
    expect(calls).toEqual(["cancel"]);
  });

  it("没有 Animation(SSR / 旧 happy-dom)时空操作", () => {
    vi.stubGlobal("Animation", undefined);
    expect(() => installMotionCancelCatch()).not.toThrow();
  });
});
