// @vitest-environment happy-dom
/**
 * 用户风险:部署后旧分包 404 / WebView 断网时,一个 ? 或 ⓘ 把整页带崩白屏;
 * 失败后永远不再重试;部件自身的 bug 被静默吞成占位,谁也发现不了。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, Component, useState, type ReactNode } from "react";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ErrorReporterProvider } from "../errors/error-reporter";
import type { ErrorReport } from "../errors/report";
import { lazyPart } from "./lazy-part";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function Ready({ text }: { text: string }) {
  return <span data-test-id="ready">{text}</span>;
}

const fallback = ({ text }: { text: string }) => <span data-test-id="placeholder">{text}</span>;

class Outer extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <span data-test-id="outer-caught" /> : this.props.children;
  }
}

describe("lazyPart", () => {
  it("加载期间渲染 fallback(同一 props),就绪后换成部件", async () => {
    let resolve: (component: typeof Ready) => void = () => {};
    const Part = lazyPart(() => new Promise<typeof Ready>((res) => { resolve = res; }), { fallback });
    view = await mount(<Part text="甲" />);
    expect(view.host.querySelector("[data-test-id='placeholder']")?.textContent).toBe("甲");
    resolve(Ready);
    await settle();
    expect(view.host.querySelector("[data-test-id='ready']")?.textContent).toBe("甲");
    expect(view.host.querySelector("[data-test-id='placeholder']")).toBeNull();
  });

  it("分包加载失败:停在 fallback,不抛给上层;下一次挂载重试一次,之后不再请求", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const loader = vi.fn(() => Promise.reject(new Error("ChunkLoadError")));
    const Part = lazyPart<{ text: string }>(loader, { fallback });
    const tree = <Outer><Part text="乙" /></Outer>;
    view = await mount(tree);
    await settle();
    expect(view.host.querySelector("[data-test-id='placeholder']")?.textContent).toBe("乙");
    expect(view.host.querySelector("[data-test-id='outer-caught']")).toBeNull();
    expect(loader).toHaveBeenCalledTimes(1);
    await view.unmount();
    view = await mount(tree);
    await settle();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(view.host.querySelector("[data-test-id='placeholder']")).not.toBeNull();
    await view.unmount();
    view = await mount(tree);
    await settle();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(view.host.querySelector("[data-test-id='placeholder']")?.textContent).toBe("乙");
  });

  it("重试成功则渲染部件", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const loader = vi.fn<() => Promise<typeof Ready>>().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(Ready);
    const Part = lazyPart(loader, { fallback });
    view = await mount(<Part text="丙" />);
    await settle();
    expect(view.host.querySelector("[data-test-id='placeholder']")).not.toBeNull();
    await view.unmount();
    view = await mount(<Part text="丙" />);
    await settle();
    expect(view.host.querySelector("[data-test-id='ready']")?.textContent).toBe("丙");
  });

  it("部件自身的渲染错误不被吞:照常抛给上层边界", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    function Broken(): ReactNode {
      throw new Error("bug");
    }
    const Part = lazyPart<{ text: string }>(() => Promise.resolve(Broken), { fallback });
    view = await mount(<Outer><Part text="丁" /></Outer>);
    await settle();
    expect(view.host.querySelector("[data-test-id='outer-caught']")).not.toBeNull();
  });
});

describe("lazyPart 失败回调与失败态", () => {
  it("onFailure:加载失败时带原因与 props 调一次;返回节点替换 fallback,不返回则仍是 fallback", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cause = new Error("ChunkLoadError");
    const onFailure = vi.fn((_error: unknown, { text }: { text: string }) => <span data-test-id="failed">{`失败:${text}`}</span>);
    const Part = lazyPart<{ text: string }>(() => Promise.reject(cause), { fallback, onFailure });
    view = await mount(<Outer><Part text="戊" /></Outer>);
    await settle();
    expect(onFailure).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledWith(cause, { text: "戊" });
    expect(view.host.querySelector("[data-test-id='failed']")?.textContent).toBe("失败:戊");
    expect(view.host.querySelector("[data-test-id='placeholder']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='outer-caught']")).toBeNull();

    const silent = vi.fn();
    const Quiet = lazyPart<{ text: string }>(() => Promise.reject(cause), { fallback, onFailure: silent });
    await view.unmount();
    view = await mount(<Quiet text="己" />);
    await settle();
    expect(silent).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector("[data-test-id='placeholder']")?.textContent).toBe("己");
  });

  it("onFailure:不再重试的挂载也通知一次(在 effect 里,不在 render 中)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const loader = vi.fn(() => Promise.reject(new Error("offline")));
    let notify: (count: number) => void = () => undefined;
    let failures = 0;
    // 通知里更新另一个组件的 state:若在 render 中调用,React 会报 "Cannot update a component while rendering"
    const onFailure = vi.fn(() => {
      failures += 1;
      notify(failures);
    });
    const Part = lazyPart<{ text: string }>(loader, { fallback, onFailure });
    function Host() {
      const [count, setCount] = useState(0);
      notify = setCount;
      return (
        <>
          <span data-test-id="count">{count}</span>
          <Part text="庚" />
        </>
      );
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
      view = await mount(<Host />);
      await settle();
      if (attempt < 2) await view.unmount();
    }
    expect(loader).toHaveBeenCalledTimes(2);
    expect(onFailure).toHaveBeenCalledTimes(3);
    expect(view?.host.querySelector("[data-test-id='count']")?.textContent).toBe("3");
    expect(view?.host.querySelector("[data-test-id='placeholder']")?.textContent).toBe("庚");
    expect(error.mock.calls.some((args) => String(args[0]).includes("while rendering"))).toBe(false);
  });

  it("failure:加载失败渲染显式失败态(不再停在加载占位);重试新建 import,成功即揭示", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const loader = vi.fn<() => Promise<typeof Ready>>().mockRejectedValueOnce(new Error("ChunkLoadError")).mockResolvedValue(Ready);
    const failure = ({ text }: { text: string }, retry: () => void) => (
      <button type="button" data-test-id="failed" onClick={retry}>{`失败:${text}`}</button>
    );
    const Part = lazyPart(loader, { fallback, failure });
    view = await mount(<Outer><Part text="辛" /></Outer>);
    await settle();
    const failed = view.host.querySelector<HTMLButtonElement>("[data-test-id='failed']");
    expect(failed?.textContent).toBe("失败:辛");
    expect(view.host.querySelector("[data-test-id='placeholder']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='outer-caught']")).toBeNull();
    await act(async () => failed!.click());
    await settle();
    expect(loader).toHaveBeenCalledTimes(2);
    expect(view.host.querySelector("[data-test-id='ready']")?.textContent).toBe("辛");
    expect(view.host.querySelector("[data-test-id='failed']")).toBeNull();
  });

  it("failure:自动重试已用尽的挂载也直接是失败态并可重试,重试再失败回到失败态", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let fail = true;
    const loader = vi.fn(() => (fail ? Promise.reject(new Error("offline")) : Promise.resolve(Ready)));
    const failure = (_props: { text: string }, retry: () => void) => <button type="button" data-test-id="failed" onClick={retry} />;
    const Part = lazyPart(loader, { fallback, failure });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      view = await mount(<Part text="壬" />);
      await settle();
      await view.unmount();
    }
    expect(loader).toHaveBeenCalledTimes(2);
    view = await mount(<Part text="壬" />);
    await settle();
    expect(loader).toHaveBeenCalledTimes(2);
    const retry = () => act(async () => view!.host.querySelector<HTMLButtonElement>("[data-test-id='failed']")!.click());
    await retry();
    await settle();
    expect(loader).toHaveBeenCalledTimes(3);
    expect(view.host.querySelector("[data-test-id='failed']")).not.toBeNull();
    fail = false;
    await retry();
    await settle();
    expect(loader).toHaveBeenCalledTimes(4);
    expect(view.host.querySelector("[data-test-id='ready']")?.textContent).toBe("壬");
  });
});

describe("lazyPart 上报", () => {
  it("每个部件在页面生命周期内只上报一次:重挂载重试、用户重试再失败都不重复上报;另一个部件各报各的", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reports: ErrorReport[] = [];
    const wrap = (node: ReactNode) => (
      // dedupeMs=0:关掉上报层自己的去重,只验证 lazyPart 的「每部件一次」
      <ErrorReporterProvider appVersion="1" sink={(report) => void reports.push(report)} captureGlobal={false} dedupeMs={0}>
        {node}
      </ErrorReporterProvider>
    );
    const failure = (_props: { text: string }, retry: () => void) => <button type="button" data-test-id="failed" onClick={retry} />;
    const First = lazyPart<{ text: string }>(() => Promise.reject(new Error("ChunkLoadError A")), { fallback, failure });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      view = await mount(wrap(<First text="甲" />));
      await settle();
      if (attempt < 2) await view.unmount();
    }
    await act(async () => view!.host.querySelector<HTMLButtonElement>("[data-test-id='failed']")!.click());
    await settle();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ source: "boundary", message: "ChunkLoadError A" });
    const Second = lazyPart<{ text: string }>(() => Promise.reject(new Error("ChunkLoadError B")), { fallback });
    await view.unmount();
    view = await mount(wrap(<Second text="乙" />));
    await settle();
    expect(reports.map((report) => report.message)).toEqual(["ChunkLoadError A", "ChunkLoadError B"]);
  });

  it("没有 ErrorReporterProvider 时的失败不占上报额度:之后在 Provider 下失败仍会上报", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const reports: ErrorReport[] = [];
    const Part = lazyPart<{ text: string }>(() => Promise.reject(new Error("ChunkLoadError C")), { fallback });
    view = await mount(<Part text="丙" />);
    await settle();
    expect(reports).toHaveLength(0);
    await view.unmount();
    view = await mount(
      <ErrorReporterProvider appVersion="1" sink={(report) => void reports.push(report)} captureGlobal={false} dedupeMs={0}>
        <Part text="丙" />
      </ErrorReporterProvider>,
    );
    await settle();
    expect(reports.map((report) => report.message)).toEqual(["ChunkLoadError C"]);
  });
});
