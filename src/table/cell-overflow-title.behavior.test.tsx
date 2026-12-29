// @vitest-environment happy-dom
/**
 * 用户风险:悬停被截断的单元格(长原因、编码 + 名称)看不到全文 —— 尤其单元格内容是函数组件渲染的文字时;
 * 或者没截断的单元格也弹原生提示、悬停行内按钮时冒出整格文字。
 * 验证:`<td title>` 只在指针移入且 DOM 实测截断时出现,文字取被截断元素渲染出来的文字;树形首列包装(生产包函数名被压缩)同样有。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { overflowTitleOf, refreshOverflowTitle } from "./cell-overflow-title";
import { hoverCell as hover, nextFrame } from "./cell-overflow-test-support";
import { ClientTable } from "./client-table";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  reason: string;
  children?: Row[];
}

const LONG = "客户要求改为分批发货,首批 20 吨月底前到港";

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function overflow(el: Element, clientWidth: number, scrollWidth: number): void {
  (el as HTMLElement).style.overflowX = "hidden";
  Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
}

/** 宿主的函数组件:渲染一段会被截断的文字。 */
function Reason({ text }: { text: string }) {
  return (
    <span className="block" data-part="reason">
      {text}
    </span>
  );
}

const COLUMNS: MobileColumn<Row>[] = [
  { title: "原因", key: "reason", width: 120, render: (_v: unknown, row: Row) => <Reason text={row.reason} /> },
  { title: "编号", key: "id", dataIndex: "id", width: 80 },
];

async function renderTable(rows: Row[] = [{ id: "R-1", reason: LONG }], tree = false): Promise<HTMLElement[]> {
  view = await mount(<ClientTable<Row> testId="ct" rowKey="id" mobile="table" columns={COLUMNS} rows={rows} expandable={tree ? {} : undefined} />);
  return Array.from(view.host.querySelectorAll<HTMLElement>("tbody tr.ant-table-row td"));
}

describe("overflowTitleOf", () => {
  it("returns the rendered text of the first clipped, overflowing element and joins block children with a space", () => {
    document.body.innerHTML = `<table><tbody><tr><td id="c"><div id="w"><div>CUST-001</div><div>上海示例</div><button>登记</button><span aria-hidden="true">›</span></div></td></tr></tbody></table>`;
    const cell = document.getElementById("c")!;
    expect(overflowTitleOf(cell)).toBe("");
    overflow(document.getElementById("w")!, 60, 140);
    expect(overflowTitleOf(cell)).toBe("CUST-001 上海示例");
  });

  it("leaves the tooltip to an element that carries its own title or sits in an editor, and ignores the placeholder", () => {
    document.body.innerHTML = `<table><tbody><tr><td id="a"><span id="own" title="王小明(华东区)">王小明</span></td><td id="b"><span id="dash">—</span></td></tr></tbody></table>`;
    overflow(document.getElementById("own")!, 40, 90);
    overflow(document.getElementById("dash")!, 4, 12);
    expect(overflowTitleOf(document.getElementById("a")!)).toBe("");
    expect(overflowTitleOf(document.getElementById("b")!)).toBe("");
  });
});

