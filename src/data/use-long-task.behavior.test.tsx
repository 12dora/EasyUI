// @vitest-environment happy-dom
import { act, Activity } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useLongTask, type LongTask, type LongTaskContext, type LongTaskOptions } from "./use-long-task";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let api: LongTask<string>;

function Probe({ options }: { options?: LongTaskOptions<string> }) {
  api = useLongTask<string>(options);
  return <div data-test-id="state" data-phase={api.phase} data-progress={String(api.progress)} />;
}

function phase(): string | null {
  return view?.host.querySelector("[data-test-id='state']")?.getAttribute("data-phase") ?? null;
}

function progress(): string | null {
  return view?.host.querySelector("[data-test-id='state']")?.getAttribute("data-progress") ?? null;
}

interface Gate {
  task(ctx: LongTaskContext): Promise<string>;
  resolve(value: string): void;
  reject(error: unknown): void;
  ctx(): LongTaskContext;
}

function gate(): Gate {
  let resolve!: (value: string) => void;
  let reject!: (error: unknown) => void;
  let captured: LongTaskContext | null = null;
  const promise = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return {
    task(ctx) {
      captured = ctx;
      return promise;
    },
    resolve,
    reject,
    ctx() {
      if (!captured) throw new Error("task not started");
      return captured;
    },
  };
}

