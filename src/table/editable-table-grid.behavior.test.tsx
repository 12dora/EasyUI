// @vitest-environment happy-dom
/**
 * 用户风险:Excel 换过来的计划表每格一个带框控件、方向键不能换行;从 Excel 贴一块数字进来要一格一格敲;
 * 选项列被贴进认不出的文字;合计行混进拖拽 / 方向键;同一产品的连续行重复显示;只能在末尾加行。
 * 钉住 `variant="sheet"`、方向键 / 回车换格、粘贴多格(拒收 / 加行 / 上限)、合计行、`repeat: false`、在下方插入。
 */
import { act, createRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { byTestId, click, fill } from "../enterprise/behavior-test-utils";
import { FieldInput } from "../antd/field-adapter-input";
import { FormField } from "../antd/form-field";
import { Button } from "../primitives/button";
import { useEditableTableActions, type EditableTableActions } from "./editable-table-cells";
import { PASTE_REJECT, pasteResult } from "./editable-table-paste";
import { inputOf, lines, render, setupEditableTableTests, type Line } from "./editable-table-test-support";
import type { EditableColumn, EditableSummary } from "./editable-table-types";

setupEditableTableTests();

function textEditor(key: "sku" | "qty") {
  return (field: { name: number }) => (
    <FormField name={[field.name, key]} label={key}>
      <FieldInput testId={`${key}-${field.name}`} />
    </FormField>
  );
}

const SHEET_COLUMNS: EditableColumn<Line>[] = [
  { key: "sku", title: "产品", kind: "text", editor: textEditor("sku") },
  { key: "qty", title: "数量", kind: "quantity", editor: textEditor("qty") },
];

const THREE: Line[] = [
  { sku: "A", qty: "1" },
  { sku: "A", qty: "2" },
  { sku: "B", qty: "3" },
];

async function key(target: HTMLElement, name: string, init: KeyboardEventInit = {}) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init }));
  });
}

async function paste(target: HTMLElement, text: string): Promise<Event> {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { getData: (type: string) => (type === "text/plain" ? text : "") } });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

const cellError = (host: HTMLElement, row: number, column: string) => byTestId(host, `lines-row-${row}-cell-${column}`).querySelector("[data-part='field-error']")?.textContent ?? null;

describe("EditableTable variant=\"sheet\" — 外观", () => {
  it("根节点标 sheet,控件无边框,紧凑行高,添加是表格末尾的安静行;缺省外观不变", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    expect(byTestId(host, "lines").getAttribute("data-editable-variant")).toBe("sheet");
    expect(inputOf("sku-0").className).toContain("ant-input-borderless");
    expect(host.querySelector("[data-test-id='lines-table'] .ant-table")?.className).toContain("ant-table-small");
    const add = byTestId(host, "lines-add");
    expect(add.getAttribute("data-part")).toBe("editable-add");
    expect(add.className).toContain("w-full");
  });

  it("编辑格标出对齐:列 align 优先,数字类缺省右对齐,其余不标", async () => {
    const columns: EditableColumn<Line>[] = [{ ...SHEET_COLUMNS[0], align: "center" } as EditableColumn<Line>, SHEET_COLUMNS[1] as EditableColumn<Line>];
    const host = await render(THREE, { columns, variant: "sheet" });
    expect(byTestId(host, "lines-row-0-cell-sku").getAttribute("data-align")).toBe("center");
    expect(byTestId(host, "lines-row-0-cell-qty").getAttribute("data-align")).toBe("right");
  });

  it("没写 align 的文字列不标对齐", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    expect(byTestId(host, "lines-row-0-cell-sku").getAttribute("data-align")).toBeNull();
  });

  it("缺省外观:控件有边框,添加按钮是虚线按钮", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS });
    expect(byTestId(host, "lines").getAttribute("data-editable-variant")).toBe("default");
    expect(inputOf("sku-0").className).not.toContain("ant-input-borderless");
    expect(byTestId(host, "lines-add").className).toContain("border-dashed");
  });
});

