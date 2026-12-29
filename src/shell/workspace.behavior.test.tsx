// @vitest-environment happy-dom
/**
 * 用户风险:侧栏收起后内容区变宽,页面却还按旧宽度排版(或者干脆读到 0 宽度把多栏压成一栏);
 * 只听窗口 resize 的旧图表在侧栏动画结束后不重新测量。工作区 store 必须如实发布 main 的内容宽度,
 * 测量前给 null(不是 0),并且侧栏通知只派发一次 resize。
 */
import { readFileSync } from "node:fs";
import { URL as NodeURL } from "node:url";
import { act, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BREAKPOINTS_REM } from "../breakpoints";
import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import {
  WORKSPACE_CLASS,
  notifyWorkspaceResized,
  useWorkspaceAtLeast,
  useWorkspaceObserver,
  useWorkspaceWidth,
  WorkspaceOwnerScope,
} from "./workspace";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ResizeCallback = (entries: ResizeObserverEntry[]) => void;

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly targets: Element[] = [];
  disconnected = false;
  constructor(readonly callback: ResizeCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
}

async function resizeTo(width: number, index = FakeResizeObserver.instances.length - 1): Promise<void> {
  const observer = FakeResizeObserver.instances[index];
  const entry = {
    target: observer.targets[0],
    contentBoxSize: [{ inlineSize: width, blockSize: 600 }],
    contentRect: { width, height: 600 },
  } as unknown as ResizeObserverEntry;
  await act(async () => observer.callback([entry]));
}

function Probe() {
  const ref = useRef<HTMLElement | null>(null);
  useWorkspaceObserver(ref);
  const width = useWorkspaceWidth();
  const lg = useWorkspaceAtLeast("lg");
  const xl = useWorkspaceAtLeast("xl");
  return (
    <main ref={ref} className={WORKSPACE_CLASS} data-test-id="ws-main">
      <span data-test-id="ws-width">{width === null ? "null" : String(width)}</span>
      <span data-test-id="ws-lg">{String(lg)}</span>
      <span data-test-id="ws-xl">{String(xl)}</span>
    </main>
  );
}

/** 只观测、不读取:模拟并存的第二个工作区(例如切换外壳的过渡期)。 */
function Observed({ id, layer }: { id: string; layer?: boolean }) {
  const ref = useRef<HTMLElement | null>(null);
  useWorkspaceObserver(ref, { layer });
  return <section ref={ref} data-test-id={id} />;
}

function Reader() {
  const width = useWorkspaceWidth();
  return <span data-test-id="ws-reader">{width === null ? "null" : String(width)}</span>;
}

function text(host: ParentNode, id: string): string | null | undefined {
  return host.querySelector(`[data-test-id='${id}']`)?.textContent;
}

let view: MountedView | null = null;

