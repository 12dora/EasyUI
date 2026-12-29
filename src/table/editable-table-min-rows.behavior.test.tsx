// @vitest-environment happy-dom
/**
 * 用户风险:明细表删到只剩最后一行后整张表空了,必填明细消失。`minRows` 钉住:行数 ≤ minRows 时行上不显示「删除」
 * (不是置灰),添加一行后又出现;缺省 0 不限制。
 */
import { act } from "react";
import { describe, expect, it } from "vitest";

import { byTestId, click, settle } from "../enterprise/behavior-test-utils";
import { TWO, handles, lines, render, setupEditableTableTests } from "./editable-table-test-support";

setupEditableTableTests();

const removeOf = (host: HTMLElement, index: number) => host.querySelector(`[data-test-id='lines-row-${index}-remove']`);

describe("EditableTable — minRows", () => {
  it("缺省 0:每行都有删除", async () => {
    const host = await render(TWO);
    expect(removeOf(host, 0)).not.toBeNull();
    expect(removeOf(host, 1)).not.toBeNull();
  });

  it("行数 ≤ minRows 时删除不显示;多于时显示,删到 minRows 后消失", async () => {
    const host = await render(TWO, { minRows: 2 });
    expect(removeOf(host, 0)).toBeNull();
    expect(removeOf(host, 1)).toBeNull();
    await click(byTestId(host, "lines-add"));
    expect(removeOf(host, 2)).not.toBeNull();
    await click(byTestId(host, "lines-row-2-remove"));
    expect(lines()).toHaveLength(2);
    expect(removeOf(host, 0)).toBeNull();
  });
});

describe("EditableTable — minRows 与删除确认", () => {
  it("确认框开着时行数落到 minRows:确认框收起,确认不再删除", async () => {
    const host = await render(TWO, { minRows: 1, removeConfirm: true });
    await click(byTestId(host, "lines-row-0-remove"));
    expect(document.body.querySelector("[data-test-id='lines-remove-confirm-actions-submit']")).not.toBeNull();
    // 宿主把另一行删掉:只剩 minRows 行,不再允许删除。
    await act(async () => {
      handles.form?.setFieldValue("lines", [TWO[0]]);
    });
    await settle(20);
    expect(document.body.querySelector("[data-test-id='lines-remove-confirm-actions-submit']")).toBeNull();
    expect(removeOf(host, 0)).toBeNull();
    expect(lines()).toHaveLength(1);
  });
});
