// @vitest-environment happy-dom
/**
 * 用户风险:手机上打开 / 关上编辑面板、转屏切换表格与卡片时字段重挂 —— `preserve={false}` 的表单把行值重置、
 * 服务端错误消失、退场动画里同一字段挂两份;手机隐藏列的必填没校验就提交了;点「编辑」焦点还停在按钮上;
 * 确认删除时列表变了删错行。
 */
import { act } from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, fill, installReducedMotion, settle } from "../enterprise/behavior-test-utils";
import { FormField } from "../antd/form-field";
import { FieldInput } from "../antd/field-adapter-input";
import { pointer } from "../primitives/hover-card-test-support";
import { COLUMNS, TWO, errorIn, errorIsTip, handles, inputOf, lines, render, setupEditableTableTests, type Line } from "./editable-table-test-support";
import type { EditableColumn } from "./editable-table-types";

setupEditableTableTests();

const REMARK: EditableColumn<Line & { remark?: string }> = {
  key: "remark",
  title: "备注",
  mobile: "hidden",
  editor: (field) => (
    <FormField name={[field.name, "remark"]} label="备注" rules={[{ required: true }]}>
      <FieldInput testId={`remark-${field.name}`} />
    </FormField>
  ),
};

async function validateAll(): Promise<string[]> {
  let names: string[] = [];
  await act(async () => {
    await handles.form?.validateFields({ recursive: true }).catch((error: { errorFields: { name: (string | number)[] }[] }) => {
      names = error.errorFields.map((field) => field.name.join("."));
    });
  });
  return names;
}

describe("EditableTable — 编辑器换位不重挂", () => {
  it("preserve={false}:面板打开 / 关上后行值不被重置", async () => {
    const host = await render(TWO, {}, { compact: true, preserve: false });
    await click(byTestId(host, "lines-row-0-edit"));
    await fill(inputOf("qty-0"), "7");
    await click(byTestId(document.body, "lines-sheet-done"));
    await settle(20);
    expect(lines()[0]).toEqual({ sku: "A", qty: "7" });
    await click(byTestId(host, "lines-row-0-edit"));
    expect(inputOf("qty-0").value).toBe("7");
    expect(lines()[0].qty).toBe("7");
  });

  it("表格 ↔ 卡片切换:值与服务端错误都留着,字段不重挂", async () => {
    const host = await render(TWO, {}, { preserve: false });
    const input = inputOf("qty-1");
    await act(async () => {
      handles.server?.setErrors({ "lines[1].qty": "数量超出库存" });
    });
    await act(async () => handles.setCompact(true));
    await act(async () => handles.setCompact(false));
    expect(inputOf("qty-1")).toBe(input);
    expect(lines()[1].qty).toBe("2");
    expect(errorIn(byTestId(host, "lines-row-1-cell-qty"))).toBe("数量超出库存");
  });

  it("表格形态:格内错误不占版面(无消息行),读屏可读,悬停控件浮出原文", async () => {
    const host = await render(TWO);
    await act(async () => {
      handles.server?.setErrors({ "lines[1].qty": "数量超出库存" });
    });
    const cell = byTestId(host, "lines-row-1-cell-qty");
    expect(errorIsTip(cell)).toBe(true);
    expect(cell.querySelector("[data-part='field-messages']")).toBeNull();
    const input = inputOf("qty-1");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const described = (input.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id)?.textContent);
    expect(described).toContain("数量超出库存");
    await pointer(cell.querySelector("[data-part='field-control']") as HTMLElement, "pointerenter");
    // 鼠标悬停 300ms 才浮出(扫过格子不闪)。
    await act(async () => new Promise((resolve) => setTimeout(resolve, 350)));
    expect(document.querySelector("[data-part='anchored-popover']")?.textContent).toBe("数量超出库存");
  });

  it("手机隐藏列的编辑器照样挂着:整表校验带上它", async () => {
    await render(TWO, { columns: [...COLUMNS, REMARK] as EditableColumn<Line>[] }, true);
    expect(await validateAll()).toEqual(["lines.0.remark", "lines.1.remark"]);
  });
});

describe("EditableTable — 动效开启的退场", () => {
  beforeEach(() => installReducedMotion(false));

  it("面板退场期间同一字段只有一份", async () => {
    const host = await render(TWO, {}, true);
    await click(byTestId(host, "lines-row-0-edit"));
    await click(byTestId(document.body, "lines-sheet-done"));
    await settle(5);
    expect(document.querySelectorAll("[data-test-id='qty-0']")).toHaveLength(1);
    const errors = handles.form?.getFieldsError().filter((state) => state.name.join(".") === "lines.0.qty") ?? [];
    expect(errors).toHaveLength(1);
  });
});