describe("EditableTable variant=\"sheet\" — 键盘", () => {
  it("↓ / ↑ 移到下一行 / 上一行的同一列;回车下移,Shift+回车上移;到边不动", async () => {
    await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    inputOf("qty-0").focus();
    await key(inputOf("qty-0"), "ArrowDown");
    expect(document.activeElement).toBe(inputOf("qty-1"));
    await key(inputOf("qty-1"), "Enter");
    expect(document.activeElement).toBe(inputOf("qty-2"));
    await key(inputOf("qty-2"), "ArrowDown");
    expect(document.activeElement).toBe(inputOf("qty-2"));
    await key(inputOf("qty-2"), "Enter", { shiftKey: true });
    expect(document.activeElement).toBe(inputOf("qty-1"));
    await key(inputOf("qty-1"), "ArrowUp");
    expect(document.activeElement).toBe(inputOf("qty-0"));
  });

  it("输入法组字中、带修饰键、缺省外观:不拦方向键", async () => {
    await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    inputOf("sku-0").focus();
    await key(inputOf("sku-0"), "ArrowDown", { isComposing: true });
    await key(inputOf("sku-0"), "ArrowDown", { altKey: true });
    expect(document.activeElement).toBe(inputOf("sku-0"));
  });

  it("Safari 结束组字的回车(keyCode 229)不换格;单选框的方向键归单选组", async () => {
    await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    inputOf("sku-0").focus();
    await key(inputOf("sku-0"), "Enter", { keyCode: 229 } as KeyboardEventInit);
    expect(document.activeElement).toBe(inputOf("sku-0"));
  });

  it("展开的下拉里 Esc 只收起下拉:不冒泡到外层(弹窗 / 抽屉);没展开时照常冒泡", async () => {
    await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    const outer: string[] = [];
    const listener = (event: KeyboardEvent) => outer.push(event.key);
    document.addEventListener("keydown", listener);
    try {
      const input = inputOf("sku-0");
      input.setAttribute("aria-expanded", "true");
      await key(input, "Escape");
      expect(outer).toEqual([]);
      input.setAttribute("aria-expanded", "false");
      await key(input, "Escape");
      expect(outer).toEqual(["Escape"]);
    } finally {
      document.removeEventListener("keydown", listener);
    }
  });

  it("表格式根节点带只读文字内边距变量(与 ControlText 同源)", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, variant: "sheet" });
    expect(byTestId(host, "lines").style.getPropertyValue("--eui-sheet-text-inset")).toBe("12px");
  });

  it("缺省外观的表格不换格", async () => {
    await render(THREE, { columns: SHEET_COLUMNS });
    inputOf("sku-0").focus();
    await key(inputOf("sku-0"), "ArrowDown");
    expect(document.activeElement).toBe(inputOf("sku-0"));
  });
});

