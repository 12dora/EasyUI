// @vitest-environment happy-dom
/**
 * 用户风险:回到列表页先看到整屏骨架(缓存没用上)、写操作后失效让列表闪成空白再出来、
 * 换了筛选条件却还看到上一个条件的条目、换人 / 登出后下一个人先看到上一个人的列表。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ASYNC_DATA_MAX_ENTRIES, asyncDataGeneration, clearAsyncDataCache, hasAsyncData, invalidateAsyncData, readAsyncData, replaceAsyncData, writeAsyncData } from "./async-data-cache";
import { useCursorList, type CursorList, type CursorListOptions, type CursorPage } from "./use-cursor-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string }
type Props = Omit<CursorListOptions<Row>, "getKey">;

const rows = (...ids: string[]): Row[] => ids.map((id) => ({ id }));
const ids = (list: CursorList<Row> | null) => list!.items.map((r) => r.id);

let view: MountedView | null = null;
const box: { current: CursorList<Row> | null } = { current: null };
/** 每次渲染记下 items 的 id 串,断言「没有闪空」。 */
let frames: string[][] = [];

function Harness(props: Props) {
  const list = useCursorList({ ...props, getKey: (row) => row.id });
  box.current = list;
  frames.push(list.items.map((r) => r.id));
  return null;
}

beforeEach(() => {
  frames = [];
  box.current = null;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  clearAsyncDataCache({ refetch: false });
});

async function show(props: Props) {
  view = await mount(<Harness {...props} />);
}

function pages(first: string[], next: string | null = null) {
  return vi.fn(async (cursor: string | null): Promise<CursorPage<Row>> => (cursor === null ? { items: rows(...first), nextCursor: next, total: first.length } : { items: rows("z"), nextCursor: null }));
}