describe("EditableTable — 焦点与进行中", () => {
  it("行模式点「编辑」焦点进这一行第一个编辑器", async () => {
    const host = await render(TWO, { mode: "row" });
    await click(byTestId(host, "lines-row-1-edit"));
    expect(document.activeElement).toBe(inputOf("sku-1"));
  });

  it("逐格模式添加后焦点进新行第一个编辑器", async () => {
    const host = await render(TWO);
    await click(byTestId(host, "lines-add"));
    expect(document.activeElement).toBe(inputOf("sku-2"));
  });

  it("保存的异步校验进行中按钮 busy", async () => {
    let finish: () => void = () => undefined;
    const slow: EditableColumn<Line> = {
      key: "sku",
      title: "物料",
      editor: (field) => (
        <FormField name={[field.name, "sku"]} label="物料" rules={[{ validator: () => new Promise<void>((resolve) => (finish = resolve)) }]}>
          <FieldInput testId={`sku-${field.name}`} />
        </FormField>
      ),
    };
    const host = await render(TWO, { mode: "row", columns: [slow] });
    await click(byTestId(host, "lines-row-0-edit"));
    await click(byTestId(host, "lines-row-0-save"));
    expect(byTestId(host, "lines-row-0-save").getAttribute("aria-busy")).toBe("true");
    await act(async () => finish());
    await settle(20);
    expect(host.querySelector("[data-test-id='lines-row-0-save']")).toBeNull();
  });

  it("确认删除时行已移动:按行身份删,不删错行", async () => {
    const host = await render([...TWO, { sku: "C", qty: "3" }], { removeConfirm: true, sortable: true }, true);
    await click(byTestId(host, "lines-row-1-remove"));
    await click(byTestId(host, "lines-table-sort-down-1"));
    expect(lines().map((line) => line.sku)).toEqual(["A", "C", "B"]);
    await click(byTestId(document.body, "lines-remove-confirm-actions-submit"));
    expect(lines().map((line) => line.sku)).toEqual(["A", "C"]);
  });
});

describe("EditableTable — 只读格与行动作对齐", () => {
  it("逐格编辑的表格形态:只读值与行动作条占一个控件高并垂直居中;手机卡片不垫高", async () => {
    // 数量列不带编辑器:始终是只读值。
    const host = await render(TWO, { columns: [COLUMNS[0] as EditableColumn<Line>, { key: "qty", title: "数量", align: "right" }] });
    const values = Array.from(host.querySelectorAll<HTMLElement>("[data-part='editable-cell-value']"));
    expect(values.length).toBeGreaterThan(0);
    // 列的 align 管到只读值(flex 行不吃单元格的 text-align)。
    for (const value of values) expect(value.className.split(" ")).toEqual(expect.arrayContaining(["flex", "min-h-8", "items-center", "justify-end"]));
    const actions = byTestId(host, "lines-row-0-remove").parentElement as HTMLElement;
    expect(actions.className.split(" ")).toEqual(expect.arrayContaining(["min-h-8", "items-center", "justify-center-safe"]));
    // 行动作同表格操作列:删除是 ghost-danger 文字按钮,操作列居中
    expect(byTestId(host, "lines-row-0-remove").className).toContain("text-[rgb(var(--signal-ink))]");
    expect(actions.closest("td")?.style.textAlign).toBe("center");
    await act(async () => handles.setCompact(true));
    expect(host.querySelector("[data-part='editable-cell-value']")).toBeNull();
  });

  it("行模式:只读行与行动作不垫高(保持原行高)", async () => {
    const host = await render(TWO, { mode: "row", columns: [COLUMNS[0] as EditableColumn<Line>, { key: "qty", title: "数量", align: "right" }] });
    expect(host.querySelector("[data-part='editable-cell-value']")).toBeNull();
    const actions = byTestId(host, "lines-row-0-edit").parentElement as HTMLElement;
    expect(actions.className.split(" ")).not.toContain("min-h-8");
    expect(byTestId(host, "lines").getAttribute("data-editable-mode")).toBe("row");
  });

  it("编辑格与行动作格带裁剪标记:<td> 分别是 data-cell=\"editable\" / \"actions\",table.css 不裁剪(编辑器、尾部按钮不被截掉)", async () => {
    const host = await render(TWO);
    const editor = byTestId(host, "lines-row-0-cell-sku").closest("td");
    const actions = byTestId(host, "lines-row-0-remove").closest("td");
    expect(editor?.getAttribute("data-cell")).toBe("editable");
    expect(actions?.getAttribute("data-cell")).toBe("actions");
  });
});
