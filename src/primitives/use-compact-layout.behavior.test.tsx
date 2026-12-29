// @vitest-environment happy-dom
/**
 * User risk: 表格换卡片与 Card 去外观各判各的(视口 48rem vs 工作区 ws-md),侧栏展开时出现
 * 「卡片列表套在带框卡片里」或「桌面表格没有外框」。这里钉住:两者读同一个 `useCompactLayout()`,
 * Provider 能强制 / 按容器给值,`mobile` 的三个取值语义。
 */
import type { ColumnsType } from "antd/es/table";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "../table/client-table";
import type { DataTableLabels } from "../table/data-table";
import { Card } from "./card";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";
import { CompactLayoutProvider, isCompactWidth, useCompactContainer, useCompactLayout, useOverlayCompact } from "./use-compact-layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const REAL_RESIZE_OBSERVER = (globalThis as { ResizeObserver?: unknown }).ResizeObserver;

afterEach(async () => {
  await view?.unmount();
  view = null;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = REAL_RESIZE_OBSERVER;
  vi.restoreAllMocks();
});

async function render(node: ReactNode): Promise<HTMLElement> {
  view = await mount(node);
  return view.host;
}

function Probe({ id }: { id: string }) {
  return <span data-test-id={id}>{String(useCompactLayout())}</span>;
}

function textOf(host: HTMLElement, id: string): string | null {
  return host.querySelector(`[data-test-id='${id}']`)?.textContent ?? null;
}

describe("useCompactLayout", () => {
  it("AppShell 之外按视口判定(happy-dom 默认桌面宽 → 不紧凑)", async () => {
    const host = await render(<Probe id="p" />);
    expect(textOf(host, "p")).toBe("false");
  });

  it("Provider 强制;compact={null} 交给外层", async () => {
    const host = await render(
      <CompactLayoutProvider compact>
        <Probe id="outer" />
        <CompactLayoutProvider compact={null}>
          <Probe id="unknown" />
        </CompactLayoutProvider>
        <CompactLayoutProvider compact={false}>
          <Probe id="inner" />
        </CompactLayoutProvider>
      </CompactLayoutProvider>,
    );
    expect(textOf(host, "outer")).toBe("true");
    expect(textOf(host, "unknown")).toBe("true");
    expect(textOf(host, "inner")).toBe("false");
  });

  it("isCompactWidth 与 ws-md(40rem)同口径", () => {
    expect(isCompactWidth(639, 16)).toBe(true);
    expect(isCompactWidth(640, 16)).toBe(false);
    expect(isCompactWidth(700, 20)).toBe(true);
  });
});

describe("useCompactContainer", () => {
  it("按容器宽度给值,跨越断点时更新", async () => {
    const callbacks: Array<(entries: Array<{ contentRect: { width: number } }>) => void> = [];
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      constructor(callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
        callbacks.push(callback);
      }
      observe() {}
      disconnect() {}
    };
    function Region() {
      const body = useCompactContainer();
      return (
        <div ref={body.ref}>
          <CompactLayoutProvider compact={body.compact}>
            <Probe id="in-dialog" />
          </CompactLayoutProvider>
        </div>
      );
    }
    const host = await render(
      <CompactLayoutProvider compact={false}>
        <Region />
      </CompactLayoutProvider>,
    );
    // 测到之前交给外层。
    expect(textOf(host, "in-dialog")).toBe("false");
    await act(async () => callbacks.at(-1)?.([{ contentRect: { width: 420 } }]));
    expect(textOf(host, "in-dialog")).toBe("true");
    await act(async () => callbacks.at(-1)?.([{ contentRect: { width: 900 } }]));
    expect(textOf(host, "in-dialog")).toBe("false");
  });
});