describe("EditableTable variant=\"sheet\" — 粘贴", () => {
  it("多格从当前格向右、向下填;数字去千分位;非数字拒收并在格上标错;行不够时加到 max 为止", async () => {
    const host = await render(THREE.slice(0, 2), { columns: SHEET_COLUMNS, variant: "sheet", max: 3, newRow: () => ({ sku: "", qty: "" }) });
    const event = await paste(inputOf("sku-0"), "X\t1,200\nY\tabc\nZ\t3\nW\t4\n");
    expect(event.defaultPrevented).toBe(true);
    expect(lines()).toEqual([
      { sku: "X", qty: 1200 },
      { sku: "Y", qty: "2" },
      { sku: "Z", qty: 3 },
    ]);
    expect(cellError(host, 1, "qty")).toBe("不是有效数字");
    // 改了这一格,粘贴错误随即清掉。
    await fill(inputOf("qty-1"), "5");
    expect(cellError(host, 1, "qty")).toBeNull();
  });

  it("选项类列缺省拒收(「无匹配选项」);列给了 paste 就按它把名字换成值", async () => {
    const pick = (text: string) => (text === "甲" ? "a" : PASTE_REJECT);
    const columns: EditableColumn<Line>[] = [
      { key: "sku", title: "包装", kind: "select", editor: textEditor("sku") },
      { key: "qty", title: "型号", kind: "select", editor: textEditor("qty"), paste: pick },
    ];
    const host = await render(THREE.slice(0, 2), { columns, variant: "sheet" });
    await paste(inputOf("sku-0"), "箱装\t甲\n盒装\t乙");
    expect(lines()).toEqual([
      { sku: "A", qty: "a" },
      { sku: "A", qty: "2" },
    ]);
    expect(cellError(host, 0, "sku")).toBe("无匹配选项");
    expect(cellError(host, 1, "qty")).toBe("无匹配选项");
  });

  it("pasteResult:这一格的值与同一行的联动字段一起写(不经编辑器 onChange 也不会半新半旧)", async () => {
    const seen: unknown[] = [];
    const columns: EditableColumn<Line>[] = [
      { ...SHEET_COLUMNS[0], paste: (text, row, context) => (seen.push([row.sku, context.index]), pasteResult<Line>(text.toUpperCase(), { qty: "0" })) } as EditableColumn<Line>,
      SHEET_COLUMNS[1] as EditableColumn<Line>,
    ];
    await render(THREE.slice(0, 2), { columns, variant: "sheet" });
    await paste(inputOf("sku-0"), "x\ny");
    expect(seen).toEqual([
      ["A", 0],
      ["A", 1],
    ]);
    expect(lines()).toEqual([
      { sku: "X", qty: "0" },
      { sku: "Y", qty: "0" },
    ]);
  });

  it("单格文字交给输入框自己", async () => {
    await render(THREE.slice(0, 2), { columns: SHEET_COLUMNS, variant: "sheet" });
    expect((await paste(inputOf("sku-0"), "单格")).defaultPrevented).toBe(false);
    expect(lines()[0]).toEqual({ sku: "A", qty: "1" });
  });

  it("缺省外观不接管粘贴", async () => {
    await render(THREE.slice(0, 2), { columns: SHEET_COLUMNS });
    expect((await paste(inputOf("sku-0"), "a\tb")).defaultPrevented).toBe(false);
  });
});

const SUMMARY: EditableSummary<Line> = {
  groupBy: (row) => row.sku ?? "",
  label: (group) => `合计 ${group}`,
  total: "总计",
  cells: { qty: (rows) => rows.reduce((sum, row) => sum + Number(row.qty ?? 0), 0) },
};

function bodyRows(host: HTMLElement): HTMLTableRowElement[] {
  return Array.from(host.querySelectorAll<HTMLTableRowElement>("[data-test-id='lines-table'] tbody > tr.ant-table-row"));
}