describe("sub-pixel truncation and staleness", () => {
  it("detects text that overflows by under 1px (scrollWidth == clientWidth) by its Range width", () => {
    document.body.innerHTML = `<table><tbody><tr><td id="c"><span id="s" style="padding-left: 2px; padding-right: 2px">${LONG}</span></td></tr></tbody></table>`;
    const span = document.getElementById("s")!;
    overflow(span, 100, 100);
    span.getBoundingClientRect = () => ({ left: 0, top: 0, right: 104, bottom: 20, width: 104, height: 20, x: 0, y: 0, toJSON: () => ({}) });
    const original = document.createRange.bind(document);
    const rangeWidth = { value: 100.4 };
    document.createRange = () => {
      const range = original();
      range.getBoundingClientRect = () => ({ left: 0, top: 0, right: rangeWidth.value, bottom: 20, width: rangeWidth.value, height: 20, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
      return range;
    };
    try {
      expect(overflowTitleOf(document.getElementById("c")!)).toBe(LONG);
      rangeWidth.value = 100;
      expect(overflowTitleOf(document.getElementById("c")!)).toBe("");
    } finally {
      document.createRange = original;
    }
  });

  it("pointerover re-measures only when the cell width or text changed", () => {
    document.body.innerHTML = `<table><tbody><tr><td id="c"><span id="s">${LONG}</span></td></tr></tbody></table>`;
    const cell = document.getElementById("c")!;
    const span = document.getElementById("s")!;
    overflow(span, 60, 200);
    refreshOverflowTitle(cell);
    expect(cell.getAttribute("title")).toBe(LONG);
    // 宽度、文字都没变:格内移动不重量(哪怕量法上已不截断,也不白算)。
    overflow(span, 300, 200);
    refreshOverflowTitle(cell, false);
    expect(cell.getAttribute("title")).toBe(LONG);
    // 行数据刷新(文字变了):格内移动就重量。
    span.textContent = "短";
    overflow(span, 300, 20);
    refreshOverflowTitle(cell, false);
    expect(cell.hasAttribute("title")).toBe(false);
  });
});

describe("table body cell title on hover", () => {
  it("sets the full text only when the cell content is truncated, also for function-component content", async () => {
    const [reasonCell, idCell] = await renderTable();
    expect(reasonCell!.hasAttribute("title")).toBe(false);

    await hover(idCell!);
    expect(idCell!.hasAttribute("title")).toBe(false);

    overflow(reasonCell!.querySelector("[data-part='reason']")!, 100, 260);
    await hover(reasonCell!);
    expect(reasonCell!.getAttribute("title")).toBe(LONG);

    // 列变宽、不再截断:下次移入去掉提示。
    overflow(reasonCell!.querySelector("[data-part='reason']")!, 300, 260);
    await hover(reasonCell!);
    expect(reasonCell!.hasAttribute("title")).toBe(false);
  });

  it("covers the tree first-column wrapper without relying on component names", async () => {
    const [first] = await renderTable([{ id: "P-1", reason: LONG, children: [{ id: "C-1", reason: "子行" }] }], true);
    const wrapper = first!.querySelector("[data-part='expand-cell-content']");
    expect(wrapper).not.toBeNull();
    overflow(wrapper!, 80, 240);
    await hover(first!);
    expect(first!.getAttribute("title")).toBe(LONG);
  });

  it("measures through one passive delegated listener for the whole page", async () => {
    const add = vi.spyOn(document, "addEventListener");
    try {
      const rows = Array.from({ length: 20 }, (_, index) => ({ id: `R-${index}`, reason: LONG }));
      const cells = await renderTable(rows);
      const listeners = add.mock.calls.filter(([type]) => type === "pointerover");
      expect(listeners).toHaveLength(1);
      expect(listeners[0]![2]).toMatchObject({ passive: true, capture: true });
      // 宿主给的处理器之外,单元格自己不再挂指针处理器:只打标记。
      expect(cells.every((cell) => cell.hasAttribute("data-overflow-title"))).toBe(true);
    } finally {
      add.mockRestore();
    }
  });

  it("still measures when a handler inside the cell stops pointerover propagation", async () => {
    const [cell] = await renderTable();
    const reason = cell!.querySelector<HTMLElement>("[data-part='reason']")!;
    overflow(reason, 100, 260);
    reason.addEventListener("pointerover", (event) => event.stopPropagation());
    await hover(reason);
    expect(cell!.getAttribute("title")).toBe(LONG);
  });

  it("ignores a nested unmarked cell inside a marked one", async () => {
    const [cell] = await renderTable();
    const reason = cell!.querySelector<HTMLElement>("[data-part='reason']")!;
    overflow(reason, 100, 260);
    // 格内嵌了一张小表(工具格,不打标记):指针在它的格子上时不量外层格。
    const nested = document.createElement("table");
    nested.innerHTML = "<tbody><tr><td data-part='tool'>工具</td></tr></tbody>";
    cell!.appendChild(nested);
    await hover(nested.querySelector("td")!);
    expect(cell!.hasAttribute("title")).toBe(false);
  });

  it("measures only the last cell entered within one frame", async () => {
    const [first, , second] = await renderTable([
      { id: "R-1", reason: LONG },
      { id: "R-2", reason: LONG },
    ]);
    for (const cell of [first!, second!]) overflow(cell.querySelector("[data-part='reason']")!, 100, 260);
    // 同一帧内先后移入两格(同步派发,不让测量帧插在中间)。
    await act(async () => {
      first!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
      second!.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    });
    await nextFrame();
    expect(first!.hasAttribute("title")).toBe(false);
    expect(second!.getAttribute("title")).toBe(LONG);
  });
});