describe("useCompactContainer 稳定性", () => {
  it("只变高度时子树不重渲染、不读根字号;宽度归 0(隐藏)沿用上一次判定", async () => {
    const callbacks: Array<(entries: Array<{ contentRect: { width: number; height: number } }>) => void> = [];
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      constructor(callback: (entries: Array<{ contentRect: { width: number; height: number } }>) => void) {
        callbacks.push(callback);
      }
      observe() {}
      disconnect() {}
    };
    let childRenders = 0;
    function Child() {
      childRenders += 1;
      return <Probe id="in-tab" />;
    }
    function Region() {
      const body = useCompactContainer();
      return (
        <div ref={body.ref}>
          <CompactLayoutProvider compact={body.compact}>
            <Child />
          </CompactLayoutProvider>
        </div>
      );
    }
    const host = await render(
      <CompactLayoutProvider compact={false}>
        <Region />
      </CompactLayoutProvider>,
    );
    const resize = (width: number, height = 100) => act(async () => callbacks.at(-1)?.([{ contentRect: { width, height } }]));
    await resize(420);
    expect(textOf(host, "in-tab")).toBe("true");
    const computed = vi.spyOn(window, "getComputedStyle");
    const before = childRenders;
    await resize(420, 900);
    expect(childRenders).toBe(before);
    expect(computed).not.toHaveBeenCalled();
    await resize(0, 0);
    expect(textOf(host, "in-tab")).toBe("true");
    await resize(900);
    expect(textOf(host, "in-tab")).toBe("false");
  });

  it("同侧的宽度变化不重渲染测量组件;跨过阈值才重渲染", async () => {
    const callbacks: Array<(entries: Array<{ contentRect: { width: number; height: number } }>) => void> = [];
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      constructor(callback: (entries: Array<{ contentRect: { width: number; height: number } }>) => void) {
        callbacks.push(callback);
      }
      observe() {}
      disconnect() {}
    };
    let regionRenders = 0;
    let childRenders = 0;
    function Child() {
      childRenders += 1;
      return <Probe id="in-region" />;
    }
    function Region() {
      regionRenders += 1;
      const body = useCompactContainer();
      return (
        <div ref={body.ref}>
          <CompactLayoutProvider compact={body.compact}>
            <Child />
          </CompactLayoutProvider>
        </div>
      );
    }
    const host = await render(
      <CompactLayoutProvider compact={false}>
        <Region />
      </CompactLayoutProvider>,
    );
    const resize = (width: number) => act(async () => callbacks.at(-1)?.([{ contentRect: { width, height: 100 } }]));
    await resize(420);
    expect(textOf(host, "in-region")).toBe("true");
    const region = regionRenders;
    const child = childRenders;
    await resize(500);
    await resize(560);
    expect(regionRenders).toBe(region);
    expect(childRenders).toBe(child);
    await resize(900);
    expect(textOf(host, "in-region")).toBe("false");
    expect(regionRenders).toBe(region + 1);
  });
});

const LABELS: DataTableLabels = { search: "检索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" };
const COLUMNS: ColumnsType<{ id: string; name: string }> = [{ title: "名称", dataIndex: "name", key: "name" }];
const ROWS = [{ id: "a", name: "甲" }];

function table(mobile?: "cards" | "table" | "auto") {
  return <ClientTable testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} mobile={mobile} />;
}

function isCards(host: HTMLElement): boolean {
  return host.querySelector("[data-test-id='list-cards']") !== null;
}

describe("表格形态与 Card 表面同一判定", () => {
  it("紧凑:auto / cards 换卡片,table 保留表格;plain Card 去外观", async () => {
    const host = await render(
      <CompactLayoutProvider compact>
        <Card phoneSurface="plain" testId="surface">
          {table()}
        </Card>
      </CompactLayoutProvider>,
    );
    expect(isCards(host)).toBe(true);
    expect(host.querySelector("[data-test-id='surface']")?.getAttribute("data-surface")).toBe("plain");
    await view!.rerender(<CompactLayoutProvider compact>{table("cards")}</CompactLayoutProvider>);
    expect(isCards(host)).toBe(true);
    await view!.rerender(<CompactLayoutProvider compact>{table("table")}</CompactLayoutProvider>);
    expect(isCards(host)).toBe(false);
  });

  it("不紧凑:任何取值都是表格;plain Card 有外框", async () => {
    const host = await render(
      <CompactLayoutProvider compact={false}>
        <Card phoneSurface="plain" testId="surface">
          {table("cards")}
        </Card>
      </CompactLayoutProvider>,
    );
    expect(isCards(host)).toBe(false);
    expect(host.querySelector(".ant-table")).not.toBeNull();
    expect(host.querySelector("[data-test-id='surface']")?.getAttribute("data-surface")).toBe("card");
  });
});

