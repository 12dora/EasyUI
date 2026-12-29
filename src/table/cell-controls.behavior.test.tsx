// @vitest-environment happy-dom
/**
 * 用户风险:操作列 / 按钮组被 table.css 裁掉,尾部按钮看不见也点不到;反过来普通文字格不裁剪,长单号画进右邻列。
 * 放开裁剪靠 `<td>` 上的显式标记(`withControls`),这里钉住哪些格带标记、宿主 `onCell` 照常生效。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Button } from "../primitives/button";
import { withControls } from "./cell-controls";
import { ClientTable } from "./client-table";
import { actionsColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [{ id: "a", name: "甲" }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function show(columns: MobileColumn<Row>[], actions = false): Promise<HTMLElement> {
  view = await mount(
    <ClientTable<Row>
      testId="t"
      rowKey="id"
      mobile="table"
      pagination={false}
      columns={columns}
      rows={ROWS}
      actions={actions ? { title: "操作", items: () => [{ key: "view", label: "查看", testId: "act" }] } : undefined}
    />,
  );
  return view.host;
}

const cellOf = (host: HTMLElement, testId: string) => byTestId(host, testId).closest("td");

describe("withControls", () => {
  it("普通列不带标记;withControls 列带 data-cell=\"controls\",actionsColumn 列带 data-cell=\"actions\"", async () => {
    const host = await show([
      { title: "名称", key: "name", render: (_v, row) => <span data-test-id="plain">{row.name}</span> },
      withControls<Row>({ title: "处理", key: "ops", render: () => <span data-test-id="group"><Button size="xs">通过</Button><Button size="xs">退回</Button></span> }),
      actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "edit", label: "编辑", testId: "preset" }] }),
    ]);
    expect(cellOf(host, "plain")?.hasAttribute("data-cell")).toBe(false);
    expect(cellOf(host, "group")?.getAttribute("data-cell")).toBe("controls");
    expect(cellOf(host, "preset")?.getAttribute("data-cell")).toBe("actions");
  });

  it("DataTable / ClientTable 的 actions 属性生成的操作列同样带标记", async () => {
    const host = await show([{ title: "名称", key: "name", dataIndex: "name" }], true);
    expect(cellOf(host, "act")?.getAttribute("data-cell")).toBe("actions");
  });

  it("宿主 onCell 的属性保留,只补标记;没有宿主 onCell 时同一个函数(列身份稳定)", async () => {
    const column = withControls<Row>({ title: "处理", key: "ops", onCell: () => ({ className: "host-cell", colSpan: 1 }), render: () => <span data-test-id="ops">x</span> });
    const host = await show([column]);
    const cell = cellOf(host, "ops");
    expect(cell?.className).toContain("host-cell");
    expect(cell?.getAttribute("data-cell")).toBe("controls");
    expect(withControls<Row>({ key: "a" }).onCell).toBe(withControls<Row>({ key: "b" }).onCell);
  });
});
