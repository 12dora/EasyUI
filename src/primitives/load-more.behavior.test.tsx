// @vitest-environment happy-dom
/**
 * 用户风险:「加载更多」点了没反应 / 可重复点、失败后无路可走、末页焦点掉到 <body>、读屏不知道追加了几条、
 * 自动加载把键盘用户的按钮藏掉。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { useCursorList, type CursorPage } from "../data/use-cursor-list";
import { click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { LoadMore, type LoadMoreProps } from "./load-more";
import { LOAD_MORE_LABEL_CATALOG } from "./load-more-labels";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
});

const q = (id: string) => view!.host.querySelector<HTMLElement>(`[data-test-id="${id}"]`);

function props(overrides: Partial<LoadMoreProps> = {}): LoadMoreProps {
  return { hasMore: true, loaded: 20, onLoadMore: vi.fn(), ...overrides };
}

describe("LoadMore 按钮与文案", () => {
  it("renders a real button; count only when total is known", async () => {
    view = await mount(<LoadMore {...props()} />);
    const button = q("load-more-button")!;
    expect(button.tagName).toBe("BUTTON");
    expect(button.textContent).toBe("加载更多");
    expect(q("load-more-count")).toBeNull();
    await view.rerender(<LoadMore {...props({ total: 56 })} />);
    expect(q("load-more-count")!.textContent).toBe("已显示 20 / 共 56 条");
  });

  it("busy while loading: aria-busy, clicks swallowed", async () => {
    const onLoadMore = vi.fn();
    view = await mount(<LoadMore {...props({ loading: true, onLoadMore })} />);
    const button = q("load-more-button")!;
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(false);
    await click(button);
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it("failure turns the same button into an inline retry", async () => {
    const onLoadMore = vi.fn();
    view = await mount(<LoadMore {...props({ failed: true, onLoadMore })} />);
    const button = q("load-more-button")!;
    expect(button.textContent).toBe("加载失败，重试");
    expect(button.getAttribute("data-state")).toBe("failed");
    await click(button);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("end text only when pagesLoaded > 0; a single-page or empty list renders nothing", async () => {
    // 单页列表:没翻过页,没有「更多」也就没有「没有更多了」。
    view = await mount(<LoadMore {...props({ hasMore: false, total: 20 })} />);
    expect(q("load-more")).toBeNull();
    await view.rerender(<LoadMore {...props({ hasMore: false, loaded: 0, pagesLoaded: 1 })} />);
    expect(q("load-more")).toBeNull();
    await view.rerender(<LoadMore {...props({ hasMore: false, loaded: 36, total: 36, pagesLoaded: 1 })} />);
    expect(q("load-more-button")).toBeNull();
    expect(q("load-more-end")!.textContent).toBe("没有更多了");
    expect(q("load-more-count")).toBeNull();
  });

  it("the end text follows the data, not the view: a remount with the same pagesLoaded still shows it, and a row removal on the last page keeps it", async () => {
    view = await mount(<LoadMore {...props({ hasMore: false, loaded: 36, pagesLoaded: 2 })} />);
    expect(q("load-more-end")).not.toBeNull();
    await view.rerender(<LoadMore {...props({ hasMore: false, loaded: 35, pagesLoaded: 2 })} />);
    expect(q("load-more-end")).not.toBeNull();
    await view.unmount();
    view = await mount(<LoadMore {...props({ hasMore: false, loaded: 35, pagesLoaded: 2 })} />);
    expect(q("load-more-end")).not.toBeNull();
    // 数据层刷新后 pagesLoaded 归零:单页结果不出结尾文字。
    await view.rerender(<LoadMore {...props({ hasMore: false, loaded: 12, pagesLoaded: 0 })} />);
    expect(q("load-more")).toBeNull();
  });

  it("an empty last page (cursor API reports the end only on the next request) shows the end text and moves focus to it", async () => {
    function Harness() {
      const [state, setState] = useState({ hasMore: true, loading: false, pagesLoaded: 0 });
      const load = async () => {
        setState({ hasMore: true, loading: true, pagesLoaded: 0 });
        await Promise.resolve();
        // 第二页没有新条目,只报告结束:条数不变。
        setState({ hasMore: false, loading: false, pagesLoaded: 1 });
      };
      return <LoadMore hasMore={state.hasMore} loading={state.loading} pagesLoaded={state.pagesLoaded} loaded={20} onLoadMore={load} />;
    }
    view = await mount(<Harness />);
    act(() => q("load-more-button")!.focus());
    await click(q("load-more-button")!);
    expect(q("load-more-button")).toBeNull();
    expect(q("load-more-end")!.textContent).toBe("没有更多了");
    expect(document.activeElement).toBe(q("load-more-end"));
  });

  it("labels and locale", async () => {
    view = await mount(<LoadMore {...props({ total: 3, loaded: 1, locale: "en", labels: { loadMore: "More" } })} />);
    expect(q("load-more-button")!.textContent).toBe("More");
    expect(q("load-more-count")!.textContent).toBe("Showing 1 of 3");
  });
});

describe("LoadMore 播报与焦点", () => {
  it("announces 已加载 N 条 after an append, keeps focus on the button, moves it to the end text on the last page", async () => {
    function Harness({ pages }: { pages: number[] }) {
      const [loaded, setLoaded] = useState(pages[0]!);
      const [loading, setLoading] = useState(false);
      const index = pages.indexOf(loaded);
      const pagesLoaded = index;
      const load = async () => {
        setLoading(true);
        await Promise.resolve();
        setLoaded(pages[index + 1]!);
        setLoading(false);
      };
      return <LoadMore hasMore={index < pages.length - 1} loading={loading} loaded={loaded} pagesLoaded={pagesLoaded} onLoadMore={load} />;
    }
    view = await mount(<Harness pages={[20, 32, 40]} />);
    const button = q("load-more-button")!;
    act(() => button.focus());
    await click(button);
    expect(q("load-more-status")!.textContent).toBe("已加载 12 条");
    expect(document.activeElement).toBe(q("load-more-button"));
    await click(q("load-more-button")!);
    expect(q("load-more-status")!.textContent).toBe("已加载 8 条");
    expect(document.activeElement).toBe(q("load-more-end"));
  });

  it("announces the failure text when a load fails", async () => {
    function Harness() {
      const [state, setState] = useState({ loading: false, failed: false });
      const load = async () => {
        setState({ loading: true, failed: false });
        await Promise.resolve();
        setState({ loading: false, failed: true });
      };
      return <LoadMore hasMore loaded={5} {...state} onLoadMore={load} />;
    }
    view = await mount(<Harness />);
    await click(q("load-more-button")!);
    expect(q("load-more-status")!.textContent).toBe("加载失败，重试");
  });

  it("a cancelled load (loading drops without new rows) announces nothing", async () => {
    view = await mount(<LoadMore {...props()} />);
    await click(q("load-more-button")!);
    await view.rerender(<LoadMore {...props({ loading: true })} />);
    await view.rerender(<LoadMore {...props({ loading: false })} />);
    expect(q("load-more-status")!.textContent).toBe("");
  });

  it("blur to nowhere while the button stays mounted clears the focus flag: the end text does not steal focus later", async () => {
    view = await mount(<LoadMore {...props()} />);
    const button = q("load-more-button")!;
    act(() => button.focus());
    await act(async () => {
      button.blur();
      await Promise.resolve();
    });
    await view.rerender(<LoadMore {...props({ hasMore: false, loaded: 40, pagesLoaded: 1 })} />);
    expect(document.activeElement).not.toBe(q("load-more-end"));
    expect(q("load-more-end")).not.toBeNull();
  });
});

describe("LoadMore 自动加载", () => {
  it("auto: sentinel observed against the nearest scroll container triggers the same action; button stays", async () => {
    const instances: { callback: IntersectionObserverCallback; options?: IntersectionObserverInit; disconnect: ReturnType<typeof vi.fn> }[] = [];
    class FakeObserver {
      callback: IntersectionObserverCallback;
      options?: IntersectionObserverInit;
      disconnect = vi.fn();
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.callback = callback;
        this.options = options;
        instances.push(this);
      }
      observe() {}
      unobserve() {}
      takeRecords() { return []; }
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const onLoadMore = vi.fn();
    const scroller = document.createElement("main");
    scroller.style.overflowY = "auto";
    document.body.appendChild(scroller);
    view = await mount(<LoadMore {...props({ auto: true, onLoadMore })} />);
    scroller.appendChild(view.host);
    await view.rerender(<LoadMore {...props({ auto: true, onLoadMore, loaded: 21 })} />);
    const observer = instances[instances.length - 1]!;
    expect(observer.options?.root).toBe(scroller);
    expect(q("load-more-button")).not.toBeNull();
    expect(q("load-more-sentinel")!.getAttribute("aria-hidden")).toBe("true");
    act(() => observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], observer as unknown as IntersectionObserver));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    expect(observer.disconnect).toHaveBeenCalled();
    // 失败后不自动重试:不再挂观察器。
    const before = instances.length;
    await view.rerender(<LoadMore {...props({ auto: true, onLoadMore, loaded: 21, failed: true })} />);
    expect(instances.length).toBe(before);
    scroller.remove();
  });

  it("auto re-arms after each settled load (short page keeps chaining) and never fires while loading", async () => {
    const instances: { callback: IntersectionObserverCallback }[] = [];
    class FakeObserver {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
        instances.push(this);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() { return []; }
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const onLoadMore = vi.fn();
    const hit = (index: number) => act(() => instances[index]!.callback([{ isIntersecting: true } as IntersectionObserverEntry], instances[index] as unknown as IntersectionObserver));
    view = await mount(<LoadMore {...props({ auto: true, onLoadMore, loaded: 8 })} />);
    hit(instances.length - 1);
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    const armed = instances.length;
    await view.rerender(<LoadMore {...props({ auto: true, onLoadMore, loaded: 8, loading: true })} />);
    expect(instances.length).toBe(armed);
    await view.rerender(<LoadMore {...props({ auto: true, onLoadMore, loaded: 16 })} />);
    expect(instances.length).toBe(armed + 1);
    hit(instances.length - 1);
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    // 失败 → 手动重试成功后再次挂上观察器。
    await view.rerender(<LoadMore {...props({ auto: true, onLoadMore, loaded: 16, failed: true })} />);
    const failedCount = instances.length;
    await view.rerender(<LoadMore {...props({ auto: true, onLoadMore, loaded: 24 })} />);
    expect(instances.length).toBe(failedCount + 1);
  });
});

describe("LoadMore 配 useCursorList", () => {
  it("auto: a sentinel hit during a refresh is not lost — the observer re-arms once the refresh settles with the same count", async () => {
    const instances: { callback: IntersectionObserverCallback }[] = [];
    class FakeObserver {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
        instances.push(this);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() { return []; }
    }
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    let releaseRefresh: (() => void) | null = null;
    const load = vi.fn((cursor: string | null) => {
      const page: CursorPage<{ id: string }> = cursor === null ? { items: [{ id: "a" }], nextCursor: "2" } : { items: [{ id: "b" }], nextCursor: null };
      if (cursor !== null || load.mock.calls.length === 1) return Promise.resolve(page);
      return new Promise<CursorPage<{ id: string }>>((resolve) => { releaseRefresh = () => resolve(page); });
    });
    const box: { refresh: () => Promise<void> } = { refresh: async () => undefined };
    function Harness() {
      const list = useCursorList({ load, getKey: (row: { id: string }) => row.id });
      box.refresh = list.refresh;
      return <LoadMore auto hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} onLoadMore={list.loadMore} />;
    }
    view = await mount(<Harness />);
    await settle();
    await act(async () => { void box.refresh(); });
    // 刷新中:按钮忙、不挂观察器(没有会被吞掉的触发)。
    expect(q("load-more-button")!.getAttribute("aria-busy")).toBe("true");
    const during = instances.length;
    await act(async () => { releaseRefresh!(); });
    await settle();
    expect(instances.length).toBe(during + 1);
    await act(async () => {
      const last = instances[instances.length - 1]!;
      last.callback([{ isIntersecting: true } as IntersectionObserverEntry], last as unknown as IntersectionObserver);
    });
    await settle();
    expect(load).toHaveBeenLastCalledWith("2", expect.anything());
    expect(q("load-more-end")).not.toBeNull();
    // 只播报真正追加的那一页。
    expect(q("load-more-status")!.textContent).toBe("已加载 1 条");
  });
});

describe("LoadMore 单页列表配 useCursorList", () => {
  it("a one-page list shows no LoadMore at all (no 没有更多了)", async () => {
    const load = vi.fn(async (): Promise<CursorPage<{ id: string }>> => ({ items: [{ id: "a" }, { id: "b" }], nextCursor: null }));
    function Harness() {
      const list = useCursorList({ load, getKey: (row: { id: string }) => row.id });
      return <LoadMore hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} onLoadMore={list.loadMore} />;
    }
    view = await mount(<Harness />);
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    expect(q("load-more")).toBeNull();
  });
});

describe("LoadMore 空的末页配 useCursorList", () => {
  it("page 2 returns no rows and no cursor: pagesLoaded counts the round, end text shows, focus moves to it", async () => {
    const load = vi.fn(async (cursor: string | null): Promise<CursorPage<{ id: string }>> => (
      cursor === null ? { items: [{ id: "a" }, { id: "b" }], nextCursor: "2" } : { items: [], nextCursor: null }
    ));
    function Harness() {
      const list = useCursorList({ load, getKey: (row: { id: string }) => row.id });
      return <LoadMore hasMore={list.hasMore} loading={list.loadingMore} failed={list.loadMoreFailed} loaded={list.items.length} pagesLoaded={list.pagesLoaded} onLoadMore={list.loadMore} />;
    }
    view = await mount(<Harness />);
    await settle();
    expect(q("load-more-button")).not.toBeNull();
    act(() => q("load-more-button")!.focus());
    await click(q("load-more-button")!);
    await settle();
    expect(q("load-more-end")!.textContent).toBe("没有更多了");
    expect(document.activeElement).toBe(q("load-more-end"));
  });
});

describe("LoadMore 文案目录", () => {
  it("label catalog: zh-CN / en key parity", () => {
    expect(Object.keys(LOAD_MORE_LABEL_CATALOG.en)).toEqual(Object.keys(LOAD_MORE_LABEL_CATALOG["zh-CN"]));
    expect(LOAD_MORE_LABEL_CATALOG.en.loaded(1)).toBe("Loaded 1 item");
    expect(LOAD_MORE_LABEL_CATALOG.en.loaded(3)).toBe("Loaded 3 items");
  });
});
