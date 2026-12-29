import { describe, expect, it, vi } from "vitest";

import { withSignal, withSignalArgs } from "./with-signal";

describe("withSignal", () => {
  it("把 hook 传入的 signal 放进 init 交给请求函数", async () => {
    const request = vi.fn((init: { signal: AbortSignal }) => Promise.resolve(init.signal.aborted));
    const controller = new AbortController();
    await expect(withSignal(request)(controller.signal)).resolves.toBe(false);
    expect(request).toHaveBeenCalledWith({ signal: controller.signal });
  });

  it("返回的是请求函数的结果(含拒绝)", async () => {
    const failure = new Error("boom");
    const load = withSignal(() => Promise.reject(failure));
    await expect(load(new AbortController().signal)).rejects.toBe(failure);
  });

  it("接受 `(init?: RequestInit)` 形态的函数", async () => {
    const request = (init?: RequestInit) => Promise.resolve(init?.signal ?? null);
    const controller = new AbortController();
    await expect(withSignal(request)(controller.signal)).resolves.toBe(controller.signal);
  });
});

describe("withSignalArgs", () => {
  it("固定前置参数,signal 作为末尾 init 传入", async () => {
    const request = vi.fn((page: number, size: number, init: { signal: AbortSignal }) => Promise.resolve([page, size, init.signal]));
    const controller = new AbortController();
    const load = withSignalArgs(request, 2, 20);
    await expect(load(controller.signal)).resolves.toEqual([2, 20, controller.signal]);
    expect(request).toHaveBeenCalledWith(2, 20, { signal: controller.signal });
  });

  it("没有前置参数时等价于 withSignal", async () => {
    const request = vi.fn((init: { signal: AbortSignal }) => Promise.resolve(init.signal));
    const controller = new AbortController();
    await expect(withSignalArgs(request)(controller.signal)).resolves.toBe(controller.signal);
  });

  it("每次调用都用当次的 signal", async () => {
    const seen: AbortSignal[] = [];
    const load = withSignalArgs((id: string, init: { signal: AbortSignal }) => {
      seen.push(init.signal);
      return Promise.resolve(id);
    }, "a");
    const first = new AbortController();
    const second = new AbortController();
    await load(first.signal);
    await load(second.signal);
    expect(seen).toEqual([first.signal, second.signal]);
  });
});
