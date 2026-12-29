// @vitest-environment happy-dom
/**
 * 用户风险:宿主直接用 antd Table 时行高不跟密度偏好、选中 / 悬停 / 固定列底色不生效,
 * 只好写 `!important` 的「当前行」类。DensityTable 要保证:size 跟密度、根节点 `.eui-table`、
 * `currentRowKey` 打 `eui-row-current` 且宿主 rowClassName 照旧。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DensityTable, TABLE_CURRENT_ROW_CLASS } from "./density-table";
import { TableDensityProvider } from "./table-density";
import { AUTO_VIRTUAL_ROWS } from "./table-virtual";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "a", name: "甲" },
  { id: "b", name: "乙" },
];
const COLUMNS = [{ title: "名称", dataIndex: "name", key: "name" }];
const noop = () => undefined;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function tableOf(host: ParentNode): HTMLElement {
  return host.querySelector<HTMLElement>(".ant-table")!;
}

function rowOf(host: ParentNode, key: string): HTMLElement {
  return host.querySelector<HTMLElement>(`tr[data-row-key="${key}"]`)!;
}

describe("DensityTable", () => {
  it("wraps in .eui-table with the testId and follows density (default comfortable → middle, compact → small)", async () => {
    view = await mount(<DensityTable<Row> testId="dt" rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} />);
    const root = byTestId(view.host, "dt");
    expect(root.classList.contains("eui-table")).toBe(true);
    expect(tableOf(view.host).classList.contains("ant-table-medium")).toBe(true);
    await view.unmount();

    view = await mount(
      <TableDensityProvider value="compact" onChange={noop}>
        <DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} scrollShadow={false} />
      </TableDensityProvider>,
    );
    expect(tableOf(view.host).classList.contains("ant-table-small")).toBe(true);
    expect(tableOf(view.host).classList.contains("ant-table-medium")).toBe(false);
    expect(view.host.querySelector(".eui-table")?.classList.contains("eui-table--flat-edges")).toBe(true);
  });

  it("pins the density with the density prop, over the provider", async () => {
    view = await mount(<DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} density="compact" />);
    expect(tableOf(view.host).classList.contains("ant-table-small")).toBe(true);
    await view.unmount();

    view = await mount(
      <TableDensityProvider value="compact" onChange={noop}>
        <DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} density="comfortable" />
      </TableDensityProvider>,
    );
    expect(tableOf(view.host).classList.contains("ant-table-medium")).toBe(true);
    expect(tableOf(view.host).classList.contains("ant-table-small")).toBe(false);
  });

  it("marks the current row and keeps the host rowClassName", async () => {
    view = await mount(
      <DensityTable<Row>
        rowKey="id"
        columns={COLUMNS}
        dataSource={ROWS}
        pagination={false}
        currentRowKey="b"
        rowClassName={(row) => `host-${row.id}`}
      />,
    );
    expect(rowOf(view.host, "b").classList.contains(TABLE_CURRENT_ROW_CLASS)).toBe(true);
    expect(rowOf(view.host, "b").classList.contains("host-b")).toBe(true);
    expect(rowOf(view.host, "a").classList.contains(TABLE_CURRENT_ROW_CLASS)).toBe(false);
    expect(rowOf(view.host, "a").classList.contains("host-a")).toBe(true);
    expect(rowOf(view.host, "b").getAttribute("aria-current")).toBe("true");
    expect(rowOf(view.host, "a").hasAttribute("aria-current")).toBe(false);
  });
});

describe("DensityTable in a narrow container (card / half column / slide-over)", () => {
  const contentTable = (host: ParentNode) => host.querySelector<HTMLElement>(".ant-table-content > table")!;

  it("defaults to horizontal scroll (x: max-content) instead of overflowing the card or squashing columns", async () => {
    view = await mount(<DensityTable<Row> testId="dt" rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} />);
    expect(contentTable(view.host).style.width).toBe("max-content");
    // 滚动渐隐只在 EasyUI 根节点上;缺省开着。
    expect(byTestId(view.host, "dt").classList.contains("eui-table--flat-edges")).toBe(false);
  });

  it("keeps the host scroll as given", async () => {
    view = await mount(<DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={ROWS} pagination={false} scroll={{ x: 640 }} />);
    expect(contentTable(view.host).style.width).toBe("640px");
  });
});

describe("DensityTable virtual", () => {
  const WIDE = [{ title: "名称", dataIndex: "name", key: "name", width: 160 }];
  const many: Row[] = Array.from({ length: AUTO_VIRTUAL_ROWS + 50 }, (_, index) => ({ id: `r${index}`, name: `名称 ${index}` }));
  const node = (extra: object) => <DensityTable<Row> testId="dt" rowKey="id" columns={WIDE} dataSource={many} pagination={false} {...extra} />;
  const holder = () => view!.host.querySelector(".ant-table-tbody-virtual-holder");

  it("auto-virtualises an unpaged long table, with the same blockers as ClientTable", async () => {
    view = await mount(node({}));
    expect(holder()).not.toBeNull();
    await view.rerender(node({ summary: () => null }));
    expect(holder()).toBeNull();
    await view.rerender(node({ rowKey: (row: Row) => row.id }));
    expect(holder()).toBeNull();
    await view.rerender(node({ virtual: false }));
    expect(holder()).toBeNull();
    await view.rerender(node({ pagination: undefined }));
    expect(holder()).toBeNull();
  });

  it("explicit virtual forces it on (fixed height → scroll.y), function rowKey included", async () => {
    view = await mount(node({ rowKey: (row: Row) => row.id, virtual: { height: 300 } }));
    expect(holder()).not.toBeNull();
    await view.rerender(node({ dataSource: ROWS, virtual: true }));
    expect(holder()).not.toBeNull();
    expect(byTestId(view.host, "dt").classList.contains("h-full")).toBe(true);
  });

  it("crossing the threshold keeps the antd table mounted: an uncontrolled selection survives 200 → 201 → 200", async () => {
    const atLimit = many.slice(0, AUTO_VIRTUAL_ROWS);
    const over = many.slice(0, AUTO_VIRTUAL_ROWS + 1);
    const checked = () => view!.host.querySelectorAll(".ant-table-tbody .ant-checkbox-checked, .ant-table-tbody-virtual .ant-checkbox-checked").length;
    view = await mount(node({ dataSource: atLimit, rowSelection: {} }));
    expect(holder()).toBeNull();
    await click(view.host.querySelector<HTMLInputElement>('tr[data-row-key="r0"] input[type="checkbox"]')!);
    expect(checked()).toBe(1);
    await view.rerender(node({ dataSource: over, rowSelection: {} }));
    expect(holder()).not.toBeNull();
    expect(checked()).toBe(1);
    await view.rerender(node({ dataSource: atLimit, rowSelection: {} }));
    expect(holder()).toBeNull();
    expect(view.host.querySelector('tr[data-row-key="r0"] .ant-checkbox-checked')).not.toBeNull();
  });

  it("resizable columns (plain or inside a group) block auto mode instead of throwing", async () => {
    const resizable = [{ title: "名称", dataIndex: "name", key: "name", width: 160, resizable: true }];
    view = await mount(node({ columns: resizable }));
    expect(holder()).toBeNull();
    await view.rerender(node({ columns: [{ title: "分组", key: "g", children: resizable }] }));
    expect(holder()).toBeNull();
    await view.rerender(node({ columns: [{ title: "分组", key: "g", children: WIDE }] }));
    expect(holder()).not.toBeNull();
  });
});
