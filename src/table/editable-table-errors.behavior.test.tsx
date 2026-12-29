// @vitest-environment happy-dom
/**
 * 用户风险:提交过一次后,改好又输错一格,汇总突然冒出来把焦点从输入框抢走;宿主用 `form.submit()`
 * (对话框底栏的保存)时藏着的行带着错误、页面上什么都看不见;汇总里点一项没反应;移行后错误挂到别的行。
 */
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click, fill, settle } from "../enterprise/behavior-test-utils";
import { FormField } from "../antd/form-field";
import { FieldInput } from "../antd/field-adapter-input";
import { COLUMNS, errorIn, handles, inputOf, lines, render, setupEditableTableTests, submit, type Line } from "./editable-table-test-support";
import type { EditableColumn } from "./editable-table-types";

setupEditableTableTests();

const summaryOf = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-test-id='lines-errors']");

describe("EditableTable — 错误汇总的时机", () => {
  it("提交后改好、再输错:汇总不重新出现,焦点留在输入框", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "2" }]);
    await submit(host);
    expect(summaryOf(host)?.textContent).toContain("第 2 行：物料为必填项");
    await fill(inputOf("sku-1"), "B");
    await settle(20);
    expect(summaryOf(host)).toBeNull();
    const qty = inputOf("qty-0");
    await act(async () => qty.focus());
    await fill(qty, "");
    await settle(20);
    expect(errorIn(byTestId(host, "lines-row-0-cell-qty"))).toBe("数量为必填项");
    expect(summaryOf(host)).toBeNull();
    expect(document.activeElement).toBe(qty);
    await submit(host);
    expect(summaryOf(host)?.textContent).toContain("第 1 行：数量为必填项");
  });

  it("form.submit() 不经 DOM submit:看不见编辑器的行上的错误照样进汇总,「编辑」带错误标记", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "2" }], { mode: "row" });
    await act(async () => {
      handles.form?.submit();
    });
    await settle(20);
    expect(summaryOf(host)?.textContent).toContain("第 2 行：物料为必填项");
    const edit = byTestId(host, "lines-row-1-edit");
    expect(edit.getAttribute("aria-label")).toBe("编辑第 2 行（有错误）");
    expect(edit.querySelector("[data-part=row-invalid]")).not.toBeNull();
    expect(byTestId(host, "lines-row-0-edit").querySelector("[data-part=row-invalid]")).toBeNull();
  });

  it("列 key 与字段名不同(找不到那一格):链接落到这一行第一个控件", async () => {
    const note: EditableColumn<Line> = {
      key: "noteCol",
      title: "备注",
      editor: (field) => (
        <FormField name={[field.name, "note"]} label="备注" rules={[{ required: true }]}>
          <FieldInput testId={`note-${field.name}`} />
        </FormField>
      ),
    };
    const host = await render([{ sku: "A", qty: "1" }], { columns: [...COLUMNS, note] });
    await submit(host);
    await click(summaryOf(host)?.querySelector("button") as HTMLButtonElement);
    expect(document.activeElement).toBe(inputOf("sku-0"));
  });

  it("移行后错误跟着行走", async () => {
    const host = await render([{ sku: "", qty: "1" }, { sku: "B", qty: "2" }], { sortable: true }, true);
    await submit(host);
    expect(summaryOf(host)?.textContent).toContain("第 1 行：物料为必填项");
    await click(byTestId(host, "lines-table-sort-down-0"));
    await settle(20);
    expect(lines().map((line) => line.qty)).toEqual(["2", "1"]);
    expect(summaryOf(host)?.textContent).toContain("第 2 行：物料为必填项");
    expect(byTestId(host, "lines-row-1-edit").getAttribute("aria-label")).toContain("有错误");
  });
});

describe("EditableTable — 汇总按行身份记、可关汇总", () => {
  it("桌面逐格模式:提交后删掉上面的行,还没改好的错误仍在汇总里(行号跟着变)", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "2" }]);
    await submit(host);
    expect(summaryOf(host)?.textContent).toContain("第 2 行：物料为必填项");
    await click(byTestId(host, "lines-row-0-remove"));
    await settle(20);
    expect(lines()).toHaveLength(1);
    expect(summaryOf(host)?.textContent).toContain("第 1 行：物料为必填项");
    await fill(inputOf("sku-0"), "B");
    await settle(20);
    expect(summaryOf(host)).toBeNull();
  });

  it("errorSummary={false}:不渲染汇总,看不见编辑器的行仍带错误标记", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "2" }], { mode: "row", errorSummary: false });
    await act(async () => {
      handles.form?.submit();
    });
    await settle(20);
    expect(summaryOf(host)).toBeNull();
    expect(byTestId(host, "lines-row-1-edit").getAttribute("aria-label")).toBe("编辑第 2 行（有错误）");
  });
});
