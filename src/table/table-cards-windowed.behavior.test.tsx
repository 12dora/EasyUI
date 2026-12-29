// @vitest-environment happy-dom
/**
 * 用户风险:手机上 `pagination={false}` 的长列表(上千行)一次挂出全部卡片,首屏与每次重渲染都卡。
 * 这里钉住:超过 `AUTO_VIRTUAL_ROWS` 只挂滚动口附近的卡片(占位块撑住总高),滚动后挂上后面的卡片;
 * 全选照样选中没挂载的行;焦点所在的卡片不卸载;打印时整表挂出;不超过阈值时 DOM 不变。
 */
import { act, useState, type Key } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TableCards } from "./table-cards";
import type { MobileColumn } from "./table-columns";
import { SORT_COLUMN_KEY } from "./table-sortable";
import { AUTO_VIRTUAL_ROWS } from "./table-virtual";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

function rowsOf(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `名称 ${index}` }));
}

const COLUMNS: MobileColumn<Row>[] = [
  { title: "名称", dataIndex: "name", key: "name" },
  { title: "编号", dataIndex: "id", key: "id" },
];

let view: MountedView | null = null;
/** 模拟滚动口已经滚过的距离:列表上沿随之上移(happy-dom 不排版)。 */
let scrolled = 0;
const originalRect = Element.prototype.getBoundingClientRect;

function listRect(): DOMRect {
  const top = -scrolled;
  return { top, bottom: top, left: 0, right: 320, width: 320, height: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

beforeEach(() => {
  scrolled = 0;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this instanceof HTMLElement && this.dataset.windowed === "true") return listRect();
    return originalRect.call(this);
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const SORTABLE_COLUMNS: MobileColumn<Row>[] = [{ title: "", key: SORT_COLUMN_KEY, render: () => null }, ...COLUMNS];

interface HostProps {
  rows: readonly Row[];
  columns?: MobileColumn<Row>[];
  /** `false` = 滚动口不带 `data-scroll-root`(挂载时内容未溢出,判定不出它是滚动口)。 */
  declared?: boolean;
}

function Host({ rows, columns = COLUMNS, declared = true }: HostProps) {
  const [selected, setSelected] = useState<Key[]>([]);
  return (
    <div data-scroll-root={declared ? "" : undefined} style={{ overflowY: "auto" }} data-test-id="scroller">
      <TableCards<Row>
        testId="list"
        columns={columns}
        rows={rows}
        rowKey="id"
        rowSelection={{ selectedRowKeys: selected, onChange: (keys) => setSelected(keys) }}
      />
    </div>
  );
}

function cards(): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>("[data-test-id='list-cards-card']"));
}

function card(id: string): HTMLElement | undefined {
  return cards().find((node) => node.dataset.rowKey === id);
}

async function scrollTo(offset: number): Promise<void> {
  scrolled = offset;
  await act(async () => {
    byTestId(view!.host, "scroller").dispatchEvent(new Event("scroll"));
  });
}

/** 每 50 行才有一个动作按钮,其余卡片没有可聚焦控件。 */
const SPARSE_COLUMNS: MobileColumn<Row>[] = [
  ...COLUMNS,
  {
    title: "操作",
    key: "actions",
    render: (_value: unknown, row: Row) =>
      Number(row.id.slice(1)) % 50 === 0 ? (
        <button type="button" data-test-id={`act-${row.id}`}>
          处理
        </button>
      ) : null,
  },
];

function TabHost() {
  return (
    <div data-scroll-root="" style={{ overflowY: "auto" }} data-test-id="scroller">
      <TableCards<Row> testId="list" columns={SPARSE_COLUMNS} rows={ROWS_1000} rowKey="id" />
    </div>
  );
}

const ROWS_1000 = rowsOf(1000);

function button(id: string): HTMLElement | undefined {
  return view!.host.querySelector<HTMLElement>(`[data-test-id='act-${id}']`) ?? undefined;
}

async function focusButton(id: string): Promise<void> {
  await act(async () => button(id)!.focus());
}

async function pressTab(shift: boolean): Promise<void> {
  const target = document.activeElement as HTMLElement;
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: shift, bubbles: true, cancelable: true }));
  });
}

async function focusCard(id: string): Promise<void> {
  const box = inputUnder(byTestId(view!.host, `list-cards-select-${id}`));
  await act(async () => {
    box.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  });
}

function inputUnder(node: HTMLElement): HTMLInputElement {
  const input = node instanceof HTMLInputElement ? node : node.querySelector("input");
  if (!input) throw new Error("no input");
  return input;
}