// 用对象包一层:async 函数会「收养」返回的 thenable,直接返回 start() 的 Promise 会等到任务结束而死锁。
async function begin(g: Gate): Promise<{ result: Promise<string | undefined> }> {
  let result!: Promise<string | undefined>;
  await act(async () => {
    result = api.start(g.task);
  });
  return { result };
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("useLongTask run", () => {
  it("starts idle with no progress, result or error", async () => {
    view = await mount(<Probe />);
    expect(api.phase).toBe("idle");
    expect(api.progress).toBeNull();
    expect(api.result).toBeNull();
    expect(api.error).toBeNull();
  });

  it("runs, reports clamped progress and finishes as done with the result", async () => {
    const onDone = vi.fn();
    view = await mount(<Probe options={{ onDone }} />);
    const g = gate();
    const { result } = await begin(g);
    expect(phase()).toBe("running");
    expect(progress()).toBe("null");
    await act(async () => g.ctx().setProgress(0.4));
    expect(progress()).toBe("0.4");
    await act(async () => g.ctx().setProgress(7));
    expect(progress()).toBe("1");
    await act(async () => g.ctx().setProgress(Number.NaN));
    expect(progress()).toBe("1");
    g.resolve("ok");
    await act(async () => {
      await result;
    });
    expect(await result).toBe("ok");
    expect(phase()).toBe("done");
    expect(api.result).toBe("ok");
    expect(onDone).toHaveBeenCalledWith("ok");
  });

  it("ignores a second start while running", async () => {
    view = await mount(<Probe />);
    const first = gate();
    const second = vi.fn(() => Promise.resolve("second"));
    const { result: firstResult } = await begin(first);
    let secondResult: string | undefined = "unset";
    await act(async () => {
      secondResult = await api.start(second);
    });
    expect(secondResult).toBeUndefined();
    expect(second).not.toHaveBeenCalled();
    first.resolve("one");
    await act(async () => {
      await firstResult;
    });
    expect(api.result).toBe("one");
  });

});

describe("useLongTask failure and cancel", () => {
  it("fails with the error, keeps the phase and calls onError", async () => {
    const onError = vi.fn();
    view = await mount(<Probe options={{ onError }} />);
    const g = gate();
    const { result } = await begin(g);
    const failure = new Error("bad");
    g.reject(failure);
    await act(async () => {
      await result;
    });
    expect(await result).toBeUndefined();
    expect(phase()).toBe("failed");
    expect(api.error).toBe(failure);
    expect(api.result).toBeNull();
    expect(onError).toHaveBeenCalledWith(failure);
  });

  it("cancel aborts the signal, returns to idle and swallows the late outcome", async () => {
    const onDone = vi.fn();
    view = await mount(<Probe options={{ onDone }} />);
    const g = gate();
    const { result } = await begin(g);
    const { signal } = g.ctx();
    await act(async () => api.cancel());
    expect(signal.aborted).toBe(true);
    expect(phase()).toBe("idle");
    g.resolve("late");
    await act(async () => {
      await result;
    });
    expect(await result).toBeUndefined();
    expect(phase()).toBe("idle");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("allows a new start after cancel, and ignores progress from the cancelled run", async () => {
    view = await mount(<Probe />);
    const old = gate();
    await begin(old);
    const oldCtx = old.ctx();
    await act(async () => api.cancel());
    const next = gate();
    await begin(next);
    await act(async () => oldCtx.setProgress(0.9));
    expect(progress()).toBe("null");
    expect(phase()).toBe("running");
  });

});

describe("useLongTask reset and lifecycle", () => {
  it("keeps done until reset, and a new start replaces it", async () => {
    view = await mount(<Probe />);
    const g = gate();
    const { result } = await begin(g);
    g.resolve("v1");
    await act(async () => {
      await result;
    });
    expect(phase()).toBe("done");
    const g2 = gate();
    await begin(g2);
    expect(phase()).toBe("running");
    expect(api.result).toBeNull();
    g2.resolve("v2");
    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => api.reset());
    expect(phase()).toBe("idle");
    expect(api.result).toBeNull();
  });

  it("reset aborts a running task", async () => {
    view = await mount(<Probe />);
    const g = gate();
    await begin(g);
    const { signal } = g.ctx();
    await act(async () => api.reset());
    expect(signal.aborted).toBe(true);
    expect(phase()).toBe("idle");
  });

  it("aborts the running task on unmount", async () => {
    view = await mount(<Probe />);
    const g = gate();
    await begin(g);
    const { signal } = g.ctx();
    expect(signal.aborted).toBe(false);
    await view.unmount();
    view = null;
    expect(signal.aborted).toBe(true);
  });

  it("uses the latest callbacks without changing start identity", async () => {
    const first = vi.fn();
    const second = vi.fn();
    view = await mount(<Probe options={{ onDone: first }} />);
    const startBefore = api.start;
    await view.rerender(<Probe options={{ onDone: second }} />);
    expect(api.start).toBe(startBefore);
    const g = gate();
    const { result } = await begin(g);
    g.resolve("x");
    await act(async () => {
      await result;
    });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith("x");
  });
});

describe("useLongTask effect cleanup without unmount", () => {
  it("returns to idle when the tree is hidden (effects cleaned up) and aborts the task", async () => {
    const onDone = vi.fn();
    const tree = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Probe options={{ onDone }} />
      </Activity>
    );
    view = await mount(tree("visible"));
    const g = gate();
    const { result } = await begin(g);
    const { signal } = g.ctx();
    expect(phase()).toBe("running");
    await view.rerender(tree("hidden"));
    expect(signal.aborted).toBe(true);
    g.resolve("late");
    await act(async () => {
      await result;
    });
    await view.rerender(tree("visible"));
    expect(phase()).toBe("idle");
    expect(onDone).not.toHaveBeenCalled();
    const g2 = gate();
    await begin(g2);
    expect(phase()).toBe("running");
  });
});

describe("useLongTask throwing callbacks", () => {
  it("keeps a successful task done and resolved when onDone throws", async () => {
    const onError = vi.fn();
    const onDone = vi.fn(() => {
      throw new Error("toast broke");
    });
    view = await mount(<Probe options={{ onDone, onError }} />);
    const g = gate();
    const { result } = await begin(g);
    g.resolve("ok");
    await act(async () => {
      await expect(result).resolves.toBe("ok");
    });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(phase()).toBe("done");
    expect(api.result).toBe("ok");
  });

  it("resolves start() with undefined and stays failed when onError throws", async () => {
    const failure = new Error("task failed");
    const onError = vi.fn(() => {
      throw new Error("handler broke");
    });
    view = await mount(<Probe options={{ onError }} />);
    const g = gate();
    const { result } = await begin(g);
    g.reject(failure);
    await act(async () => {
      await expect(result).resolves.toBeUndefined();
    });
    expect(onError).toHaveBeenCalledWith(failure);
    expect(phase()).toBe("failed");
    expect(api.error).toBe(failure);
  });
});
