// @vitest-environment happy-dom
/**
 * User risk: 外壳挂了 `TableColumnDefaultsProvider` 后,`EditableTable` 的明细表(内部是 ClientTable)不能出现列宽拖柄,
 * 也不能把明细列的状态读写进账号存储 —— 明细列宽由编辑器算定。
 */
import { Form } from "antd";
import { describe, expect, it, vi } from "vitest";

import { EasyAntdProviderZh } from "../antd/provider-zh";
import { EditableTable } from "./editable-table";
import { COLUMNS, TWO, mountView, setupEditableTableTests, type Line } from "./editable-table-test-support";
import { TableColumnDefaultsProvider, type ColumnStateStore } from "./table-column-defaults";

setupEditableTableTests();

describe("EditableTable 不受 TableColumnDefaultsProvider 影响", () => {
  it("没有拖柄,不读不写存储", async () => {
    const store = { read: vi.fn(() => undefined), write: vi.fn() } satisfies ColumnStateStore;
    const host = await mountView(
      <TableColumnDefaultsProvider resizable store={store} scope="app">
        <EasyAntdProviderZh layer={false}>
          <Form name="order" initialValues={{ lines: TWO }}>
            <EditableTable<Line> name="lines" columns={COLUMNS} testId="lines" locale="zh-CN" />
          </Form>
        </EasyAntdProviderZh>
      </TableColumnDefaultsProvider>,
    );
    expect(host.querySelector("[data-test-id='lines-table']")).not.toBeNull();
    expect(host.querySelector("[data-part='col-resize']")).toBeNull();
    expect(store.read).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
  });
});