describe("TableCards 长列表窗口渲染", () => {
  it("1000 行只挂滚动口附近的卡片,其余收成占位块", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    const mounted = cards();
    expect(mounted.length).toBeGreaterThan(0);
    expect(mounted.length).toBeLessThan(80);
    expect(mounted[0].dataset.rowKey).toBe("r0");
    expect(view.host.querySelectorAll("[data-part='cards-spacer']").length).toBe(1);
  });

  it("滚动口滚下去后挂上后面的卡片,前面的换成占位块", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    await scrollTo(60000);
    expect(card("r500")).toBeDefined();
    expect(card("r0")).toBeUndefined();
    expect(cards().length).toBeLessThan(80);
    expect(view.host.querySelectorAll("[data-part='cards-spacer']").length).toBe(2);
  });

  it("全选选中没挂载的行;滚到后面时那些卡片已是选中态", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    const all = inputUnder(byTestId(view.host, "list-cards-select-all"));
    await act(async () => {
      all.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await scrollTo(90000);
    const far = card("r750");
    expect(far?.dataset.selected).toBe("true");
    expect(inputUnder(byTestId(view.host, "list-cards-select-all")).checked).toBe(true);
  });

  it("焦点所在的卡片及其前后各一张滚出窗口也不卸载", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    await focusCard("r1");
    await scrollTo(60000);
    expect(card("r0")).toBeDefined();
    expect(card("r1")).toBeDefined();
    expect(card("r2")).toBeDefined();
    expect(card("r3")).toBeUndefined();
    expect(card("r500")).toBeDefined();
  });

  it("焦点向后 / 向前移到相邻卡片时,再下一张 / 上一张随之挂上(Tab / Shift+Tab 不跨过占位块)", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    await focusCard("r5");
    await scrollTo(60000);
    expect(card("r7")).toBeUndefined();
    await focusCard("r6");
    expect(card("r7")).toBeDefined();
    expect(card("r4")).toBeUndefined();
    await focusCard("r5");
    await focusCard("r4");
    expect(card("r3")).toBeDefined();
    expect(card("r7")).toBeUndefined();
  });

  it("行拖拽排序时不窗口渲染:落点按全部同级卡片算", async () => {
    view = await mount(<Host rows={rowsOf(1000)} columns={SORTABLE_COLUMNS} />);
    expect(cards().length).toBe(1000);
    expect(view.host.querySelector("[data-part='cards-spacer']")).toBeNull();
  });

  it("行数跨过阈值时列表与卡片不重挂", async () => {
    view = await mount(<Host rows={rowsOf(AUTO_VIRTUAL_ROWS + 1)} />);
    const before = card("r5")!;
    const list = before.parentElement;
    expect(list?.dataset.windowed).toBe("true");
    await view.rerender(<Host rows={rowsOf(AUTO_VIRTUAL_ROWS)} />);
    expect(card("r5")).toBe(before);
    expect(card("r5")?.parentElement).toBe(list);
    expect(list?.dataset.windowed).toBeUndefined();
    expect(cards().length).toBe(AUTO_VIRTUAL_ROWS);
  });

  it("后来才可滚动的祖先一滚动(捕获阶段)就重找滚动口,按它的高度重算窗口", async () => {
    view = await mount(<Host rows={rowsOf(1000)} declared={false} />);
    const scroller = byTestId(view.host, "scroller");
    Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 6000 });
    await scrollTo(60000);
    expect(cards().length).toBeLessThan(80);
    scroller.setAttribute("data-scroll-root", "");
    await scrollTo(60000);
    expect(cards().length).toBeGreaterThan(100);
    expect(card("r500")).toBeDefined();
  });

  it("Tab 跨过未挂载的行落到下一个可聚焦控件,Shift+Tab 反向同样", async () => {
    view = await mount(<TabHost />);
    await focusButton("r0");
    await scrollTo(60000);
    expect(button("r50")).toBeUndefined();
    await pressTab(false);
    expect(document.activeElement).toBe(button("r50"));
    await pressTab(true);
    expect(document.activeElement).toBe(button("r0"));
  });

  it("Tab 时相邻卡片里有可聚焦控件就交给浏览器", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    const box = inputUnder(byTestId(view.host, "list-cards-select-r3"));
    await act(async () => box.focus());
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => void box.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
  });

  it("打印时整表挂出,打印结束恢复窗口", async () => {
    view = await mount(<Host rows={rowsOf(1000)} />);
    await act(async () => void window.dispatchEvent(new Event("beforeprint")));
    expect(cards().length).toBe(1000);
    expect(view.host.querySelector("[data-part='cards-spacer']")).toBeNull();
    await act(async () => void window.dispatchEvent(new Event("afterprint")));
    expect(cards().length).toBeLessThan(80);
  });

  it("不超过阈值时逐行全挂,没有占位块", async () => {
    view = await mount(<Host rows={rowsOf(AUTO_VIRTUAL_ROWS)} />);
    expect(cards().length).toBe(AUTO_VIRTUAL_ROWS);
    expect(view.host.querySelector("[data-part='cards-spacer']")).toBeNull();
    expect(view.host.querySelector("[data-windowed]")).toBeNull();
  });
});
