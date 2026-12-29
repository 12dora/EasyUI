// @vitest-environment happy-dom
/**
 * User risk: 日历矩阵(行 = 天)要按周分隔、列组之间要分隔;宿主自己在 `onCell` 里写 border 会压掉表格边距、明暗主题各写一套颜色。
 * 0.87 起 `rowDivider` / 列选项 `divider` 只给行与格子加类,线由 table.css 画。这里钉住:类只落在该落的行 / 格子上
 * (第一行不画),且与宿主的 `rowClassName` / `className` / `onCell` 合并而不是覆盖;合计行同一条竖线。
 */
import type { ColumnsType } from "antd/es/table";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DensityTable } from "./density-table";
import { COLUMN_DIVIDER_CLASS, ROW_DIVIDER_CLASS, dividerClassesOf, withColumnDividers, withRowDivider } from "./table-antd-layout";
import type { MobileColumn } from "./table-columns";
import type { TableColumns } from "./table-column-types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  day: number;
  qty: number;
}

const ROWS: Row[] = [1, 2, 3, 4].map((day) => ({ id: `d${day}`, day, qty: day }));

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function bodyRows(): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>(".ant-table-tbody > tr.ant-table-row"));
}

describe("withRowDivider", () => {
  it("只在判定为 true 的行加类,第一行忽略;与宿主 rowClassName(字符串 / 函数)合并", () => {
    const always = () => true;
    const fn = withRowDivider<Row>("host", always) as (record: Row, index: number, indent: number) => string;
    expect(fn(ROWS[0]!, 0, 0)).toBe("host");
    expect(fn(ROWS[1]!, 1, 0)).toBe(`host ${ROW_DIVIDER_CLASS}`);
    const hostFn = withRowDivider<Row>((row) => `r${row.day}`, (row) => row.day === 3) as (record: Row, index: number, indent: number) => string;
    expect(hostFn(ROWS[1]!, 1, 0)).toBe("r2");
    expect(hostFn(ROWS[2]!, 2, 0)).toBe(`r3 ${ROW_DIVIDER_CLASS}`);
  });

  it("没给 rowDivider 时原样交回宿主值", () => {
    const host = (row: Row) => `r${row.day}`;
    expect(withRowDivider<Row>(host, undefined)).toBe(host);
    expect(withRowDivider<Row>(undefined, undefined)).toBeUndefined();
  });
});

describe("withColumnDividers", () => {
  it("没有任何列写 divider 时返回同一个数组", () => {
    const columns: ColumnsType<Row> = [{ title: "日", dataIndex: "day" }];
    expect(withColumnDividers(columns)).toBe(columns);
  });

  it("divider 合进列的 className(保留宿主类、onCell 不动);列组落到组表头与首 / 末叶子", () => {
    const onCell = () => ({ className: "host-cell" });
    const columns: TableColumns<Row> = [
      { title: "日", dataIndex: "day", className: "host", divider: "end", onCell },
      { title: "组", divider: "end", children: [{ title: "甲", key: "a" }, { title: "乙", key: "b", divider: "start" }] },
    ];
    const result = withColumnDividers(columns);
    const group = result[1];
    const children = group && "children" in group ? group.children : [];
    expect(result[0]?.className).toBe(`host ${COLUMN_DIVIDER_CLASS.end}`);
    expect(result[0]?.onCell).toBe(onCell);
    expect(group?.className).toBe(COLUMN_DIVIDER_CLASS.end);
    expect(children[0]?.className).toBeUndefined();
    expect(children[1]?.className).toBe(`${COLUMN_DIVIDER_CLASS.start} ${COLUMN_DIVIDER_CLASS.end}`);
    expect(dividerClassesOf({ className: `host ${COLUMN_DIVIDER_CLASS.end}` })).toBe(COLUMN_DIVIDER_CLASS.end);
    expect(dividerClassesOf({ className: "host" })).toBeUndefined();
  });
});

describe("表格上的分割线", () => {
  const columns: MobileColumn<Row>[] = [
    { title: "日", dataIndex: "day", key: "day" },
    { title: "数量", dataIndex: "qty", key: "qty", divider: "start", className: "host-col", onCell: () => ({ "data-host": "1" }) as never, aggregate: "sum" },
  ];

  it("DensityTable:rowDivider 行加类(不含第一行),宿主 rowClassName 保留;divider 列表头 / 表体格带类,宿主 className / onCell 保留", async () => {
    view = await mount(
      <DensityTable<Row> testId="t" rowKey="id" columns={columns} dataSource={ROWS} pagination={false} rowClassName="host-row" rowDivider={(row) => row.day % 2 === 1} />,
    );
    const rows = bodyRows();
    expect(rows.map((row) => row.classList.contains(ROW_DIVIDER_CLASS))).toEqual([false, false, true, false]);
    expect(rows.every((row) => row.classList.contains("host-row"))).toBe(true);
    const header = view.host.querySelectorAll(".ant-table-thead th")[1] as HTMLElement;
    expect(header.classList.contains(COLUMN_DIVIDER_CLASS.start)).toBe(true);
    const cell = rows[0]!.children[1] as HTMLElement;
    expect(cell.classList.contains(COLUMN_DIVIDER_CLASS.start)).toBe(true);
    expect(cell.classList.contains("host-col")).toBe(true);
    expect(cell.getAttribute("data-host")).toBe("1");
    expect(rows[0]!.children[0]!.classList.contains(COLUMN_DIVIDER_CLASS.start)).toBe(false);
  });

  it("ClientTable:自动合计行的格子沿用列的竖线类", async () => {
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" columns={columns} rows={ROWS} rowDivider={(row) => row.day === 2} />);
    expect(bodyRows().map((row) => row.classList.contains(ROW_DIVIDER_CLASS))).toEqual([false, true, false, false]);
    const summaryCells = Array.from(view.host.querySelectorAll<HTMLElement>(".ant-table-summary td"));
    expect(summaryCells.length).toBeGreaterThan(1);
    expect(summaryCells[1]!.classList.contains(COLUMN_DIVIDER_CLASS.start)).toBe(true);
    expect(summaryCells[0]!.classList.contains(COLUMN_DIVIDER_CLASS.start)).toBe(false);
  });
});

describe("table.css 分割线", () => {
  const css = readFileSync(join(__dirname, "table.css"), "utf8");
  const block = css.slice(css.indexOf("Table dividers (0.87)"));

  it("线宽 / 颜色是变量:缺省 2px、--hairline-strong(不是主题色)", () => {
    expect(block).toMatch(/--eui-table-divider-width: 2px;/);
    expect(block).toMatch(/--eui-table-divider-color: rgb\(var\(--hairline-strong\)\);/);
  });

  it("只用 inset 阴影与已有行线画线,不改 border 宽度 / padding(行高列宽不动),在 components 层", () => {
    const rules = block.slice(block.indexOf("*/"), block.indexOf("\n}\n") + 2);
    expect(rules).toMatch(/^\*\/\s*@layer components \{/);
    expect(rules).not.toMatch(/border(-[a-z-]+)?-width|padding/);
    expect(rules).toContain("box-shadow: var(--easy-range-shadow, 0 0 transparent), var(--eui-divider-top, 0 0 transparent), var(--eui-divider-start, 0 0 transparent), var(--eui-divider-end, 0 0 transparent);");
    expect(rules).toContain("border-bottom-color: var(--eui-table-divider-color);");
  });
});
