// @vitest-environment happy-dom
/**
 * 用户风险:宿主测试 / 应用只用 `useMotion`(或懒加载的动效运行时)、自己调 `element.animate()` + `cancel()`,
 * happy-dom 20.14+ 下 cancel 让 `finished` 以 AbortError 拒绝 → 未处理拒绝让整套测试红。
 * 补丁必须由同步入口(motion-policy / motion-runtime-loader)安装,而不是只靠 import motion/react 的模块。
 * 本库的 happy-dom 版本没有 Animation,所以用与规范一致的桩(cancel 让 finished 以 AbortError 拒绝)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

class StubAnimation {
  finished: Promise<unknown>;
  private fail!: (reason: unknown) => void;
  constructor() {
    this.finished = new Promise((_, reject) => {
      this.fail = reject;
    });
  }
  cancel(): void {
    this.fail(new DOMException("The animation was canceled.", "AbortError"));
  }
}

const flush = async () => {
  for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("motion 入口安装 Animation.cancel 补丁", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("只引入 motion-policy(useMotion 入口)后,cancel() 的 AbortError 不再成为未处理拒绝", async () => {
    vi.resetModules();
    vi.stubGlobal("Animation", StubAnimation);
    const original = StubAnimation.prototype.cancel;
    await import("./motion-policy");
    expect(StubAnimation.prototype.cancel).not.toBe(original);
    const unhandled: unknown[] = [];
    const record = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", record);
    try {
      new StubAnimation().cancel();
      await flush();
    } finally {
      process.off("unhandledRejection", record);
    }
    expect(unhandled).toEqual([]);
  });

  it("只引入 motion-runtime-loader(懒加载入口)也会安装", async () => {
    vi.resetModules();
    vi.stubGlobal("Animation", StubAnimation);
    const original = StubAnimation.prototype.cancel;
    await import("./motion-runtime-loader");
    expect(StubAnimation.prototype.cancel).not.toBe(original);
  });
});