describe("EditableTable — 分组合计行", () => {
  it("每段同组的行之后一条合计行,末尾总计行;合计行只读、没有编辑器与行动作;值变了合计跟着变", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, summary: SUMMARY, sortable: true });
    const kinds = bodyRows(host).map((row) => row.getAttribute("data-row-kind") ?? "line");
    expect(kinds).toEqual(["line", "line", "summary", "line", "summary", "summary"]);
    const summaries = bodyRows(host).filter((row) => row.getAttribute("data-row-kind") === "summary");
    // 有拖柄列(sortable):标题格是第一个数据格。
    const labelCell = (row: HTMLElement | undefined) => row?.querySelector("td[data-cell='editable']")?.getAttribute("role");
    expect(summaries.map(labelCell)).toEqual(["rowheader", "rowheader", "rowheader"]);
    expect(labelCell(bodyRows(host)[0])).toBeNull();
    expect(summaries.map((row) => row.textContent)).toEqual(["合计 A3", "合计 B3", "总计6"]);
    expect(summaries[0]?.querySelector("input, [data-part='row-actions']")).toBeNull();
    await fill(inputOf("qty-2"), "10");
    expect(bodyRows(host).filter((row) => row.getAttribute("data-row-kind") === "summary").map((row) => row.textContent)).toEqual(["合计 A3", "合计 B10", "总计13"]);
  });

  it("改了分组键:合计行重排;方向键跳过合计行", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, summary: SUMMARY, variant: "sheet" });
    inputOf("qty-1").focus();
    await key(inputOf("qty-1"), "ArrowDown");
    expect(document.activeElement).toBe(inputOf("qty-2"));
    await fill(inputOf("sku-2"), "A");
    const kinds = bodyRows(host).map((row) => row.getAttribute("data-row-kind") ?? "line");
    expect(kinds).toEqual(["line", "line", "line", "summary"]);
  });

  it("键盘拖动排序:合计行不是落点,↓ 从同组末行直接落到下一组的行", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, summary: SUMMARY, sortable: true });
    const handle = byTestId(host, "lines-table-sort-handle-1");
    await key(handle, " ");
    await key(handle, "ArrowDown");
    expect(host.querySelector("tr[data-row-kind='summary'][data-sort-state]")).toBeNull();
    expect(host.querySelector("tr[data-row-key='2']")?.getAttribute("data-sort-state")).toBe("after");
    await key(handle, "Enter");
    expect(lines().map((line) => line.qty)).toEqual(["1", "3", "2"]);
  });

  it("手机卡片里没有合计行", async () => {
    const host = await render(THREE, { columns: SHEET_COLUMNS, summary: SUMMARY }, true);
    expect(host.textContent).not.toContain("总计");
  });
});

describe("EditableTable — repeat: false", () => {
  it("与上一行(同组)值相同的格标 data-repeat=\"same\";改了值随即去掉;控件不重挂", async () => {
    const columns: EditableColumn<Line>[] = [{ ...SHEET_COLUMNS[0], repeat: false } as EditableColumn<Line>, SHEET_COLUMNS[1] as EditableColumn<Line>];
    const host = await render(THREE, { columns });
    const repeatOf = (row: number) => byTestId(host, `lines-row-${row}-cell-sku`).getAttribute("data-repeat");
    expect([repeatOf(0), repeatOf(1), repeatOf(2)]).toEqual([null, "same", null]);
    const input = inputOf("sku-1");
    await fill(input, "C");
    expect(repeatOf(1)).toBeNull();
    expect(inputOf("sku-1")).toBe(input);
  });
});

function InsertHere({ index }: { index: number }) {
  const { insertBelow } = useEditableTableActions<Line>();
  return (
    <Button size="xs" variant="ghost" onClick={() => insertBelow(index, { sku: "N" })} testId={`here-${index}`}>
      +
    </Button>
  );
}

describe("EditableTable — 在下方插入", () => {
  it("行上「在下方插入」:在这一行后面插入 newRow(),焦点进新行;到 max 受阻", async () => {
    const host = await render(THREE.slice(0, 2), { columns: SHEET_COLUMNS, insertBelow: true, max: 3, newRow: () => ({ sku: "", qty: "" }) });
    await click(byTestId(host, "lines-row-0-insert"));
    expect(lines().map((line) => line.sku)).toEqual(["A", "", "A"]);
    expect(document.activeElement).toBe(inputOf("sku-1"));
    expect(byTestId(host, "lines-row-0-insert").getAttribute("aria-disabled")).toBe("true");
  });

  it("分组表:newRow 拿到锚点行与分组键,插入的行留在同一组(不把组拆开)", async () => {
    const anchors: unknown[] = [];
    const newRow = (anchor?: { row: Line; index: number; group: string | null }) => {
      anchors.push(anchor && [anchor.index, anchor.group]);
      return { sku: anchor?.row.sku ?? "", qty: "" };
    };
    const host = await render(THREE, { columns: SHEET_COLUMNS, summary: SUMMARY, insertBelow: true, newRow });
    await click(byTestId(host, "lines-row-2-insert"));
    expect(anchors).toEqual([[2, "B"]]);
    expect(lines().map((line) => line.sku)).toEqual(["A", "A", "B", "B"]);
    expect(bodyRows(host).filter((row) => row.getAttribute("data-row-kind") === "summary")).toHaveLength(3);
  });

  it("宿主入口:useEditableTableActions().insertBelow(index, values)", async () => {
    const columns: EditableColumn<Line>[] = [...SHEET_COLUMNS, { key: "here", title: "插入", kind: "actions", render: (_value, _row, index) => <InsertHere index={index} /> }];
    const host = await render(THREE.slice(0, 2), { columns });
    await click(byTestId(host, "here-1"));
    expect(lines().map((line) => line.sku)).toEqual(["A", "A", "N"]);
  });
});

