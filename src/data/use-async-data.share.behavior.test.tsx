// @vitest-environment happy-dom
/**
 * 用户风险:同一页上两个区块读同一个键各发一次 GET;一个区块关掉就把另一个还在等的请求掐断;
 * 共享请求失败时只有一个区块报错;写穿之后迟到的旧响应仍被画出来。
 */
import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { invalidateAsyncData, prefetchAsyncData, readAsyncData, replaceAsyncData } from "./async-data-cache";
import { controlled, flush, mountOwn, rejectCall, resolveCall, teardown, unmountProbe } from "./use-async-data.test-support";
import { useAsyncData, type AsyncData } from "./use-async-data";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(teardown);

const seen: Record<string, AsyncData<string>> = {};

function Reader({ name, load, dataKey }: { name: string; load: (signal: AbortSignal) => Promise<string>; dataKey: string }) {
  const result = useAsyncData(load, true, { key: dataKey });
  useEffect(() => {
    seen[name] = result;
  });
  return null;
}

interface Pair {
  a?: (signal: AbortSignal) => Promise<string>;
  b?: (signal: AbortSignal) => Promise<string>;
  dataKey: string;
}

/** 两个同键钩子;不给的那个不渲染(按位置协调:去掉 a 时 b 的实例与订阅不变,模拟某个区块卸载)。 */
function pair({ a, b, dataKey }: Pair) {
  return (
    <>
      {a ? <Reader name="a" load={a} dataKey={dataKey} /> : null}
      {b ? <Reader name="b" load={b} dataKey={dataKey} /> : null}
    </>
  );
}

const showPair = (input: Pair) => mountOwn(pair(input));

describe("useAsyncData 同键共用在途请求", () => {
  it("两个同键钩子只发一次 GET,结果两边都画", async () => {
    const source = controlled();
    await showPair({ a: source.load, b: source.load, dataKey: "/t/share" });
    expect(source.calls).toHaveLength(1);
    await resolveCall(source.calls[0], "v1");
    expect(seen.a).toMatchObject({ data: "v1", loading: false });
    expect(seen.b).toMatchObject({ data: "v1", loading: false });
    expect(readAsyncData("/t/share")).toBe("v1");
  });

  it("并入者拿到独立拷贝:一方就地改数据不影响另一方", async () => {
    let settle: (value: { n: number[] }) => void = () => undefined;
    const rows = {
      load: () =>
        new Promise<{ n: number[] }>((resolve) => {
          settle = resolve;
        }),
    };
    const results: Record<string, { n: number[] } | null> = {};
    function RowsReader({ name }: { name: string }) {
      const result = useAsyncData(rows.load, true, { key: "/t/share-copy" });
      useEffect(() => {
        results[name] = result.data;
      });
      return null;
    }
    await mountOwn(
      <>
        <RowsReader name="a" />
        <RowsReader name="b" />
      </>,
    );
    await flush(() => settle({ n: [3, 1, 2] }));
    results.a?.n.sort();
    expect(results.a?.n).toEqual([1, 2, 3]);
    expect(results.b?.n).toEqual([3, 1, 2]);
  });

  it("先发起者的 load 生效,后到者的 load 不调用", async () => {
    const first = controlled();
    const second = controlled();
    await showPair({ a: first.load, b: second.load, dataKey: "/t/first-wins" });
    expect(first.calls).toHaveLength(1);
    expect(second.calls).toHaveLength(0);
    await resolveCall(first.calls[0], "first");
    expect(seen.b.data).toBe("first");
  });

  it("一个钩子卸载不中止请求,另一个照常落地;最后一个卸载才中止", async () => {
    const source = controlled();
    const view = await showPair({ a: source.load, b: source.load, dataKey: "/t/refs" });
    await view.rerender(pair({ b: source.load, dataKey: "/t/refs" }));
    expect(source.calls).toHaveLength(1);
    expect(source.calls[0].signal.aborted).toBe(false);
    await resolveCall(source.calls[0], "kept");
    expect(seen.b.data).toBe("kept");
    const next = controlled();
    await view.rerender(pair({ a: next.load, b: next.load, dataKey: "/t/refs-2" }));
    await unmountProbe();
    expect(next.calls).toHaveLength(1);
    expect(next.calls[0].signal.aborted).toBe(true);
  });

  it("共享请求失败:两个钩子都进失败态", async () => {
    const source = controlled();
    await showPair({ a: source.load, b: source.load, dataKey: "/t/share-fail" });
    await rejectCall(source.calls[0], { status: 503 });
    expect(seen.a).toMatchObject({ error: true, failure: { status: 503 } });
    expect(seen.b).toMatchObject({ error: true, failure: { status: 503 } });
  });

  it("写穿中止共享请求,两个钩子的重读并成一份新请求", async () => {
    const source = controlled();
    await showPair({ a: source.load, b: source.load, dataKey: "/t/share-write" });
    await flush(() => replaceAsyncData("/t/share-write", "saved"));
    expect(source.calls[0].signal.aborted).toBe(true);
    expect(source.calls).toHaveLength(2);
    expect(seen.a).toMatchObject({ data: "saved", refreshing: true });
    await resolveCall(source.calls[0], "stale");
    expect(seen.b.data).toBe("saved");
    await resolveCall(source.calls[1], "fresh");
    expect(seen.a.data).toBe("fresh");
    expect(seen.b.data).toBe("fresh");
  });

  it("前缀不命中的失效不掐断别的键的在途请求;此后同键读取仍并入这一份", async () => {
    const source = controlled();
    const view = await showPair({ a: source.load, dataKey: "/t/elsewhere" });
    await flush(() => invalidateAsyncData("/t/orders"));
    expect(source.calls[0].signal.aborted).toBe(false);
    await view.rerender(pair({ a: source.load, b: source.load, dataKey: "/t/elsewhere" }));
    expect(source.calls).toHaveLength(1);
    await resolveCall(source.calls[0], "landed");
    expect(seen.a).toMatchObject({ data: "landed", error: false });
    expect(seen.b).toMatchObject({ data: "landed", error: false });
    expect(readAsyncData("/t/elsewhere")).toBe("landed");
  });

  it("钩子加载在飞时预取并入它:不调用预取的 load,随它结算", async () => {
    const page = controlled();
    const warm = controlled();
    await showPair({ a: page.load, dataKey: "/t/prefetch-joins" });
    let settled = false;
    await flush(() => {
      void prefetchAsyncData("/t/prefetch-joins", warm.load).then(() => {
        settled = true;
      });
    });
    expect(warm.calls).toHaveLength(0);
    expect(settled).toBe(false);
    await resolveCall(page.calls[0], "page");
    expect(settled).toBe(true);
    expect(readAsyncData("/t/prefetch-joins")).toBe("page");
  });
});
