// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSkeletonDelayMs, setSkeletonDelayMs } from "../primitives/skeleton-delay";
import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { createDisplayUrlCache } from "./display-url-cache";
import { ProtectedImage } from "./protected-image";

function makeCache() {
  let n = 0;
  const revoked: string[] = [];
  const cache = createDisplayUrlCache({ createUrl: () => `blob:test/${++n}`, revokeUrl: (url) => revoked.push(url) });
  return { cache, revoked };
}

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const views: MountedView[] = [];
async function render(node: ReactNode): Promise<MountedView> {
  const view = await mount(node);
  views.push(view);
  return view;
}
const screen = { getByTestId: (id: string) => byTestId(document.body, id) };
const flush = () => settle(0);

beforeEach(() => setSkeletonDelayMs(0));
afterEach(async () => {
  for (const view of views.splice(0)) await view.unmount();
  resetSkeletonDelayMs();
});

describe("ProtectedImage", () => {
  it("直连 src 直接显示, 不调 load", async () => {
    const load = vi.fn();
    await render(<ProtectedImage src=" https://example.com/a.png " alt="图" load={load} testId="img" />);
    expect(screen.getByTestId("img").getAttribute("src")).toBe("https://example.com/a.png");
    expect(load).not.toHaveBeenCalled();
  });

  it("加载中显示骨架(aria-busy), 完成后显示 blob URL; attachment: 传 id 给 load", async () => {
    const { cache } = makeCache();
    let done: (b: Blob) => void = () => undefined;
    const load = vi.fn(() => new Promise<Blob>((r) => (done = r)));
    await render(<ProtectedImage src="attachment:42" alt="图" load={load} cache={cache} testId="img" />);
    const pending = screen.getByTestId("img-pending");
    expect(pending.getAttribute("aria-busy")).toBe("true");
    expect(pending.getAttribute("role")).toBe("img");
    expect(pending.getAttribute("aria-label")).toBe("图");
    expect(load).toHaveBeenCalledWith("42", expect.any(AbortSignal));
    await act(async () => done(new Blob(["x"])));
    expect(screen.getByTestId("img").getAttribute("src")).toBe("blob:test/1");
  });

  it("其他 src 原样(去空白)传给 load", async () => {
    const { cache } = makeCache();
    const load = vi.fn(async () => new Blob(["x"]));
    await render(<ProtectedImage src=" /api/files/1 " alt="图" load={load} cache={cache} testId="img" />);
    await flush();
    expect(load).toHaveBeenCalledWith("/api/files/1", expect.any(AbortSignal));
  });

  it("失败显示 [alt] 或自定义 fallback; 无 load 也降级", async () => {
    const { cache } = makeCache();
    await render(<ProtectedImage src="attachment:1" alt="封面" load={() => Promise.reject(new Error("401"))} cache={cache} testId="a" />);
    await render(<ProtectedImage src="attachment:2" alt="封面" cache={cache} fallback="无图" testId="b" />);
    await render(<ProtectedImage src="attachment:" alt="空" load={async () => new Blob()} cache={cache} testId="c" />);
    await flush();
    expect(screen.getByTestId("a-fallback").textContent).toContain("[封面]");
    expect(screen.getByTestId("b-fallback").textContent).toContain("无图");
    expect(screen.getByTestId("c-fallback").textContent).toContain("[空]");
  });

  it("同一 id 复用缓存, 只 load 一次", async () => {
    const { cache } = makeCache();
    const load = vi.fn(async () => new Blob(["x"]));
    await render(
      <>
        <ProtectedImage src="attachment:7" alt="a" load={load} cache={cache} testId="a" />
        <ProtectedImage src="attachment:7" alt="b" load={load} cache={cache} testId="b" />
      </>,
    );
    await flush();
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("a").getAttribute("src")).toBe(screen.getByTestId("b").getAttribute("src"));
  });

  it("卸载时 release, 条目可被淘汰; 加载中卸载则放弃这次加载, 迟到的结果不生成 URL", async () => {
    let n = 0;
    const revoked: string[] = [];
    const cache = createDisplayUrlCache({ maxEntries: 1, createUrl: () => `blob:t/${++n}`, revokeUrl: (u) => revoked.push(u) });
    const load = async () => new Blob(["x"]);
    const first = await mount(<ProtectedImage src="attachment:1" alt="a" load={load} cache={cache} />);
    await flush();
    await first.unmount();
    let done: (b: Blob) => void = () => undefined;
    const second = await mount(<ProtectedImage src="attachment:2" alt="b" load={() => new Promise<Blob>((r) => (done = r))} cache={cache} />);
    await second.unmount();
    await act(async () => done(new Blob(["y"])));
    expect(cache.peek("2")).toBeUndefined();
    expect(revoked).toEqual([]);
    await cache.resolve("3", load);
    expect(revoked).toEqual(["blob:t/1"]);
  });

  it("卸载时中止在途请求; 另有组件在等同一张图时不中止", async () => {
    const { cache } = makeCache();
    const signals: AbortSignal[] = [];
    const load = vi.fn((_id: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<Blob>(() => undefined);
    });
    const first = await render(<ProtectedImage src="attachment:7" alt="甲" load={load} cache={cache} testId="a" />);
    const second = await render(<ProtectedImage src="attachment:7" alt="乙" load={load} cache={cache} testId="b" />);
    expect(load).toHaveBeenCalledTimes(1);
    await first.unmount();
    views.splice(views.indexOf(first), 1);
    expect(signals[0]!.aborted).toBe(false);
    await second.unmount();
    views.splice(views.indexOf(second), 1);
    expect(signals[0]!.aborted).toBe(true);
  });

  it("内联 load 重渲染不重复加载", async () => {
    const { cache } = makeCache();
    const spy = vi.fn(async () => new Blob(["x"]));
    const view = await render(<ProtectedImage src="attachment:9" alt="a" load={(id) => spy(id)} cache={cache} testId="img" />);
    await flush();
    await view.rerender(<ProtectedImage src="attachment:9" alt="a" load={(id) => spy(id)} cache={cache} testId="img" />);
    await flush();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe("ProtectedImage 失败与重试", () => {
  it("占位尺寸跟随 className, 不写死高度", async () => {
    const { cache } = makeCache();
    await render(<ProtectedImage src="attachment:s" alt="" load={() => new Promise<Blob>(() => undefined)} cache={cache} className="h-8 w-8" testId="img" />);
    const pending = screen.getByTestId("img-pending");
    expect(pending.className).toContain("h-8 w-8");
    expect(pending.getAttribute("aria-label")).toBe("正在加载图片");
  });

  it("alt 为空时失败不显示 [] 文字", async () => {
    const { cache } = makeCache();
    await render(<ProtectedImage src="attachment:e" alt="" load={() => Promise.reject(new Error("x"))} cache={cache} testId="img" />);
    await flush();
    expect(screen.getByTestId("img-fallback").textContent).not.toContain("[");
  });

  it("图片解码失败(onError)进入失败态, 重试会丢弃缓存重新 load", async () => {
    const { cache } = makeCache();
    const load = vi.fn(async () => new Blob(["<html>401</html>"]));
    await render(<ProtectedImage src="attachment:b" alt="图" load={load} cache={cache} testId="img" />);
    await flush();
    await act(async () => {
      screen.getByTestId("img").dispatchEvent(new Event("error"));
    });
    expect(screen.getByTestId("img-fallback").textContent).toContain("[图]");
    await click(screen.getByTestId("img-retry"));
    await flush();
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("img").getAttribute("src")).toBe("blob:test/2");
  });

  it("load 失败后重试成功", async () => {
    const { cache } = makeCache();
    const load = vi.fn().mockRejectedValueOnce(new Error("500")).mockResolvedValue(new Blob(["x"]));
    await render(<ProtectedImage src="attachment:r" alt="图" load={load} cache={cache} testId="img" />);
    await flush();
    await click(screen.getByTestId("img-retry"));
    await flush();
    expect(screen.getByTestId("img").getAttribute("src")).toBe("blob:test/1");
  });
});
