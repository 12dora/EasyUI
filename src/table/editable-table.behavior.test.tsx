// @vitest-environment happy-dom
/**
 * 用户风险:明细表的行值另存一份、只校验看得见的行,提交后藏着的行带着错误过了;增删移行后错误挂错行;
 * 服务端说「第 2 行数量超出库存」却落不到格子上;手机上一屏塞满输入框。钉住 EditableTable:
 * 值只在 antd Form.List 里、所有行(含行模式未编辑的行 / 手机卡片)都参与校验、增删移经 Form.List、
 * 服务端报错回填到行字段、行模式保存 / 取消、手机逐行编辑面板(错误随编辑器搬动)、错误汇总落点。
 */
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click, fill, settle } from "../enterprise/behavior-test-utils";
import { COLUMNS, TWO, errorIn, errorIsTip, handles, inputOf, lines, render, submit, setupEditableTableTests, type Line } from "./editable-table-test-support";
import type { EditableColumn } from "./editable-table-types";

setupEditableTableTests();

describe("EditableTable — 逐格编辑", () => {
  it("每格挂 FormField 编辑器,testId 按行号与列 key;格内标签只给读屏", async () => {
    const host = await render();
    const cell = byTestId(host, "lines-row-1-cell-qty");
    expect(cell.querySelector("input")).toBe(inputOf("qty-1"));
    expect(inputOf("qty-1").value).toBe("2");
    const label = cell.querySelector("label") as HTMLLabelElement;
    expect(label.textContent).toContain("数量");
    expect(label.closest("[data-part=field-label]")?.className).toBe("sr-only");
  });

  it("只读列按行值显示,同行字段一改就更新", async () => {
    const amount: EditableColumn<Line> = { key: "amount", title: "金额", render: (_value, row) => `${Number(row.qty ?? 0) * 10}` };
    const host = await render(TWO, { columns: [...COLUMNS, amount] });
    expect(byTestId(host, "lines-row-1-cell-amount").textContent).toBe("20");
    await fill(inputOf("qty-1"), "3");
    expect(byTestId(host, "lines-row-1-cell-amount").textContent).toBe("30");
    expect(byTestId(host, "lines-row-0-cell-amount").textContent).toBe("10");
  });

  it("添加一行用 newRow 初值;到 max 后添加受阻", async () => {
    const host = await render(TWO, { newRow: () => ({ qty: "1" }), max: 3 });
    await click(byTestId(host, "lines-add"));
    expect(lines()).toHaveLength(3);
    expect(lines()[2]).toEqual({ qty: "1" });
    expect(byTestId(host, "lines-row-2-cell-sku")).toBeTruthy();
    const add = byTestId(host, "lines-add");
    expect(add.getAttribute("aria-disabled")).toBe("true");
    await click(add);
    expect(lines()).toHaveLength(3);
  });

  it("删除:直接删;removeConfirm 时先确认", async () => {
    const host = await render([...TWO, { sku: "C", qty: "3" }], { removeConfirm: true });
    await click(byTestId(host, "lines-row-0-remove"));
    expect(lines()).toHaveLength(3);
    await click(byTestId(document.body, "lines-remove-confirm-actions-submit"));
    expect(lines().map((line) => line.sku)).toEqual(["B", "C"]);
    expect(inputOf("sku-0").value).toBe("B");
  });

  it("移行(紧凑版式的下移按钮)经 Form.List move 写回", async () => {
    const host = await render(TWO, { sortable: true }, true);
    await click(byTestId(host, "lines-table-sort-down-0"));
    expect(lines().map((line) => line.sku)).toEqual(["B", "A"]);
  });

  it("提交后错误汇总列出各行错误,点一项聚焦那一格的控件", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "2" }]);
    expect(host.querySelector("[data-test-id='lines-errors']")).toBeNull();
    await submit(host);
    const summary = byTestId(host, "lines-errors");
    expect(summary.textContent).toContain("第 2 行：物料为必填项");
    expect(errorIn(byTestId(host, "lines-row-1-cell-sku"))).toBe("物料为必填项");
    await click(summary.querySelector("button") as HTMLButtonElement);
    expect(document.activeElement).toBe(inputOf("sku-1"));
  });

  it("服务端报错回填到行字段;改动后消失", async () => {
    const host = await render();
    await act(async () => {
      handles.server?.setErrors({ "lines[1].qty": "数量超出库存" });
    });
    expect(errorIn(byTestId(host, "lines-row-1-cell-qty"))).toBe("数量超出库存");
    expect(errorIn(byTestId(host, "lines-row-0-cell-qty"))).toBeNull();
    await fill(inputOf("qty-1"), "1");
    await settle();
    expect(errorIn(byTestId(host, "lines-row-1-cell-qty"))).toBeNull();
  });
});

