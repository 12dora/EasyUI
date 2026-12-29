// @vitest-environment happy-dom
/**
 * 用户风险:调用方在读取失败时顺手失效本资源,游标列表就陷入「失败 → 失效 → 重取 → 失败」的死循环;
 * 带旧条目的失败态则只该重取一次,成功后才恢复重取。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { clearAsyncDataCache, invalidateAsyncData } from "./async-data-cache";
import { useCursorList, type CursorList, type CursorPage } from "./use-cursor-list";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string }

let view: MountedView | null = null;
const box: { current: CursorList<Row> | null } = { current: null };

function Harness({ load }: { load: (cursor: string | null) => Promise<CursorPage<Row>> }) {
  box.current = useCursorList({ load, getKey: (row) => row.id, cacheKey: "/retry/list" });
  return null;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  box.current = null;
  clearAsyncDataCache({ refetch: false });
});

/** 按脚本依次成功(true)/失败(false)的 load。 */
function scripted(...outcomes: boolean[]) {
  let call = 0;
  return vi.fn(async (): Promise<CursorPage<Row>> => {
    const ok = outcomes[Math.min(call, outcomes.length - 1)];
    call += 1;
    if (!ok) throw new Error("boom");
    return { items: [{ id: "a" }], nextCursor: null };
  });
}

async function show(load: ReturnType<typeof scripted>) {
  view = await mount(<Harness load={load} />);
  await settle();
}

const invalidate = () => act(async () => { invalidateAsyncData("/retry"); await settle(); });

describe("useCursorList 失效重取的失败上限", () => {
  it("没有条目可画的失败态:失效不重取", async () => {
    const load = scripted(false);
    await show(load);
    expect(box.current).toMatchObject({ error: true, items: [] });
    await invalidate();
    await invalidate();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("带旧条目的失败态:每次失败后只重取一次,成功后恢复", async () => {
    const load = scripted(true, false, false, true, false, false);
    await show(load);
    await invalidate(); // 2: 失败
    await invalidate(); // 3: 重取一次,仍失败
    expect(box.current).toMatchObject({ error: true });
    await invalidate(); // 不再重取
    expect(load).toHaveBeenCalledTimes(3);
    await act(async () => { await box.current!.refresh(); }); // 4: 成功
    expect(box.current).toMatchObject({ error: false });
    await invalidate(); // 5: 失败
    await invalidate(); // 6: 允许再重取一次
    expect(load).toHaveBeenCalledTimes(6);
    await invalidate();
    expect(load).toHaveBeenCalledTimes(6);
  });

  it("手动刷新(即使失败)重新给失效重取一次机会", async () => {
    const load = scripted(true, false, false, false, false);
    await show(load);
    await invalidate(); // 2: 失败
    await invalidate(); // 3: 重取一次,仍失败
    await invalidate(); // 不再重取
    expect(load).toHaveBeenCalledTimes(3);
    await act(async () => { await box.current!.refresh(); }); // 4: 手动刷新,仍失败
    await invalidate(); // 5: 允许再重取一次
    expect(load).toHaveBeenCalledTimes(5);
    await invalidate();
    expect(load).toHaveBeenCalledTimes(5);
  });
});