describe("useCursorList cacheKey", () => {
  it("writes the first page into the shared async-data cache, later pages stay out", async () => {
    const load = pages(["a", "b"], "2");
    await show({ load, cacheKey: "/k/list" });
    await settle();
    expect(readAsyncData<CursorPage<Row>>("/k/list")).toEqual({ items: rows("a", "b"), nextCursor: "2", total: 2 });
    await act(async () => { await box.current!.loadMore(); });
    expect(readAsyncData<CursorPage<Row>>("/k/list")!.items).toEqual(rows("a", "b"));
  });

  it("remount with a cached first page shows it at once (no loading-empty frame) and revalidates", async () => {
    const first = pages(["a", "b"]);
    await show({ load: first, cacheKey: "/k/list" });
    await settle();
    await view!.unmount();
    view = null;
    frames = [];
    const second = pages(["a", "b", "c"]);
    let resolve!: (page: CursorPage<Row>) => void;
    second.mockImplementationOnce(() => new Promise<CursorPage<Row>>((res) => { resolve = res; }));
    await show({ load: second, cacheKey: "/k/list" });
    expect(frames.every((f) => f.join() === "a,b" || f.length === 0)).toBe(true);
    expect(ids(box.current)).toEqual(["a", "b"]);
    expect(box.current!.loading).toBe(true);
    expect(second).toHaveBeenCalledTimes(1);
    await act(async () => { resolve({ items: rows("a", "b", "c"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["a", "b", "c"]);
    expect(box.current!.loading).toBe(false);
    expect(readAsyncData<CursorPage<Row>>("/k/list")!.items).toEqual(rows("a", "b", "c"));
  });

  it("without a cache hit the first frame is still the loading state", async () => {
    await show({ load: () => new Promise<CursorPage<Row>>(() => undefined), cacheKey: "/k/miss" });
    expect(box.current!.items).toEqual([]);
    expect(box.current!.loading).toBe(true);
  });

  it("invalidateAsyncData(prefix) refreshes the first page and keeps the rows on screen", async () => {
    const answers: Array<(page: CursorPage<Row>) => void> = [];
    const load = vi.fn(() => new Promise<CursorPage<Row>>((res) => { answers.push(res); }));
    await show({ load, cacheKey: "/orders?page=1" });
    await act(async () => { answers[0]({ items: rows("a", "b"), nextCursor: null }); });
    frames = [];
    await act(async () => { invalidateAsyncData("/orders"); });
    expect(load).toHaveBeenCalledTimes(2);
    expect(ids(box.current)).toEqual(["a", "b"]);
    expect(box.current!.loading).toBe(true);
    await act(async () => { answers[1]({ items: rows("a", "b", "n"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["a", "b", "n"]);
    expect(frames.every((f) => f.length >= 2)).toBe(true);
    expect(readAsyncData<CursorPage<Row>>("/orders?page=1")!.items).toEqual(rows("a", "b", "n"));
  });

  it("a prefix that does not match leaves the list alone", async () => {
    const load = pages(["a"]);
    await show({ load, cacheKey: "/orders?page=1" });
    await settle();
    await act(async () => { invalidateAsyncData("/users"); });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("a refresh that fails after invalidation keeps the rows and flags the error", async () => {
    let fail = false;
    const load = vi.fn(async (): Promise<CursorPage<Row>> => { if (fail) throw new Error("boom"); return { items: rows("a"), nextCursor: null }; });
    await show({ load, cacheKey: "/orders" });
    await settle();
    fail = true;
    await act(async () => { invalidateAsyncData("/orders"); });
    await settle();
    expect(ids(box.current)).toEqual(["a"]);
    expect(box.current!.error).toBe(true);
    expect(hasAsyncData("/orders")).toBe(false);
  });

  it("an invalidation during the first load drops the stale answer from the cache", async () => {
    const answers: Array<(page: CursorPage<Row>) => void> = [];
    const load = vi.fn(() => new Promise<CursorPage<Row>>((res) => { answers.push(res); }));
    await show({ load, cacheKey: "/orders" });
    const startedAt = asyncDataGeneration("/orders");
    await act(async () => { invalidateAsyncData("/orders"); });
    expect(asyncDataGeneration("/orders")).toBeGreaterThan(startedAt);
    await act(async () => { answers[0]({ items: rows("old"), nextCursor: null }); });
    expect(hasAsyncData("/orders")).toBe(false);
    await act(async () => { answers[1]({ items: rows("new"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["new"]);
    expect(readAsyncData<CursorPage<Row>>("/orders")!.items).toEqual(rows("new"));
  });

});

describe("useCursorList cacheKey 换键与缓存事件", () => {
  it("changing only resetKey wipes the rows and does not read the cache", async () => {
    const load = pages(["a", "b"]);
    await show({ load, cacheKey: "/k/list", resetKey: "x" });
    await settle();
    let resolve!: (page: CursorPage<Row>) => void;
    load.mockImplementationOnce(() => new Promise<CursorPage<Row>>((res) => { resolve = res; }));
    await view!.rerender(<Harness load={load} cacheKey="/k/list" resetKey="y" />);
    expect(ids(box.current)).toEqual([]);
    expect(box.current!.loading).toBe(true);
    await act(async () => { resolve({ items: rows("q"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["q"]);
  });

  it("changing cacheKey never shows the previous key's rows; a cached new key paints at once", async () => {
    writeAsyncData("/k/b", { items: rows("b1"), nextCursor: null, total: 1 }, asyncDataGeneration("/k/b"));
    const load = pages(["a1"]);
    await show({ load, cacheKey: "/k/a", resetKey: "a" });
    await settle();
    frames = [];
    let resolve!: (page: CursorPage<Row>) => void;
    load.mockImplementationOnce(() => new Promise<CursorPage<Row>>((res) => { resolve = res; }));
    await view!.rerender(<Harness load={load} cacheKey="/k/b" resetKey="b" />);
    expect(frames.some((f) => f.includes("a1"))).toBe(false);
    expect(ids(box.current)).toEqual(["b1"]);
    await act(async () => { resolve({ items: rows("b1", "b2"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["b1", "b2"]);
  });

  it("replaceAsyncData on the same key paints the written first page, refetch:false skips the reread", async () => {
    const load = pages(["a"]);
    await show({ load, cacheKey: "/k/list" });
    await settle();
    await act(async () => { replaceAsyncData("/k/list", { items: rows("w1", "w2"), nextCursor: null, total: 2 }, { refetch: false }); });
    expect(ids(box.current)).toEqual(["w1", "w2"]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(box.current!.loading).toBe(false);
  });

  it("clearAsyncDataCache drops the rows at once and refetches for the new identity", async () => {
    const load = pages(["a"]);
    await show({ load, cacheKey: "/k/list" });
    await settle();
    let resolve!: (page: CursorPage<Row>) => void;
    load.mockImplementationOnce(() => new Promise<CursorPage<Row>>((res) => { resolve = res; }));
    await act(async () => { clearAsyncDataCache(); });
    expect(ids(box.current)).toEqual([]);
    expect(load).toHaveBeenCalledTimes(2);
    await act(async () => { resolve({ items: rows("n"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["n"]);
  });

  it("clear with refetch:false (logout) empties the list without a new request", async () => {
    const load = pages(["a"]);
    await show({ load, cacheKey: "/k/list" });
    await settle();
    await act(async () => { clearAsyncDataCache({ refetch: false }); });
    expect(ids(box.current)).toEqual([]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("shares the max-entries policy: the oldest key is evicted past the cap", async () => {
    await show({ load: pages(["a"]), cacheKey: "/cap/0" });
    await settle();
    for (let i = 1; i <= ASYNC_DATA_MAX_ENTRIES; i += 1) writeAsyncData(`/cap/${i}`, i, asyncDataGeneration(`/cap/${i}`));
    expect(hasAsyncData("/cap/0")).toBe(false);
  });

  it("an enabled:false list does not follow invalidation or read the cache", async () => {
    writeAsyncData("/k/list", { items: rows("c"), nextCursor: null }, asyncDataGeneration("/k/list"));
    const load = pages(["a"]);
    await show({ load, cacheKey: "/k/list", enabled: false });
    expect(ids(box.current)).toEqual([]);
    await act(async () => { invalidateAsyncData("/k"); });
    expect(load).not.toHaveBeenCalled();
  });
});

describe("useCursorList 第一页统一提交", () => {
  it("cache hit with duplicate ids shows the same rows as a network first page (deduped)", async () => {
    writeAsyncData("/k/list", { items: rows("a", "a", "b"), nextCursor: null }, asyncDataGeneration("/k/list"));
    let resolve!: (page: CursorPage<Row>) => void;
    const load = vi.fn(() => new Promise<CursorPage<Row>>((res) => { resolve = res; }));
    await show({ load, cacheKey: "/k/list" });
    expect(ids(box.current)).toEqual(["a", "b"]);
    await act(async () => { resolve({ items: rows("a", "a", "b"), nextCursor: null }); });
    expect(ids(box.current)).toEqual(["a", "b"]);
  });

  it("write-through after a failed refresh clears the error flags", async () => {
    let fail = false;
    const load = vi.fn(async (): Promise<CursorPage<Row>> => { if (fail) throw new Error("boom"); return { items: rows("a"), nextCursor: null }; });
    await show({ load, cacheKey: "/k/list" });
    await settle();
    fail = true;
    await act(async () => { await box.current!.refresh(); });
    expect(box.current!.error).toBe(true);
    await act(async () => { replaceAsyncData("/k/list", { items: rows("w", "w", "x"), nextCursor: "n" }, { refetch: false }); });
    expect(ids(box.current)).toEqual(["w", "x"]);
    expect(box.current!.error).toBe(false);
    expect(box.current!.hasMore).toBe(true);
  });

  it("write-through after paging resets pagesLoaded and loadMoreFailed", async () => {
    const load = pages(["a", "b"], "2");
    await show({ load, cacheKey: "/k/list" });
    await settle();
    await act(async () => { await box.current!.loadMore(); });
    expect(box.current!.pagesLoaded).toBe(1);
    expect(ids(box.current)).toEqual(["a", "b", "z"]);
    await act(async () => { replaceAsyncData("/k/list", { items: rows("w"), nextCursor: "2" }, { refetch: false }); });
    expect(ids(box.current)).toEqual(["w"]);
    expect(box.current!.pagesLoaded).toBe(0);
    expect(box.current!.loadMoreFailed).toBe(false);
  });
});