describe("EditableTable — 行模式", () => {
  it("未编辑的行编辑器隐藏但仍注册:validateFields 校验所有行", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "" }], { mode: "row" });
    const cell = byTestId(host, "lines-row-1-cell-sku");
    expect(cell.querySelector("[hidden]")).not.toBeNull();
    expect(cell.textContent).toContain("—");
    let names: string[] = [];
    await act(async () => {
      await handles.form?.validateFields({ recursive: true }).catch((error: { errorFields: { name: (string | number)[] }[] }) => {
        names = error.errorFields.map((field) => field.name.join("."));
      });
    });
    expect(names).toEqual(["lines.1.sku", "lines.1.qty"]);
  });

  it("提交后汇总里隐藏行的错误落到这一行的「编辑」按钮", async () => {
    const host = await render([{ sku: "A", qty: "1" }, { sku: "", qty: "2" }], { mode: "row" });
    await submit(host);
    await click(byTestId(host, "lines-errors").querySelector("button") as HTMLButtonElement);
    expect(document.activeElement).toBe(byTestId(host, "lines-row-1-edit"));
  });

  it("编辑 → 取消写回原值;保存先校验这一行,通过才收起", async () => {
    const host = await render(TWO, { mode: "row" });
    await click(byTestId(host, "lines-row-0-edit"));
    expect(byTestId(host, "lines-row-0-cell-sku").querySelector("[hidden]")).toBeNull();
    expect(byTestId(host, "lines-row-1-edit").getAttribute("aria-disabled")).toBe("true");
    await fill(inputOf("sku-0"), "X");
    await click(byTestId(host, "lines-row-0-cancel"));
    expect(lines()[0].sku).toBe("A");
    expect(byTestId(host, "lines-row-0-cell-sku").textContent).toContain("A");

    await click(byTestId(host, "lines-row-0-edit"));
    await fill(inputOf("sku-0"), "");
    await click(byTestId(host, "lines-row-0-save"));
    await settle();
    expect(errorIn(byTestId(host, "lines-row-0-cell-sku"))).toBe("物料为必填项");
    expect(byTestId(host, "lines-row-0-save")).toBeTruthy();
    await fill(inputOf("sku-0"), "C");
    await click(byTestId(host, "lines-row-0-save"));
    await settle();
    expect(host.querySelector("[data-test-id='lines-row-0-save']")).toBeNull();
    expect(lines()[0].sku).toBe("C");
  });

  it("新加的行直接进入编辑;取消即删除", async () => {
    const host = await render(TWO, { mode: "row" });
    await click(byTestId(host, "lines-add"));
    expect(lines()).toHaveLength(3);
    expect(byTestId(host, "lines-row-2-save")).toBeTruthy();
    await click(byTestId(host, "lines-row-2-cancel"));
    expect(lines()).toHaveLength(2);
  });
});

describe("EditableTable — 手机卡片", () => {
  it("卡片里显示值,编辑在逐行面板里;服务端错误随编辑器搬进面板", async () => {
    const host = await render(TWO, {}, true);
    // 卡片里只有值;编辑器停在隐藏的停放区(规则照常注册)。
    expect(byTestId(host, "lines-row-0-cell-qty").querySelector("input")).toBeNull();
    expect(inputOf("qty-0").closest("[hidden]")).not.toBeNull();
    await act(async () => {
      handles.server?.setErrors({ "lines[0].qty": "数量超出库存" });
    });
    await click(byTestId(host, "lines-row-0-edit"));
    const sheet = byTestId(document.body, "lines-sheet");
    expect(byTestId(host, "lines-row-0-cell-qty").querySelector("input")).toBeNull();
    expect(errorIn(byTestId(sheet, "lines-sheet-cell-qty"))).toBe("数量超出库存");
    // 面板里标签可见:错误照旧写在控件下方,不浮出。
    expect(errorIsTip(byTestId(sheet, "lines-sheet-cell-qty"))).toBe(false);
    await fill(inputOf("qty-0"), "5");
    await click(byTestId(document.body, "lines-sheet-done"));
    await settle();
    expect(document.querySelector("[data-test-id='lines-sheet']")).toBeNull();
    expect(lines()[0].qty).toBe("5");
    expect(byTestId(host, "lines-row-0-cell-qty").textContent).toContain("5");
  });

  it("新加的行直接打开编辑面板", async () => {
    const host = await render(TWO, {}, true);
    await click(byTestId(host, "lines-add"));
    expect(byTestId(document.body, "lines-sheet")).toBeTruthy();
    expect(inputOf("sku-2")).toBeTruthy();
  });
});
