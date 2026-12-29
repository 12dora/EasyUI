// @vitest-environment happy-dom
/**
 * 用户风险:翻页后重复条目、刷新时迟到的旧页把新列表冲掉、「加载更多」失败丢掉已显示的条目、
 * 换筛选后上一个条件的答复落进新列表、可连点重复请求同一页。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { useCursorList, type CursorList, type CursorListOptions, type CursorPage } from "./use-cursor-list";
import { CursorListStore } from "./use-cursor-list-store";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string }

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const rows = (...ids: string[]): Row[] => ids.map((id) => ({ id }));

async function render(options: Omit<CursorListOptions<Row>, "getKey">) {
  const box: { current: CursorList<Row> | null } = { current: null };
  function Harness(props: Omit<CursorListOptions<Row>, "getKey">) {
    box.current = useCursorList({ ...props, getKey: (row) => row.id });
    return null;
  }
  view = await mount(<Harness {...options} />);
  return { box, rerender: (next: Omit<CursorListOptions<Row>, "getKey">) => view!.rerender(<Harness {...next} />) };
}

describe("useCursorList", () => {
  it("loads the first page on mount, appends the next page deduped by key, tracks total", async () => {
    const load = vi.fn(async (cursor: string | null): Promise<CursorPage<Row>> => (
      cursor === null ? { items: rows("a", "b"), nextCursor: "2", total: 3 } : { items: rows("b", "c"), nextCursor: null }
    ));
    const { box } = await render({ load });
    await settle();
    expect(box.current!.items.map((r) => r.id)).toEqual(["a", "b"]);
    expect(box.current!.hasMore).toBe(true);
    expect(box.current!.total).toBe(3);
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.items.map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(box.current!.hasMore).toBe(false);
    expect(box.current!.total).toBe(3);
    expect(load).toHaveBeenLastCalledWith("2", expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it("load more failure keeps items and sets loadMoreFailed; retry clears it", async () => {
    let fail = true;
    const load = vi.fn(async (cursor: string | null): Promise<CursorPage<Row>> => {
      if (cursor === null) return { items: rows("a"), nextCursor: "2" };
      if (fail) throw new Error("boom");
      return { items: rows("b"), nextCursor: null };
    });
    const { box } = await render({ load });
    await settle();
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.loadMoreFailed).toBe(true);
    expect(box.current!.items.map((r) => r.id)).toEqual(["a"]);
    fail = false;
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.loadMoreFailed).toBe(false);
    expect(box.current!.items.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("ignores a second loadMore while one is in flight", async () => {
    const next = deferred<CursorPage<Row>>();
    const load = vi.fn((cursor: string | null) => (cursor === null ? Promise.resolve({ items: rows("a"), nextCursor: "2" }) : next.promise));
    const { box } = await render({ load });
    await settle();
    act(() => { void box.current!.loadMore(); });
    expect(box.current!.loadingMore).toBe(true);
    act(() => { void box.current!.loadMore(); });
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => { next.resolve({ items: rows("b"), nextCursor: null }); await next.promise; });
    expect(box.current!.loadingMore).toBe(false);
  });

  it("refresh aborts the in-flight load more and drops its late answer", async () => {
    const more = deferred<CursorPage<Row>>();
    const signals: AbortSignal[] = [];
    let first = 0;
    const load = vi.fn((cursor: string | null, { signal }: { signal: AbortSignal }) => {
      signals.push(signal);
      if (cursor !== null) return more.promise;
      first += 1;
      return Promise.resolve({ items: rows(first === 1 ? "a" : "x"), nextCursor: "2" });
    });
    const { box } = await render({ load });
    await settle();
    act(() => { void box.current!.loadMore(); });
    await act(async () => { await box.current!.refresh(); });
    expect(signals[1]!.aborted).toBe(true);
    await act(async () => { more.resolve({ items: rows("late"), nextCursor: null }); await more.promise; });
    expect(box.current!.items.map((r) => r.id)).toEqual(["x"]);
    expect(box.current!.hasMore).toBe(true);
  });

  it("resetKey change clears and reloads; the previous key's answer never lands", async () => {
    const pending = new Map<string, ReturnType<typeof deferred<CursorPage<Row>>>>();
    let filter = "open";
    const load = vi.fn(() => {
      const d = deferred<CursorPage<Row>>();
      pending.set(filter, d);
      return d.promise;
    });
    const { box, rerender } = await render({ load, resetKey: filter });
    await act(async () => { pending.get("open")!.resolve({ items: rows("o1"), nextCursor: null }); });
    expect(box.current!.items.map((r) => r.id)).toEqual(["o1"]);
    const stale = deferred<CursorPage<Row>>();
    load.mockImplementationOnce(() => stale.promise);
    await act(async () => { void box.current!.refresh(); });
    filter = "done";
    await rerender({ load, resetKey: filter });
    expect(box.current!.items).toEqual([]);
    expect(box.current!.loading).toBe(true);
    await act(async () => { stale.resolve({ items: rows("o-late"), nextCursor: null }); await stale.promise; });
    expect(box.current!.items).toEqual([]);
    await act(async () => { pending.get("done")!.resolve({ items: rows("d1"), nextCursor: null }); });
    expect(box.current!.items.map((r) => r.id)).toEqual(["d1"]);
  });

  it("first page failure sets error and keeps previous items", async () => {
    let fail = false;
    const load = vi.fn(async (): Promise<CursorPage<Row>> => {
      if (fail) throw new Error("down");
      return { items: rows("a"), nextCursor: null };
    });
    const { box } = await render({ load });
    await settle();
    fail = true;
    await act(async () => { await box.current!.refresh(); });
    expect(box.current!.error).toBe(true);
    expect(box.current!.items.map((r) => r.id)).toEqual(["a"]);
  });

  it("enabled=false does not fetch until refresh", async () => {
    const load = vi.fn(async (): Promise<CursorPage<Row>> => ({ items: rows("a"), nextCursor: null }));
    const { box } = await render({ load, enabled: false });
    await settle();
    expect(load).not.toHaveBeenCalled();
    await act(async () => { await box.current!.refresh(); });
    expect(box.current!.items).toHaveLength(1);
  });
});

describe("useCursorList races", () => {
  it("first render is already loading (no empty-state frame before the effect)", async () => {
    const seen: boolean[] = [];
    function Probe() {
      const list = useCursorList<Row>({ load: () => new Promise(() => undefined), getKey: (row) => row.id });
      seen.push(list.loading);
      return null;
    }
    view = await mount(<Probe />);
    expect(seen[0]).toBe(true);
  });

  it("resetKey switch renders cleared + loading in the same commit; the old key's rows never show", async () => {
    const answers: ReturnType<typeof deferred<CursorPage<Row>>>[] = [];
    const frames: { key: string; ids: string[]; loading: boolean }[] = [];
    const load = () => {
      const d = deferred<CursorPage<Row>>();
      answers.push(d);
      return d.promise;
    };
    function Probe({ k }: { k: string }) {
      const list = useCursorList<Row>({ load, getKey: (row) => row.id, resetKey: k });
      frames.push({ key: k, ids: list.items.map((r) => r.id), loading: list.loading });
      return null;
    }
    view = await mount(<Probe k="a" />);
    await act(async () => { answers[0]!.resolve({ items: rows("a1"), nextCursor: null }); });
    expect(frames[frames.length - 1]).toEqual({ key: "a", ids: ["a1"], loading: false });
    await view.rerender(<Probe k="b" />);
    expect(frames.find((frame) => frame.key === "b")).toEqual({ key: "b", ids: [], loading: true });
    expect(frames.filter((frame) => frame.key === "b").every((frame) => !frame.ids.includes("a1"))).toBe(true);
  });

  it("resetKey switch aborts an in-flight refresh", async () => {
    const signals: AbortSignal[] = [];
    const load = (_cursor: string | null, { signal }: { signal: AbortSignal }) => {
      signals.push(signal);
      return new Promise<CursorPage<Row>>(() => undefined);
    };
    const { rerender } = await render({ load, resetKey: "a" });
    await rerender({ load, resetKey: "b" });
    expect(signals[0]!.aborted).toBe(true);
    expect(signals[signals.length - 1]!.aborted).toBe(false);
  });
});

describe("useCursorList 懒加载与失败重试", () => {
  it("enabled=false: unmounting aborts a manually started in-flight first page", async () => {
    const signals: AbortSignal[] = [];
    const load = (_cursor: string | null, { signal }: { signal: AbortSignal }) => {
      signals.push(signal);
      return new Promise<CursorPage<Row>>(() => undefined);
    };
    const { box } = await render({ load, enabled: false });
    expect(signals).toHaveLength(0);
    await act(async () => { void box.current!.refresh(); });
    expect(signals).toHaveLength(1);
    expect(signals[0]!.aborted).toBe(false);
    await view!.unmount();
    expect(signals[0]!.aborted).toBe(true);
  });

  it("enabled=false: changing resetKey clears the previous key's rows in the same commit, aborts in-flight, and does not fetch", async () => {
    const signals: AbortSignal[] = [];
    let hang = false;
    const load = vi.fn(async (_cursor: string | null, { signal }: { signal: AbortSignal }): Promise<CursorPage<Row>> => {
      signals.push(signal);
      if (hang) return new Promise<CursorPage<Row>>(() => undefined);
      return { items: rows("alice-1"), nextCursor: "2" };
    });
    const frames: string[][] = [];
    const box: { current: CursorList<Row> | null } = { current: null };
    function Probe({ k }: { k: string }) {
      const list = useCursorList<Row>({ load, getKey: (row) => row.id, resetKey: k, enabled: false });
      frames.push(list.items.map((r) => r.id));
      box.current = list;
      return null;
    }
    view = await mount(<Probe k="alice" />);
    await act(async () => { await box.current!.refresh(); });
    expect(box.current!.items.map((r) => r.id)).toEqual(["alice-1"]);
    hang = true;
    await act(async () => { void box.current!.refresh(); });
    frames.length = 0;
    await view.rerender(<Probe k="bob" />);
    expect(frames[0]).toEqual([]);
    expect(box.current!.items).toEqual([]);
    expect(box.current!.loading).toBe(false);
    expect(box.current!.hasMore).toBe(false);
    expect(signals[signals.length - 1]!.aborted).toBe(true);
    const calls = load.mock.calls.length;
    await settle();
    expect(load).toHaveBeenCalledTimes(calls);
  });

  it("enabled=false: toggling enabled off without a key change keeps the rows", async () => {
    const load = vi.fn(async (): Promise<CursorPage<Row>> => ({ items: rows("a"), nextCursor: null }));
    const { box, rerender } = await render({ load, resetKey: "k" });
    await settle();
    await rerender({ load, resetKey: "k", enabled: false });
    expect(box.current!.items.map((r) => r.id)).toEqual(["a"]);
  });

  it("reset() is the retry after a failed first page: the previous round's rows are gone while retrying and stay gone if it fails again", async () => {
    let mode: "ok" | "fail" | "hang" = "ok";
    const retry = deferred<CursorPage<Row>>();
    const load = vi.fn(async (): Promise<CursorPage<Row>> => {
      if (mode === "fail") throw new Error("down");
      if (mode === "hang") return retry.promise;
      return { items: rows("old"), nextCursor: null };
    });
    const { box } = await render({ load });
    await settle();
    mode = "fail";
    await act(async () => { await box.current!.refresh(); });
    // refresh 失败:带着旧条目报错(宿主可选择继续显示)。
    expect(box.current!.error).toBe(true);
    expect(box.current!.items.map((r) => r.id)).toEqual(["old"]);
    mode = "hang";
    await act(async () => { void box.current!.reset(); });
    expect(box.current!.items).toEqual([]);
    expect(box.current!.loading).toBe(true);
    expect(box.current!.error).toBe(false);
    mode = "fail";
    await act(async () => { retry.reject(new Error("still down")); await retry.promise.catch(() => undefined); });
    expect(box.current!.error).toBe(true);
    expect(box.current!.items).toEqual([]);
  });
});

describe("useCursorList pagesLoaded", () => {
  it("counts completed load-more rounds (an empty page counts), a failed round does not, refresh / reset zero it", async () => {
    let fail = false;
    const load = vi.fn(async (cursor: string | null): Promise<CursorPage<Row>> => {
      if (cursor === null) return { items: rows("a"), nextCursor: "2" };
      if (fail) throw new Error("down");
      return cursor === "2" ? { items: rows("b"), nextCursor: "3" } : { items: [], nextCursor: null };
    });
    const { box } = await render({ load });
    await settle();
    expect(box.current!.pagesLoaded).toBe(0);
    fail = true;
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.loadMoreFailed).toBe(true);
    expect(box.current!.pagesLoaded).toBe(0);
    fail = false;
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.pagesLoaded).toBe(1);
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.items.map((r) => r.id)).toEqual(["a", "b"]);
    expect(box.current!.hasMore).toBe(false);
    expect(box.current!.pagesLoaded).toBe(2);
    await act(async () => { await box.current!.refresh(); });
    expect(box.current!.pagesLoaded).toBe(0);
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.pagesLoaded).toBe(1);
    await act(async () => { await box.current!.reset(); });
    expect(box.current!.pagesLoaded).toBe(0);
  });
});

describe("CursorListStore", () => {
  it("loadMore during a refresh is ignored: the old cursor chain never grafts onto the new first page", async () => {
    const first = deferred<CursorPage<Row>>();
    const load = vi.fn((cursor: string | null) => (cursor === null ? first.promise : Promise.resolve({ items: rows("old21"), nextCursor: "old-40" })));
    const store = new CursorListStore<Row>({ load, getKey: (row) => row.id });
    store.update({ items: rows("old1"), nextCursor: "old-20" });
    const refreshing = store.refresh();
    // 刷新期间「加载更多」同样忙(LoadMore 只接这一个标志)。
    expect(store.getState().loadingMore).toBe(true);
    expect(await store.loadMore()).toEqual({ status: "stale" });
    first.resolve({ items: rows("new1"), nextCursor: "new-20" });
    await refreshing;
    expect(store.getState().items.map((r) => r.id)).toEqual(["new1"]);
    expect(store.getState().nextCursor).toBe("new-20");
    expect(store.getState().loadingMore).toBe(false);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("a loadMore answer arriving after reset() is dropped and its signal aborted", async () => {
    const more = deferred<CursorPage<Row>>();
    let signal: AbortSignal | undefined;
    const store = new CursorListStore<Row>({ load: (_cursor, s) => { signal = s; return more.promise; }, getKey: (row) => row.id });
    store.update({ items: rows("a"), nextCursor: "2" });
    const run = store.loadMore();
    store.reset();
    expect(signal!.aborted).toBe(true);
    more.resolve({ items: rows("late"), nextCursor: null });
    expect(await run).toEqual({ status: "stale" });
    expect(store.getState().items).toEqual([]);
    expect(store.getState().nextCursor).toBeNull();
  });


  it("accept filters incoming rows; invalidate drops in-flight answers and bumps generation", async () => {
    const answer = deferred<CursorPage<Row>>();
    const store = new CursorListStore<Row>({ load: () => answer.promise, getKey: (row) => row.id, accept: (row) => row.id !== "gone" });
    const run = store.refresh();
    const gen = store.generation;
    store.invalidate();
    expect(store.generation).toBe(gen + 1);
    expect(store.getState().loading).toBe(false);
    answer.resolve({ items: rows("a", "gone"), nextCursor: null });
    expect(await run).toEqual({ status: "stale" });
    expect(store.getState().items).toEqual([]);
    const ok = new CursorListStore<Row>({ load: async () => ({ items: rows("a", "gone", "a"), nextCursor: null }), getKey: (row) => row.id, accept: (row) => row.id !== "gone" });
    await ok.refresh();
    expect(ok.getState().items.map((r) => r.id)).toEqual(["a"]);
  });
});
