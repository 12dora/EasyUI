// @vitest-environment happy-dom
/**
 * 用户风险:首 / 末列抬到表头需求后仍被截掉约 4px;标题里的帮助浮层 / 读屏文字把列撑得很宽,
 * 函数组件标题(运行时才有文字)没法按表头定宽;明细表因表头抬宽误切定宽布局;只读格「编码在上、名称在下」被压成一行。
 */
import { Form } from "antd";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { InfoTooltip } from "../primitives/info-tooltip";
import { VALUE_KIND_WIDTH, fixedWidthOfKind, minWidthOfKind, type ValueKind } from "../value-kind";
import { hoverCell } from "./cell-overflow-test-support";
import { ClientTable } from "./client-table";
import { applyColumnState, EMPTY_COLUMN_STATE, edgeLeavesOf, minWidthOf } from "./column-state";
import { EditableTable } from "./editable-table";
import type { EditableColumn } from "./editable-table-types";
import { headerMinWidthOf, headerTitleText } from "./node-text";
import type { MobileColumn } from "./table-columns";
import { virtualWidthSum } from "./table-scroll";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  a: string;
  b: string;
  c: string;
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function colWidths(host: HTMLElement): number[] {
  return Array.from(host.querySelectorAll("colgroup col"), (col) => Number.parseFloat((col as HTMLElement).style.width) || 0);
}

describe("header budget by column position", () => {
  it("first / last visible data columns budget the table edge padding (8 + 16), inner columns keep 20", () => {
    const inner = headerMinWidthOf({ title: "钉钉状态" });
    expect(headerMinWidthOf({ title: "钉钉状态" }, true)).toBe(inner + 4);
    expect(minWidthOf({ title: "钉钉状态" }, true)).toBe(inner + 4);

    const columns: MobileColumn<Row>[] = [
      { title: "钉钉状态", key: "a", dataIndex: "a", width: 40 },
      { title: "钉钉状态", key: "b", dataIndex: "b", width: 40 },
      { title: "钉钉状态", key: "c", dataIndex: "c", width: 40 },
    ];
    const applied = applyColumnState(columns, EMPTY_COLUMN_STATE) as MobileColumn<Row>[];
    expect(applied.map((column) => column.width)).toEqual([inner + 4, inner, inner + 4]);

    // 末列被隐藏时,倒数第二列成了末列。
    const hidden = applyColumnState(columns, { ...EMPTY_COLUMN_STATE, hidden: ["c"] }) as MobileColumn<Row>[];
    expect(hidden.map((column) => column.width)).toEqual([inner + 4, inner + 4, inner]);
    expect(edgeLeavesOf(hidden).size).toBe(2);
  });

  it("ClientTable draws the edge columns at the edge budget", async () => {
    const inner = headerMinWidthOf({ title: "钉钉状态" });
    const columns: MobileColumn<Row>[] = ["a", "b", "c"].map((key) => ({ title: "钉钉状态", key, dataIndex: key, width: 40 }));
    view = await mount(<ClientTable<Row> testId="ct" rowKey="id" mobile="table" columns={columns} rows={[{ id: "1", a: "x", b: "y", c: "z" }]} />);
    expect(colWidths(view.host)).toEqual([inner + 4, inner, inner + 4]);
  });
});

describe("virtual width sum uses the edge budget", () => {
  it("flexible first / last columns count minWidthOf(column, true), like applyColumnState", () => {
    const columns: MobileColumn<Row>[] = [
      { title: "钉钉审批流转状态说明", key: "a" },
      { title: "钉钉审批流转状态说明", key: "b" },
      { title: "钉钉审批流转状态说明", key: "c" },
      { title: "隐藏", key: "d", hidden: true },
    ];
    const inner = minWidthOf(columns[0]!);
    const edge = minWidthOf(columns[0]!, true);
    expect(edge).toBeGreaterThan(inner);
    expect(virtualWidthSum(columns, 32)).toBe(32 + edge + inner + edge);
    // 最终列里的拖柄 / 箭头工具列不算首末列。
    const withTools = [{ key: "__eui_sort__", title: "", width: 32 }, ...columns, { key: "__eui_expand__", title: "", width: 32 }] as MobileColumn<Row>[];
    expect(virtualWidthSum(withTools)).toBe(32 + edge + inner + edge + 32);
  });
});

