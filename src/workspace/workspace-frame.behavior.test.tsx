// @vitest-environment happy-dom
/**
 * 用户风险:无外框页(答题、打印预览)自己拼 `<main>`,工作区宽度读不到(`useWorkspaceWidth` 一直 null)、
 * 打印预览带着入场动画、或答题页锁一屏后整页裁切。WorkspaceFrame 必须登记为工作区所有者、
 * 按 kind 给出正确的外框类,并把动效档位写在根节点上。
 */
import { act, createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { WORKSPACE_CLASS, WorkspaceOwnerScope, useWorkspaceWidth } from "../shell/workspace";
import { WorkspaceFrame } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type ResizeCallback = (entries: ResizeObserverEntry[]) => void;

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly targets: Element[] = [];
  constructor(readonly callback: ResizeCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {}
}

function WidthProbe() {
  const width = useWorkspaceWidth();
  return <span data-test-id="width">{width === null ? "null" : String(width)}</span>;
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
});

function frame(testId = "frame"): HTMLElement {
  if (!view) throw new Error("not mounted");
  return byTestId(view.host, testId);
}

describe("WorkspaceFrame 外框类", () => {
  it("fill:根是 easy-workspace main,锁一屏并裁切溢出", async () => {
    view = await mount(<WorkspaceFrame kind="fill" testId="frame">内容</WorkspaceFrame>);
    const main = frame();
    expect(main.tagName).toBe("MAIN");
    expect(main.classList.contains(WORKSPACE_CLASS)).toBe(true);
    for (const cls of ["flex", "h-dvh", "flex-col", "overflow-hidden", "bg-paper"]) expect(main.classList.contains(cls)).toBe(true);
    expect(main.getAttribute("data-kind")).toBe("fill");
    expect(main.getAttribute("data-part")).toBe("workspace-frame");
  });

  it("print:按内容增高、打印去底色,不裁切", async () => {
    view = await mount(<WorkspaceFrame kind="print" testId="frame" className="extra">内容</WorkspaceFrame>);
    const main = frame();
    for (const cls of [WORKSPACE_CLASS, "min-h-dvh", "bg-paper-deep", "print:min-h-0", "print:bg-transparent", "extra"]) {
      expect(main.classList.contains(cls)).toBe(true);
    }
    expect(main.classList.contains("overflow-hidden")).toBe(false);
    expect(main.classList.contains("h-dvh")).toBe(false);
    expect(main.getAttribute("data-kind")).toBe("print");
  });

  it("ref 指向根 main", async () => {
    const ref = createRef<HTMLElement>();
    view = await mount(<WorkspaceFrame kind="fill" testId="frame" ref={ref}>内容</WorkspaceFrame>);
    expect(ref.current).toBe(frame());
  });
});

describe("WorkspaceFrame 动效档位", () => {
  it("print 缺省 none,fill 缺省沿用外层", async () => {
    view = await mount(
      <MotionPolicy level="subtle">
        <WorkspaceFrame kind="print" testId="print">a</WorkspaceFrame>
        <WorkspaceFrame kind="fill" testId="fill">b</WorkspaceFrame>
      </MotionPolicy>,
    );
    expect(frame("print").getAttribute("data-easy-motion")).toBe("none");
    expect(frame("fill").getAttribute("data-easy-motion")).toBe("subtle");
  });

  it("显式 motionLevel 优先,且不加包裹节点", async () => {
    view = await mount(<WorkspaceFrame kind="print" motionLevel="default" testId="frame">a</WorkspaceFrame>);
    expect(frame().getAttribute("data-easy-motion")).toBe("default");
    expect(view.host.firstElementChild).toBe(frame());
  });
});

describe("WorkspaceFrame 工作区所有者", () => {
  it("main 的内容宽度发布给 useWorkspaceWidth(测量前为 null)", async () => {
    view = await mount(
      <WorkspaceFrame kind="fill" testId="frame">
        <WidthProbe />
      </WorkspaceFrame>,
    );
    expect(byTestId(view.host, "width").textContent).toBe("null");
    const observer = FakeResizeObserver.instances[0];
    expect(observer.targets[0]).toBe(frame());
    const entry = { target: frame(), contentBoxSize: [{ inlineSize: 720, blockSize: 600 }], contentRect: { width: 720, height: 600 } };
    await act(async () => observer.callback([entry as unknown as ResizeObserverEntry]));
    expect(byTestId(view.host, "width").textContent).toBe("720");
  });
});

describe("WorkspaceFrame 嵌套在其它外壳 / 外框里", () => {
  it("根节点降级为 div、不登记工作区,外层所有者不被抢走", async () => {
    view = await mount(
      <WorkspaceFrame kind="fill" testId="outer">
        <WorkspaceFrame kind="print" testId="inner">
          <WidthProbe />
        </WorkspaceFrame>
      </WorkspaceFrame>,
    );
    expect(frame("outer").tagName).toBe("MAIN");
    expect(frame("inner").tagName).toBe("DIV");
    expect(view.host.querySelectorAll("main")).toHaveLength(1);
    expect(FakeResizeObserver.instances).toHaveLength(1);
    expect(FakeResizeObserver.instances[0].targets[0]).toBe(frame("outer"));
  });

  it("在 WorkspaceOwnerScope(AppShell 的 main 内)之下同样降级", async () => {
    view = await mount(
      <WorkspaceOwnerScope>
        <WorkspaceFrame kind="fill" testId="frame">内容</WorkspaceFrame>
      </WorkspaceOwnerScope>,
    );
    expect(frame().tagName).toBe("DIV");
    expect(FakeResizeObserver.instances).toHaveLength(0);
  });
});
