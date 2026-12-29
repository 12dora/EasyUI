// @vitest-environment happy-dom
/**
 * 用户风险:SplitPane 在 ws-lg(44rem)以下已单列堆叠,SectionNav 却到 ws-md(40rem)以下才换胶囊条 ——
 * 工作区 640–703px 时正文上方压着一条约 200px 高、不吸顶的竖排目录;或者分栏放在 Dialog 正文(自己的 workspace
 * 容器)里时 JS 按外壳宽度判、CSS 按对话框宽度排,两边错配。这里钉住:侧栏里的目录跟**分栏实际响应的那个查询容器**
 * 走(任意 `stackBelow`、嵌套容器、Portal 出容器),单独放 / 放主栏里仍按 `useCompactLayout`,首帧形态稳定。
 */
import { act, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { WorkspaceFrame } from "../workspace/workspace-frame";
import { Dialog } from "./dialog";
import { SectionNav, type SectionNavItem } from "./section-nav";
import { SplitPane, type SplitPaneProps } from "./split-pane";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS: readonly SectionNavItem[] = [
  { id: "split-a", label: "基本" },
  { id: "split-b", label: "发布" },
];

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly targets: Element[] = [];
  constructor(readonly callback: (entries: ResizeObserverEntry[]) => void) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {}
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

function split(props: Partial<SplitPaneProps> = {}, mainNav = false): ReactNode {
  return (
    <SplitPane
      mode="document"
      side={<SectionNav items={ITEMS} testId="side-nav" />}
      main={mainNav ? <SectionNav items={ITEMS} testId="main-nav" /> : <p>正文</p>}
      {...props}
    />
  );
}

/** 按 16px 根字号给某个查询容器一个内容宽度(px):通知所有观察它的 ResizeObserver。 */
async function setWidth(target: Element, width: number): Promise<void> {
  const entry = { target, contentRect: { width, height: 800 } } as unknown as ResizeObserverEntry;
  await act(async () => {
    for (const observer of FakeResizeObserver.instances) if (observer.targets.includes(target)) observer.callback([entry]);
  });
}

async function setWorkspaceWidth(width: number): Promise<void> {
  await setWidth(byTestId(view!.host, "frame"), width);
}

/** 目录可能被 Portal 到 body:按整个文档找。 */
function layoutOf(testId: string): string | null {
  return byTestId(document.body, testId).getAttribute("data-layout");
}

function dialogBody(): Element {
  return byTestId(document.body, "dlg").querySelector(".easy-workspace")!;
}

async function mountInWorkspace(node: ReactNode): Promise<void> {
  view = await mount(
    <WorkspaceFrame kind="fill" testId="frame">
      {node}
    </WorkspaceFrame>,
  );
}

describe("SplitPane 侧栏里的 SectionNav 跟分栏走", () => {
  it("缺省 stackBelow=ws-lg:640–703px 侧栏已单列 → 胶囊条;704px 起并排 → 目录", async () => {
    await mountInWorkspace(split());
    for (const width of [640, 672, 703]) {
      await setWorkspaceWidth(width);
      expect(layoutOf("side-nav")).toBe("pills");
      expect(byTestId(view!.host, "side-nav").querySelector('[data-part="section-nav-title"]')).toBeNull();
    }
    await setWorkspaceWidth(704);
    expect(layoutOf("side-nav")).toBe("rail");
    await setWorkspaceWidth(639);
    expect(layoutOf("side-nav")).toBe("pills");
  });

  it("stackBelow=ws-md:640px 起并排 → 目录,639px 单列 → 胶囊条", async () => {
    await mountInWorkspace(split({ stackBelow: "ws-md" }));
    await setWorkspaceWidth(640);
    expect(layoutOf("side-nav")).toBe("rail");
    await setWorkspaceWidth(639);
    expect(layoutOf("side-nav")).toBe("pills");
  });

  it("panes 模式同样跟 stackBelow 走", async () => {
    await mountInWorkspace(split({ mode: "panes" }));
    await setWorkspaceWidth(680);
    expect(layoutOf("side-nav")).toBe("pills");
    await setWorkspaceWidth(720);
    expect(layoutOf("side-nav")).toBe("rail");
  });

  it("主栏里与单独放的目录仍按紧凑版式(ws-md):680px 是目录", async () => {
    await mountInWorkspace(
      <>
        {split({}, true)}
        <SectionNav items={ITEMS} testId="alone-nav" />
      </>,
    );
    await setWorkspaceWidth(680);
    expect(layoutOf("side-nav")).toBe("pills");
    expect(layoutOf("main-nav")).toBe("rail");
    expect(layoutOf("alone-nav")).toBe("rail");
    await setWorkspaceWidth(600);
    expect(layoutOf("main-nav")).toBe("pills");
    expect(layoutOf("alone-nav")).toBe("pills");
  });

  it("显式 layout 优先于分栏状态", async () => {
    await mountInWorkspace(<SplitPane mode="document" side={<SectionNav items={ITEMS} layout="rail" testId="side-nav" />} main={<p>正文</p>} />);
    await setWorkspaceWidth(660);
    expect(layoutOf("side-nav")).toBe("rail");
  });

  it("首帧(服务端 / 水合那一帧)一律按并排出目录;挂载后在绘制前改成真实形态", async () => {
    expect(renderToStaticMarkup(<WorkspaceFrame kind="fill">{split()}</WorkspaceFrame>)).toContain('data-layout="rail"');
    expect(renderToStaticMarkup(<>{split()}</>)).toContain('data-layout="rail"');
    await mountInWorkspace(split());
    expect(layoutOf("side-nav")).toBe("rail");
  });

  it("没有任何查询容器(无外壳)时 ws-* 永不命中、分栏恒为单列 → 胶囊条", async () => {
    view = await mount(split());
    expect(layoutOf("side-nav")).toBe("pills");
  });
});

describe("跟分栏实际响应的查询容器走,而不是外壳", () => {
  it("外壳很宽、窄 Dialog 正文里的分栏 → 胶囊条;对话框变宽 → 目录", async () => {
    await mountInWorkspace(
      <Dialog open onClose={() => undefined} title="设置" testId="dlg">
        {split()}
      </Dialog>,
    );
    await setWorkspaceWidth(1200);
    await setWidth(dialogBody(), 528);
    expect(layoutOf("side-nav")).toBe("pills");
    await setWidth(dialogBody(), 720);
    expect(layoutOf("side-nav")).toBe("rail");
  });

  it("不在任何外壳里的宽 Dialog:正文 ≥ 44rem 即并排 → 目录", async () => {
    view = await mount(
      <Dialog open onClose={() => undefined} title="设置" size="xl" testId="dlg">
        {split()}
      </Dialog>,
    );
    await setWidth(dialogBody(), 800);
    expect(layoutOf("side-nav")).toBe("rail");
  });

  it("外壳里经普通 Portal 搬到 body(脱离工作区容器)→ 胶囊条,外壳再宽也一样", async () => {
    await mountInWorkspace(createPortal(<div data-test-id="portal">{split()}</div>, document.body));
    await setWorkspaceWidth(1200);
    expect(layoutOf("side-nav")).toBe("pills");
  });

  it("嵌套容器:只看最近的那个(外层宽、内层窄 → 胶囊条)", async () => {
    await mountInWorkspace(
      <div className="easy-workspace" data-test-id="inner">
        {split()}
      </div>,
    );
    await setWorkspaceWidth(1200);
    await setWidth(byTestId(view!.host, "inner"), 600);
    expect(layoutOf("side-nav")).toBe("pills");
    await setWidth(byTestId(view!.host, "inner"), 900);
    expect(layoutOf("side-nav")).toBe("rail");
  });

  it("嵌套分栏:内层侧栏跟内层阈值走,内层主栏重置回紧凑版式", async () => {
    const inner = (
      <SplitPane
        stackBelow="ws-md"
        side={<SectionNav items={ITEMS} testId="inner-side-nav" />}
        main={<SectionNav items={ITEMS} testId="inner-main-nav" />}
      />
    );
    await mountInWorkspace(<SplitPane mode="document" side={inner} main={<p>正文</p>} />);
    await setWorkspaceWidth(672);
    // 外层(ws-lg)已堆叠;内层 ws-md 在同一容器 672px 下并排。
    expect(layoutOf("inner-side-nav")).toBe("rail");
    expect(layoutOf("inner-main-nav")).toBe("rail");
    await setWorkspaceWidth(600);
    expect(layoutOf("inner-side-nav")).toBe("pills");
    expect(layoutOf("inner-main-nav")).toBe("pills");
  });
});