function QualityTitle() {
  return <span>质量等级说明</span>;
}

describe("header text: host elements only, hidden text ignored", () => {
  it("does not count help popovers, sr-only or hidden text", () => {
    expect(
      headerTitleText(
        <span>
          名称
          <InfoTooltip label="名称">很长很长的帮助说明文字,不在表头上显示</InfoTooltip>
        </span>,
      ),
    ).toBe("名称");
    expect(
      headerTitleText(
        <span>
          名称<span className="sr-only">(按法定名称)</span>
          <span hidden>隐藏</span>
          <span style={{ display: "none" }}>不显示</span>
        </span>,
      ),
    ).toBe("名称");
    expect(
      headerTitleText(
        <>
          <span aria-hidden="true">*</span>数量
        </>,
      ),
    ).toBe("*数量");
  });

  it("function-component titles measure 0 unless the column gives headerText", () => {
    expect(headerTitleText(<QualityTitle />)).toBe("");
    expect(headerMinWidthOf({ title: <QualityTitle /> })).toBe(0);
    expect(headerMinWidthOf({ title: <QualityTitle />, headerText: "质量等级说明" })).toBe(headerMinWidthOf({ title: "质量等级说明" }));
  });
});

interface Line {
  code?: string;
  name?: string;
}

function EditableHarness({ columns }: { columns: ReadonlyArray<EditableColumn<Line>> }) {
  const [form] = Form.useForm<{ lines: Line[] }>();
  return (
    <Form form={form} initialValues={{ lines: [{ code: "MAT-2026-000998877", name: "示例物料(标准型)" }] }}>
      <EditableTable<Line> testId="et" name="lines" mobile="table" columns={columns} newRow={() => ({})} />
    </Form>
  );
}

describe("EditableTable fixed layout by base size", () => {
  it("every ValueKind maps to a fixed width or a minimum, so 'has kind' and 'has base size' agree", () => {
    for (const kind of Object.keys(VALUE_KIND_WIDTH) as ValueKind[]) {
      expect(fixedWidthOfKind(kind) !== undefined || minWidthOfKind(kind) !== undefined).toBe(true);
    }
  });

  it("a long header raising a column without width / kind does not switch to fixed layout", async () => {
    view = await mount(<EditableHarness columns={[{ key: "code", title: "关联物料编码与规格型号说明" }, { key: "name", title: "名称", kind: "text" }]} />);
    const table = view.host.querySelector("[data-test-id='et-table'] table") as HTMLTableElement;
    expect(table.style.tableLayout).not.toBe("fixed");
  });
});

describe("EditableTable read-only value", () => {
  it("keeps stacked block lines (code over name) each on its own ellipsized line and titles only when truncated", async () => {
    const columns: EditableColumn<Line>[] = [
      {
        key: "code",
        title: "物料",
        kind: "picker",
        render: (_value, row) => (
          <>
            <div data-part="code">{row.code}</div>
            <div data-part="name">{row.name}</div>
          </>
        ),
      },
      { key: "name", title: "名称", kind: "text" },
    ];
    view = await mount(<EditableHarness columns={columns} />);
    const text = view.host.querySelector("[data-test-id='et-row-0-cell-code'] [data-part='cell-text']") as HTMLElement;
    expect(Array.from(text.children, (child) => child.getAttribute("data-part"))).toEqual(["code", "name"]);
    expect(text.className).toContain("whitespace-nowrap");
    expect(text.className).toContain("*:text-ellipsis");
    expect(text.hasAttribute("title")).toBe(false);

    const td = text.closest("td") as HTMLElement;
    await hoverCell(td);
    expect(td.hasAttribute("title")).toBe(false);

    text.style.overflowX = "hidden";
    Object.defineProperty(text, "clientWidth", { configurable: true, value: 80 });
    Object.defineProperty(text, "scrollWidth", { configurable: true, value: 200 });
    await hoverCell(td);
    expect(td.getAttribute("title")).toBe("MAT-2026-000998877 示例物料(标准型)");
  });
});