/** happy-dom 不布局:把所有元素的 border-box 宽度桩成 `width`。 */
function stubPanelWidth(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    width,
    height: 400,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: 400,
    toJSON: () => ({}),
  } as DOMRect);
}

describe("浮层里的紧凑判定(面板 border-box < 30rem 或手机视口)", () => {
  it("默认 Dialog(36rem)在桌面上保留表格;挂上即同步量,首个提交就是最终形态", async () => {
    stubPanelWidth(576);
    await render(
      <Dialog open onClose={() => undefined} title="成员" labels={{ close: "关闭" }}>
        {table()}
      </Dialog>,
    );
    expect(document.querySelector("[data-test-id='list-cards']")).toBeNull();
    expect(document.querySelector("[data-test-id='list'] .ant-table")).not.toBeNull();
  });

  it("窄面板(24rem)换卡片,不等 ResizeObserver", async () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = undefined;
    stubPanelWidth(384);
    await render(
      <Dialog open onClose={() => undefined} title="成员" labels={{ close: "关闭" }}>
        {table()}
      </Dialog>,
    );
    expect(document.querySelector("[data-test-id='list-cards']")).not.toBeNull();
  });

  it("SlideOver 默认宽(24rem)换卡片", async () => {
    stubPanelWidth(384);
    await render(
      <SlideOver open onClose={() => undefined} title="成员" labels={{ close: "关闭" }}>
        {table()}
      </SlideOver>,
    );
    expect(document.querySelector("[data-test-id='list-cards']")).not.toBeNull();
  });

  it("useOverlayCompact:测不到宽度(0)时交给外层;30rem 是分界", async () => {
    function Region() {
      const body = useOverlayCompact();
      return (
        <div ref={body.ref}>
          <CompactLayoutProvider compact={body.compact}>
            <Probe id="overlay" />
          </CompactLayoutProvider>
        </div>
      );
    }
    stubPanelWidth(0);
    const host = await render(
      <CompactLayoutProvider compact={false}>
        <Region />
      </CompactLayoutProvider>,
    );
    expect(textOf(host, "overlay")).toBe("false");
    await view!.unmount();
    view = null;
    vi.restoreAllMocks();
    stubPanelWidth(479);
    const narrow = await render(<Region />);
    expect(textOf(narrow, "overlay")).toBe("true");
    await view!.unmount();
    view = null;
    vi.restoreAllMocks();
    stubPanelWidth(480);
    const wide = await render(<Region />);
    expect(textOf(wide, "overlay")).toBe("false");
  });
});

describe("Card plain 在紧凑与否未知时(服务端渲染)沿用 ws-md 容器查询", () => {
  it("服务端输出带 ws-md: 外观类、不带 data-surface", () => {
    const markup = renderToStaticMarkup(
      <Card phoneSurface="plain" size="lg" testId="ssr">
        x
      </Card>,
    );
    for (const cls of ["ws-md:border", "ws-md:shadow-card", "ws-md:bg-paper", "ws-md:px-5", "py-5"]) {
      expect(markup).toContain(cls);
    }
    expect(markup).not.toContain("data-surface");
    expect(markup).toContain('data-phone-surface="plain"');
  });

  it("Provider 已给值时服务端也直接按它渲染", () => {
    const markup = renderToStaticMarkup(
      <CompactLayoutProvider compact={false}>
        <Card phoneSurface="plain">x</Card>
      </CompactLayoutProvider>,
    );
    expect(markup).toContain('data-surface="card"');
    expect(markup).not.toContain("ws-md:");
  });
});
