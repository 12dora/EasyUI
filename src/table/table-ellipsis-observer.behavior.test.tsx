// @vitest-environment happy-dom
/**
 * 用户风险:一页 50 行 × 3 列富节点省略单元格各挂一个 ResizeObserver(150 个),滚动 / 改列宽时整页卡顿;
 * 改成共用观察器后截断判断不能变 —— 真截断才有全文浮层与 Tab 停顿,不截断时什么都不加。
 * 验证:所有钳位单元格挂在同一个观察器上;尺寸变化经共用观察器分发到对应单元格;卸载后观察器断开。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { withEllipsis, type MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  a: string;
  b: string;
  c: string;
}

/** 记下每个观察器观察过的元素,测试里手动派发尺寸变化。 */
class CountingObserver {
  static instances: CountingObserver[] = [];
  readonly targets = new Set<Element>();
  disconnected = false;
  constructor(private readonly callback: ResizeObserverCallback) {
    CountingObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.add(target);
  }
  unobserve(target: Element): void {
    this.targets.delete(target);
  }
  disconnect(): void {
    this.disconnected = true;
    this.targets.clear();
  }
  fire(target: Element): void {
    const rect = { width: 120, height: 20, top: 0, left: 0, right: 120, bottom: 20, x: 0, y: 0, toJSON: () => ({}) };
    const entry = { target, contentRect: rect, borderBoxSize: [{ inlineSize: 121, blockSize: 20 }] } as unknown as ResizeObserverEntry;
    this.callback([entry], this as unknown as ResizeObserver);
  }
}

/** 函数组件渲染的文字:`nodeText` 读不到,走富节点那条路(HoverCard)。 */
function Rich({ text }: { text: string }) {
  return <span data-part="rich">{text}</span>;
}

const KEYS = ["a", "b", "c"] as const;
const COLUMNS: MobileColumn<Row>[] = KEYS.map((key) =>
  withEllipsis<Row>({ title: key, key, render: (_value: unknown, row: Row) => <Rich text={row[key]} /> }, 120),
);
const ROWS: Row[] = Array.from({ length: 50 }, (_, index) => ({ id: `r${index}`, a: `甲${index}`, b: `乙${index}`, c: `丙${index}` }));

let view: MountedView | null = null;
const original = globalThis.ResizeObserver;

beforeEach(() => {
  CountingObserver.instances = [];
  globalThis.ResizeObserver = CountingObserver as unknown as typeof ResizeObserver;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  globalThis.ResizeObserver = original;
  document.body.innerHTML = "";
});

function clampObservers(): CountingObserver[] {
  return CountingObserver.instances.filter((observer) => [...observer.targets].some((target) => target.matches("[data-part='clamp-cell']")));
}

describe("withEllipsis cells", () => {
  it("share one ResizeObserver across a 50-row × 3-column page", async () => {
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" mobile="table" pagination={false} columns={COLUMNS} rows={ROWS} />);
    const cells = view.host.querySelectorAll("tbody [data-part='clamp-cell']");
    expect(cells).toHaveLength(150);
    const observers = clampObservers();
    expect(observers).toHaveLength(1);
    expect([...observers[0]!.targets].filter((target) => target.matches("[data-part='clamp-cell']"))).toHaveLength(150);
  });

  it("plain-text cells share the observer too: no native title, no Tab stop, marked truncated only once truncated", async () => {
    const plain = KEYS.map((key) => withEllipsis<Row>({ title: key, key, dataIndex: key }, 120));
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" mobile="table" pagination={false} columns={plain} rows={ROWS.slice(0, 2)} />);
    const cells = Array.from(view.host.querySelectorAll<HTMLElement>("tbody [data-part='clamp-cell']"));
    expect(cells).toHaveLength(6);
    expect(cells.some((cell) => cell.hasAttribute("title"))).toBe(false);
    expect(clampObservers()).toHaveLength(1);
    const first = cells[0]!;
    expect(first.hasAttribute("data-truncated")).toBe(false);
    Object.defineProperty(first, "scrollWidth", { configurable: true, value: 300 });
    Object.defineProperty(first, "clientWidth", { configurable: true, value: 120 });
    await act(async () => clampObservers()[0]!.fire(first));
    expect(first.getAttribute("data-truncated")).toBe("true");
    expect(first.hasAttribute("tabindex")).toBe(false);
    expect(first.hasAttribute("title")).toBe(false);
    expect(cells[1]!.hasAttribute("data-truncated")).toBe(false);
  });

  it("a truncated plain-text cell in a clickable row: a mouse click on the text still activates the row", async () => {
    const onRowActivate = vi.fn();
    const plain = [withEllipsis<Row>({ title: "a", key: "a", dataIndex: "a" }, 120)];
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" mobile="table" pagination={false} columns={plain} rows={ROWS.slice(0, 1)} onRowActivate={onRowActivate} />);
    const cell = view.host.querySelector<HTMLElement>("tbody [data-part='clamp-cell']")!;
    Object.defineProperty(cell, "scrollWidth", { configurable: true, value: 300 });
    Object.defineProperty(cell, "clientWidth", { configurable: true, value: 120 });
    await act(async () => clampObservers()[0]!.fire(cell));
    expect(cell.getAttribute("data-truncated")).toBe("true");
    await act(async () => cell.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 })));
    expect(onRowActivate).toHaveBeenCalledTimes(1);
  });

  it("re-judges truncation for the resized cell only, and disconnects after unmount", async () => {
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" mobile="table" columns={COLUMNS} rows={ROWS.slice(0, 2)} />);
    const [first, second] = Array.from(view.host.querySelectorAll<HTMLElement>("tbody [data-part='clamp-cell']"));
    expect(first!.hasAttribute("tabindex")).toBe(false);
    Object.defineProperty(first!, "scrollHeight", { configurable: true, value: 60 });
    Object.defineProperty(first!, "clientHeight", { configurable: true, value: 20 });
    const [shared] = clampObservers();
    await act(async () => shared!.fire(first!));
    // 真截断:HoverCard 接管,触发点可聚焦;旁边没变的格子不受影响。
    expect(first!.getAttribute("tabindex")).toBe("0");
    expect(second!.hasAttribute("tabindex")).toBe(false);
    await view.unmount();
    view = null;
    expect(shared!.disconnected).toBe(true);
  });
});
