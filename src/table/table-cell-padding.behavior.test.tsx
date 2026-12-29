// @vitest-environment happy-dom
/**
 * User risk: 密集矩阵为了收窄格子在 `onCell` 里写 `paddingInline`,内联样式压掉表格边距,首列文字贴到卡片边框
 * (0.43 修过、0.86 宿主又出现)。0.87 起四张表格都有 `cellPaddingInline`:根节点带修饰类与 `--eui-cell-pad`,
 * `table.css` 只改中间格;不传时根节点的类与 style 与以前完全一样(渲染不变)。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTableShell, TABLE_CELL_PAD_CLASS, TABLE_CELL_PAD_VAR, withCellPadClass } from "./data-table-shell";
import { DensityTable } from "./density-table";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];
const ROWS: Row[] = [{ id: "r1", name: "华东区续约" }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function rootOf(): HTMLElement {
  const root = view!.host.querySelector<HTMLElement>("[data-test-id='grid']");
  if (!root) throw new Error("table root not rendered");
  return root;
}

describe("withCellPadClass", () => {
  it("只在合法的 cellPaddingInline(≥ 0 的有限数)时追加修饰类", () => {
    expect(withCellPadClass("eui-table", undefined)).toBe("eui-table");
    expect(withCellPadClass("eui-table", Number.NaN)).toBe("eui-table");
    expect(withCellPadClass("eui-table", -1)).toBe("eui-table");
    expect(withCellPadClass("eui-table", 0)).toBe(`eui-table ${TABLE_CELL_PAD_CLASS}`);
    expect(withCellPadClass("eui-table", 2)).toBe(`eui-table ${TABLE_CELL_PAD_CLASS}`);
  });
});

describe("cellPaddingInline", () => {
  it("DensityTable:根节点带修饰类与 --eui-cell-pad(px)", async () => {
    view = await mount(<DensityTable<Row> testId="grid" rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} cellPaddingInline={2} />);
    const root = rootOf();
    expect(root.classList.contains(TABLE_CELL_PAD_CLASS)).toBe(true);
    expect(root.style.getPropertyValue(TABLE_CELL_PAD_VAR)).toBe("2px");
  });

  it("不传时根节点没有修饰类、没有变量(渲染与以前相同)", async () => {
    view = await mount(<DensityTable<Row> testId="grid" rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} />);
    const root = rootOf();
    expect(root.classList.contains(TABLE_CELL_PAD_CLASS)).toBe(false);
    expect(root.style.getPropertyValue(TABLE_CELL_PAD_VAR)).toBe("");
    expect(root.getAttribute("cellpaddinginline")).toBeNull();
  });

  it("ClientTable / DataTableShell 同名同形", async () => {
    view = await mount(<ClientTable<Row> testId="grid" rowKey="id" columns={COLUMNS} rows={ROWS} cellPaddingInline={1} />);
    expect(rootOf().classList.contains(TABLE_CELL_PAD_CLASS)).toBe(true);
    expect(rootOf().style.getPropertyValue(TABLE_CELL_PAD_VAR)).toBe("1px");
    await view.unmount();
    view = await mount(<DataTableShell<Row> testId="grid" rowKey="id" columns={COLUMNS} dataSource={ROWS} cellPaddingInline={4} />);
    expect(rootOf().classList.contains(TABLE_CELL_PAD_CLASS)).toBe(true);
    expect(rootOf().style.getPropertyValue(TABLE_CELL_PAD_VAR)).toBe("4px");
  });

  it("表格的数据格没有内联 padding(边距留给 table.css)", async () => {
    view = await mount(<DensityTable<Row> testId="grid" rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} cellPaddingInline={2} />);
    const cells = Array.from(rootOf().querySelectorAll<HTMLElement>(".ant-table-cell"));
    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) expect(cell.getAttribute("style") ?? "").not.toMatch(/padding/i);
  });
});
