// @vitest-environment happy-dom
/**
 * 用户风险:「工作类型 × 选用模型」这类固定行的策略矩阵硬塞进明细表 —— 页面上出现「添加一行」「删除」,
 * 误删 / 误加一个工作类型,保存时行集合对不上。钉住 `catalog` 目录模式:没有添加 / 删除 / 排序入口,
 * 行集合在 Form.List 里不变,编辑值照常随表单提交;行模式、手机逐行编辑面板仍可用。
 */
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click, fill, settle } from "../enterprise/behavior-test-utils";
import { TWO, handles, inputOf, lines, render, setupEditableTableTests, type Extra } from "./editable-table-test-support";

setupEditableTableTests();

const missing = (host: HTMLElement, testId: string) => host.querySelector(`[data-test-id='${testId}']`);

describe("EditableTable catalog — 固定行集合", () => {
  it("没有添加按钮、没有行上删除、没有动作列表头;根上标记 catalog", async () => {
    const host = await render(TWO, { catalog: true });
    expect(missing(host, "lines-add")).toBeNull();
    expect(missing(host, "lines-row-0-remove")).toBeNull();
    expect(missing(host, "lines-row-1-remove")).toBeNull();
    expect(missing(host, "lines-row-0-edit")).toBeNull();
    expect(host.textContent).not.toContain("操作");
    expect(byTestId(host, "lines").getAttribute("data-editable-catalog")).toBe("true");
    // 逐格编辑器照常在格里。
    expect(inputOf("sku-0").value).toBe("A");
    expect(inputOf("qty-1").value).toBe("2");
  });

  it("明细模式(缺省)不带 catalog 标记,添加与删除照旧", async () => {
    const host = await render(TWO);
    expect(byTestId(host, "lines").getAttribute("data-editable-catalog")).toBeNull();
    expect(byTestId(host, "lines-add")).toBeTruthy();
    expect(byTestId(host, "lines-row-0-remove")).toBeTruthy();
  });

  // `as Extra` 绕过类型禁止,验证运行期也忽略 sortable / removeConfirm。
  it("没有拖动排序入口(行序是业务顺序),宿主硬写 sortable 也忽略", async () => {
    const host = await render(TWO, { catalog: true, sortable: true } as Extra);
    expect(host.querySelector("[data-test-id^='lines-table-sort']")).toBeNull();
  });

  it("紧凑版式下也没有上移 / 下移按钮", async () => {
    const host = await render(TWO, { catalog: true, sortable: true } as Extra, true);
    expect(host.querySelector("[data-test-id^='lines-table-sort']")).toBeNull();
  });

  it("编辑值随表单提交,行数与行序不变", async () => {
    const host = await render(TWO, { catalog: true });
    await fill(inputOf("qty-1"), "9");
    const values = (await handles.form?.validateFields()) as { lines: { sku: string; qty: string }[] };
    expect(values.lines).toEqual([
      { sku: "A", qty: "1" },
      { sku: "B", qty: "9" },
    ]);
    expect(lines()).toHaveLength(2);
    expect(missing(host, "lines-add")).toBeNull();
  });

  it("必填校验照常:清空后提交报错,行还在", async () => {
    await render(TWO, { catalog: true });
    await fill(inputOf("sku-0"), "");
    await expect(handles.form?.validateFields()).rejects.toBeTruthy();
    await settle();
    expect(lines()).toHaveLength(2);
  });
});

describe("EditableTable catalog — 行模式与手机编辑面板", () => {
  it("行模式:有「编辑 / 保存 / 取消」,没有「删除」与「添加」", async () => {
    const host = await render(TWO, { catalog: true, mode: "row" });
    expect(missing(host, "lines-add")).toBeNull();
    expect(missing(host, "lines-row-0-remove")).toBeNull();
    await click(byTestId(host, "lines-row-0-edit"));
    expect(byTestId(host, "lines-row-0-save")).toBeTruthy();
    expect(missing(host, "lines-row-0-remove")).toBeNull();
    await fill(inputOf("sku-0"), "X");
    await click(byTestId(host, "lines-row-0-save"));
    await settle();
    expect(lines()[0].sku).toBe("X");
    expect(lines()).toHaveLength(2);
  });

  it("手机卡片:每行有「编辑」打开逐行面板,没有「删除」与「添加」", async () => {
    const host = await render(TWO, { catalog: true }, true);
    expect(missing(host, "lines-add")).toBeNull();
    expect(missing(host, "lines-row-0-remove")).toBeNull();
    await click(byTestId(host, "lines-row-1-edit"));
    expect(byTestId(document.body, "lines-sheet")).toBeTruthy();
    await fill(inputOf("qty-1"), "7");
    await click(byTestId(document.body, "lines-sheet-done"));
    await settle();
    expect(document.querySelector("[data-test-id='lines-sheet']")).toBeNull();
    expect(lines()[1].qty).toBe("7");
    expect(lines()).toHaveLength(2);
  });

  it("桌面 ↔ 手机切换:动作列随之出现 / 消失,值不丢", async () => {
    const host = await render(TWO, { catalog: true });
    expect(missing(host, "lines-row-0-edit")).toBeNull();
    await fill(inputOf("qty-0"), "5");
    await act(async () => {
      handles.setCompact(true);
    });
    await settle(20);
    expect(byTestId(host, "lines-row-0-edit")).toBeTruthy();
    expect(lines()[0].qty).toBe("5");
  });
});