beforeEach(() => {
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("workspace store", () => {
  it("首次测量前是 null(不是 0),测量后发布 content-box 宽度", async () => {
    view = await mount(<Probe />);
    expect(text(view.host, "ws-width")).toBe("null");
    expect(text(view.host, "ws-lg")).toBe("null");
    expect(FakeResizeObserver.instances[0]?.targets[0]).toBe(view.host.querySelector("main"));

    await resizeTo(820);
    expect(text(view.host, "ws-width")).toBe("820");
  });

  it("断点布尔值按 >= 阈值计算,宽度变化后跟着翻转", async () => {
    view = await mount(<Probe />);
    await resizeTo(BREAKPOINTS_REM.workspace.lg * 16 - 1);
    expect(text(view.host, "ws-lg")).toBe("false");
    expect(text(view.host, "ws-xl")).toBe("false");

    await resizeTo(BREAKPOINTS_REM.workspace.lg * 16);
    expect(text(view.host, "ws-lg")).toBe("true");
    expect(text(view.host, "ws-xl")).toBe("false");

    await resizeTo(BREAKPOINTS_REM.workspace.xl * 16 + 40);
    expect(text(view.host, "ws-xl")).toBe("true");
  });

  it("AppShell 之外的读者共享同一宽度;观测元素卸载后回到 null", async () => {
    view = await mount(
      <>
        <Probe />
        <Reader />
      </>,
    );
    await resizeTo(1000);
    expect(text(view.host, "ws-reader")).toBe("1000");

    await view.rerender(<Reader />);
    expect(FakeResizeObserver.instances[0]?.disconnected).toBe(true);
    expect(text(view.host, "ws-reader")).toBe("null");
  });

  it("多个观测者并存:后挂的接管;它卸载后交还给上一个(用其最近测量),全部卸载才回到 null", async () => {
    view = await mount(
      <>
        <Observed id="first" />
        <Observed id="second" />
        <Reader />
      </>,
    );
    await resizeTo(800, 0);
    // 所有者是后挂的 second,first 的测量只记下、不发布。
    expect(text(view.host, "ws-reader")).toBe("null");
    await resizeTo(900, 1);
    expect(text(view.host, "ws-reader")).toBe("900");
    await resizeTo(820, 0);
    expect(text(view.host, "ws-reader")).toBe("900");

    await view.rerender(
      <>
        <Observed id="first" />
        <Reader />
      </>,
    );
    expect(FakeResizeObserver.instances[1]?.disconnected).toBe(true);
    expect(text(view.host, "ws-reader")).toBe("820");
    await resizeTo(760, 0);
    expect(text(view.host, "ws-reader")).toBe("760");

    await view.rerender(<Reader />);
    expect(text(view.host, "ws-reader")).toBe("null");
  });

  it("所有者之内:普通观测者不登记;layer 全屏层登记并接管,卸载后交还给外层工作区", async () => {
    const tree = (open: boolean) => (
      <>
        <Observed id="shell-main" />
        <WorkspaceOwnerScope>
          <Observed id="nested" />
          {open ? <Observed id="layer" layer /> : null}
        </WorkspaceOwnerScope>
        <Reader />
      </>
    );
    view = await mount(tree(true));
    // 外层 + 全屏层各一个观测器;嵌套的普通观测者不量。
    expect(FakeResizeObserver.instances.map((observer) => observer.targets[0]?.getAttribute("data-test-id"))).toEqual(["shell-main", "layer"]);
    await resizeTo(900, 0);
    expect(text(view.host, "ws-reader")).toBe("null");
    await resizeTo(1400, 1);
    expect(text(view.host, "ws-reader")).toBe("1400");

    await view.rerender(tree(false));
    expect(text(view.host, "ws-reader")).toBe("900");
  });

  it("断点按 rem × 根字号比较,与 ws-* 容器查询同口径(根字号 20px)", async () => {
    vi.stubGlobal("getComputedStyle", () => ({ fontSize: "20px" }) as CSSStyleDeclaration);
    view = await mount(<Probe />);
    // lg = 44rem = 880px @20px;按 16px 的 704px 算这里会误判为 true。
    await resizeTo(870);
    expect(text(view.host, "ws-lg")).toBe("false");
    await resizeTo(880);
    expect(text(view.host, "ws-lg")).toBe("true");
    expect(text(view.host, "ws-xl")).toBe("false");
    await resizeTo(1200);
    expect(text(view.host, "ws-xl")).toBe("true");
  });
});

describe("notifyWorkspaceResized", () => {
  it("同一帧内多次调用只派发一次 window resize", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    const onResize = vi.fn();
    window.addEventListener("resize", onResize);
    try {
      notifyWorkspaceResized();
      notifyWorkspaceResized();
      notifyWorkspaceResized();
      expect(frames).toHaveLength(1);
      expect(onResize).not.toHaveBeenCalled();

      frames[0]?.(0);
      expect(onResize).toHaveBeenCalledTimes(1);

      // 下一帧可以再次派发
      notifyWorkspaceResized();
      expect(frames).toHaveLength(2);
      frames[1]?.(16);
      expect(onResize).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener("resize", onResize);
    }
  });
});

describe("theme.css ws-* variants", () => {
  // happy-dom 换掉了全局 URL,读文件要用 node 自己的。
  const theme = readFileSync(new NodeURL("../theme.css", import.meta.url), "utf8");

  it("工作区容器覆盖 easy-workspace 与 antd 弹层正文", () => {
    const rule = /([^{}]+)\{\s*container: workspace \/ inline-size;\s*\}/.exec(theme);
    const selectors = rule?.[1] ?? "";
    expect(selectors).toContain(`.${WORKSPACE_CLASS}`);
    expect(selectors).toContain(".ant-modal-body");
    expect(selectors).toContain(".ant-drawer-body");
  });
});
