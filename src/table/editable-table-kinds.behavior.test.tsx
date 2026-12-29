// @vitest-environment happy-dom
/**
 * 用户风险:明细表的列宽靠宿主逐页手写,漏写的列按内容撑宽 —— 单价框的「元/千克」后缀把整张表撑出横向滚动条;
 * 表格放进 FormSection 后格内字段多出一条标签带;必填星号在表头里跟在标题后面,与表单标签不一致。
 * 钉住按值类型 `kind` 定宽:典型 6 列明细在 900px 内放得下、不横向滚动;弹性列按各自下限预留、显式 `width` 优先、
 * 缺 `kind` 的列让整张表保持按内容撑宽。
 */
import { Form } from "antd";
import { describe, expect, it } from "vitest";

import { FieldInput } from "../antd/field-adapter-input";
import { FieldInputNumber } from "../antd/field-adapter-number";
import { FieldSelect } from "../antd/field-adapter-select";
import { FormField } from "../antd/form-field";
import { EasyAntdProviderZh } from "../antd/provider-zh";
import { FormSection } from "../primitives/form-grid";
import { byTestId } from "../enterprise/behavior-test-utils";
import { VALUE_KIND_WIDTH, fixedWidthOfKind } from "../value-kind";
import { COLUMN_WIDTH } from "./column-presets";
import { EditableTable } from "./editable-table";
import { COLUMNS, TWO, mountView, render, setupEditableTableTests, type Line } from "./editable-table-test-support";
import type { EditableColumn } from "./editable-table-types";

setupEditableTableTests();

const CONTAINER = 900;

function editor(key: string, control: "text" | "number" | "select" = "text") {
  return (field: { name: number }) => (
    <FormField name={[field.name, key]} label={key}>
      {control === "number" ? <FieldInputNumber suffix="元/千克" /> : control === "select" ? <FieldSelect options={[{ value: "a", label: "件" }]} /> : <FieldInput />}
    </FormField>
  );
}

/** 典型 6 列明细:选择器 / 文字 / 下拉 / 数量 / 单价 / 金额。 */
const LINE_COLUMNS: EditableColumn<Line>[] = [
  { key: "sku", title: "产品", kind: "picker", editor: editor("sku") },
  { key: "note", title: "客户型号", kind: "text", editor: editor("note") },
  { key: "pack", title: "包装", kind: "select", editor: editor("pack", "select") },
  { key: "qty", title: "数量", kind: "quantity", editor: editor("qty", "number") },
  { key: "price", title: "单价", kind: "money", editor: editor("price", "number") },
  { key: "amount", title: "金额", kind: "money", editor: editor("amount", "number") },
];

function tableOf(host: HTMLElement): HTMLTableElement {
  return host.querySelector("[data-test-id='lines-table'] table") as HTMLTableElement;
}

/** 各列在 `<col>` 上的宽(没写宽的弹性列为 0)。 */
function colWidths(table: HTMLTableElement): number[] {
  return Array.from(table.querySelectorAll("col"), (col) => Number.parseFloat(col.style.width) || 0);
}

describe("EditableTable — 按值类型定宽", () => {
  it("定宽类型取 COLUMN_WIDTH(与 DataTable 列预设同宽),弹性类型只有下限", () => {
    expect(fixedWidthOfKind("money")).toBe(COLUMN_WIDTH.money);
    expect(fixedWidthOfKind("quantity")).toBe(COLUMN_WIDTH.quantity);
    expect(fixedWidthOfKind("percent")).toBe(COLUMN_WIDTH.percent);
    expect(fixedWidthOfKind("date")).toBe(COLUMN_WIDTH.date);
    expect(fixedWidthOfKind("picker")).toBeUndefined();
    expect(VALUE_KIND_WIDTH.picker).toHaveProperty("min");
    expect(VALUE_KIND_WIDTH.text).toHaveProperty("min");
  });

  it("6 列明细放得下 900px:表宽(列宽之和)不超过容器,没有横向滚动", async () => {
    const host = await render(TWO, { columns: LINE_COLUMNS });
    const table = tableOf(host);
    const scrollX = Number.parseFloat(table.style.width);
    expect(table.style.tableLayout).toBe("fixed");
    expect(scrollX).toBeGreaterThan(0);
    expect(scrollX).toBeLessThanOrEqual(CONTAINER);
    const widths = colWidths(table);
    // 定宽列各自的宽 + 每个弹性列预留的下限 = 表宽;不超过容器。
    const fixedSum = widths.reduce((sum, width) => sum + width, 0);
    expect(fixedSum).toBeLessThanOrEqual(CONTAINER);
    expect(widths.slice(2, 6)).toEqual([fixedWidthOfKind("select"), COLUMN_WIDTH.quantity, COLUMN_WIDTH.money, COLUMN_WIDTH.money]);
    expect(host.querySelector("[data-test-id='lines-table']")?.className).not.toContain("eui-table-sized");
  });

  it("显式 width 优先于 kind", async () => {
    const columns = LINE_COLUMNS.map((column) => (column.key === "price" ? { ...column, width: 150 } : column));
    const host = await render(TWO, { columns });
    expect(colWidths(tableOf(host))[4]).toBe(150);
  });

  it("每列都是定宽时按列宽之和画(加 eui-table-sized),不撑满容器", async () => {
    const columns = LINE_COLUMNS.map((column) => (column.kind === "picker" || column.kind === "text" ? { ...column, width: 180 } : column));
    const host = await render(TWO, { columns });
    expect(host.querySelector("[data-test-id='lines-table']")?.className).toContain("eui-table-sized");
    expect(tableOf(host).style.tableLayout).toBe("fixed");
  });

  it("有列既没 width 也没 kind:保持按内容撑宽,不切定宽布局", async () => {
    const host = await render(TWO, { columns: COLUMNS });
    expect(tableOf(host).style.tableLayout).not.toBe("fixed");
  });
});

describe("EditableTable — 必填星号与栅格作用域", () => {
  it("表头星号在标题之前,与 FieldLabel 同色同间隔", async () => {
    const host = await render(TWO, { columns: [{ ...LINE_COLUMNS[0], required: true }, ...LINE_COLUMNS.slice(1)] });
    const header = host.querySelector("th") as HTMLElement;
    const mark = header.querySelector("[data-part='required-mark']") as HTMLElement;
    expect(header.textContent).toBe("*产品");
    expect(mark.className).toContain("me-1");
    expect(mark.className).toContain("text-[rgb(var(--signal-ink))]");
    expect(mark.getAttribute("aria-hidden")).toBe("true");
  });

  it("放进 FormSection 的表格:格内 FormField 不是栅格格子(不带跨度属性)", async () => {
    const host = await mountView(
      <EasyAntdProviderZh layer={false}>
        <Form name="order" initialValues={{ lines: TWO }}>
          <FormSection title="明细">
            <EditableTable<Line> name="lines" columns={LINE_COLUMNS} testId="lines" locale="zh-CN" />
          </FormSection>
        </Form>
      </EasyAntdProviderZh>,
    );
    const cell = byTestId(host, "lines-row-0-cell-sku");
    expect(cell.querySelector("[data-part='field']")).toBeTruthy();
    expect(cell.querySelector("[data-form-span]")).toBeNull();
    expect(host.querySelector("[data-part='field-label-band']")).toBeNull();
  });
});