let grabbed: EditableTableActions<Line> | null = null;

/** 只读列里拿到表格动作(不抢焦点),测试里直接调。 */
function Grab() {
  grabbed = useEditableTableActions<Line>();
  return null;
}

const MOVE_COLUMNS: EditableColumn<Line>[] = [...SHEET_COLUMNS, { key: "grab", title: "", kind: "text", render: () => <Grab /> }];

describe("EditableTable — useEditableTableActions().move", () => {
  it("按下标移行:行 key 跟着走,焦点留在原来那一格的控件上", async () => {
    const host = await render(THREE, { columns: MOVE_COLUMNS, variant: "sheet" });
    const input = inputOf("qty-0");
    input.focus();
    await act(async () => grabbed?.move(0, 2));
    expect(lines().map((line) => line.qty)).toEqual(["2", "3", "1"]);
    expect(document.activeElement).toBe(input);
    expect(byTestId(host, "lines-row-2-cell-qty").contains(input)).toBe(true);
  });

  it("粘贴拒收的错误跟着行走,改了值照样清掉;越界不动", async () => {
    const host = await render(THREE, { columns: MOVE_COLUMNS, variant: "sheet" });
    await paste(inputOf("sku-1"), "X\tabc");
    expect(cellError(host, 1, "qty")).toBe("不是有效数字");
    await act(async () => grabbed?.move(1, 0));
    expect(cellError(host, 0, "qty")).toBe("不是有效数字");
    expect(cellError(host, 1, "qty")).toBeNull();
    await act(async () => grabbed?.move(0, 9));
    expect(lines().map((line) => line.sku)).toEqual(["X", "A", "B"]);
    const moved = byTestId(host, "lines-row-0-cell-qty").querySelector("input") as HTMLInputElement;
    await fill(moved, "5");
    expect(cellError(host, 0, "qty")).toBeNull();
  });
});

describe("EditableTable — actionsRef", () => {
  it("表格外的宿主经 actionsRef 插入 / 移行(与 useEditableTableActions 同一组动作)", async () => {
    const actions = createRef<EditableTableActions<Line>>();
    await render(THREE, { columns: SHEET_COLUMNS, actionsRef: actions, newRow: () => ({ sku: "N", qty: "" }) });
    await act(async () => actions.current?.insertBelow(0));
    expect(lines().map((line) => line.sku)).toEqual(["A", "N", "A", "B"]);
    await act(async () => actions.current?.move(3, 0));
    expect(lines().map((line) => line.sku)).toEqual(["B", "A", "N", "A"]);
  });
});

describe("EditableTable — 必填表头", () => {
  it("必填列的表头不是片段:rc-table 测宽行克隆标题时不报「ref 给了 Fragment」", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const columns = SHEET_COLUMNS.map((column) => ({ ...column, required: true }));
      const host = await render(THREE, { columns });
      expect(host.querySelector("th")?.textContent).toBe("*产品");
      const errors = spy.mock.calls.map((args) => args.map(String).join(" "));
      expect(errors.filter((message) => message.includes("React.Fragment"))).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
});
