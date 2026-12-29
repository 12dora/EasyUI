// @vitest-environment happy-dom
/**
 * User risk: DataTable 的列设置。`actions` 生成的操作列锁定,隐藏的列从表头消失。
 */
import { describe, expect, it } from "vitest";

import { byTestId, click } from "../enterprise/behavior-test-utils";
import { COLUMNS, ROWS, headers, installColumnSettingsHooks, openSettings, render, stubQuery } from "./column-settings-test-utils";
import { DataTable } from "./data-table";

installColumnSettingsHooks();

describe("DataTable 列设置", () => {
  it("actions 生成的操作列锁定;隐藏的列从表头消失", async () => {
    const data = COLUMNS.slice(0, 3);
    const host = await render(
      <DataTable
        testId="t"
        rowKey="id"
        columns={data}
        query={stubQuery()}
        page={{ items: ROWS, page: 1, pageSize: 20, total: 2 }}
        actions={{ title: "操作", items: () => [{ key: "more", label: "…" }] }}
        columnSettings
        locale="zh-CN"
      />,
    );
    const panel = await openSettings(host);
    expect((byTestId(panel, "t-column-settings-item-actions") as HTMLInputElement).disabled).toBe(true);
    await click(byTestId(panel, "t-column-settings-item-amount"));
    expect(headers(host)).toEqual(["名称", "负责人", "操作"]);
  });
});
