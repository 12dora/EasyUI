// @vitest-environment happy-dom
/**
 * 用户风险:换键那一趟渲染里(含 React 随后丢弃重来的那趟)调用方读到的 `stale` / `data` 还是旧键的,
 * 调用方在渲染期据此同步自己的状态时,会把「新资源」当成已落地(如切换视图时新列配旧行)。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { clearAsyncDataCache } from "./async-data-cache";
import { useAsyncData } from "./use-async-data";
import { controlled, flush, resolveCall } from "./use-async-data.test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Frame {
  key: string;
  data: string | null;
  stale: boolean;
  loading: boolean;
}

/** 渲染函数体里每一趟拿到的返回值(包含渲染期同步触发的重渲染前的那一趟)。 */
const frames: Frame[] = [];
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  frames.length = 0;
  clearAsyncDataCache();
});

function Probe({ load, k, keepPrevious }: { load: (signal: AbortSignal) => Promise<string>; k: string; keepPrevious: boolean }) {
  const result = useAsyncData(load, true, { key: k, keepPrevious });
  frames.push({ key: k, data: result.data, stale: result.stale, loading: result.loading });
  return null;
}

async function switchTo(keepPrevious: boolean): Promise<Frame[]> {
  const source = controlled();
  view = await mount(<Probe load={source.load} k="/t/frame/A" keepPrevious={keepPrevious} />);
  await resolveCall(source.calls[0], "A");
  frames.length = 0;
  await flush(() => void view?.rerender(<Probe load={source.load} k="/t/frame/B" keepPrevious={keepPrevious} />));
  return frames.filter((frame) => frame.key === "/t/frame/B");
}

describe("useAsyncData 换键同一趟渲染", () => {
  it("keepPrevious 换资源:换键那趟渲染里就已是 A 的数据 + stale", async () => {
    const rendered = await switchTo(true);
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.every((frame) => frame.data === "A" && frame.stale && !frame.loading)).toBe(true);
  });

  it("默认换资源:换键那趟渲染里就已回加载态,没有 A 的数据", async () => {
    const rendered = await switchTo(false);
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.every((frame) => frame.data === null && frame.loading && !frame.stale)).toBe(true);
  });
});
