// @vitest-environment happy-dom
/**
 * User risk: 汇总树里的叶子行带 `children: []`(上游统一给数组),antd 树形模式把它也当可展开,
 * 叶子行出现一个点了什么都不发生的开关。这里钉住:开关只认宿主的 `rowExpandable`,
 * 叶子行一律落到占位(悬挂缩进照样对齐);展开列版式叶子行什么都不画;手机卡片同一口径。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import type { DataTableLabels } from "./data-table";
import { iconRowExpandable } from "./data-table-expand";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
  expandRow: "展开",
  collapseRow: "收起",
};

interface Row {
  id: string;
  name: string;
  leaf?: boolean;
  children?: Row[];
}

/** g 是父行;x、g1 是带 `children: []` 的叶子行(antd 树形模式会把它们当可展开)。 */
const ROWS: Row[] = [
  { id: "g", name: "华东集团", children: [{ id: "g1", name: "华东一厂", leaf: true, children: [] }] },
  { id: "x", name: "独立客户", leaf: true, children: [] },
];

const COLUMNS: ColumnsType<Row> = [{ title: "客户", dataIndex: "name", key: "name" }];

const isParent = (row: Row) => !row.leaf;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

function installViewport(phone: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query.includes("not all and (min-width: 48rem)"),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function rowOf(key: string): HTMLElement {
  const row = view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`);
  if (!row) throw new Error(`Missing row ${key}`);
  return row;
}

function partIn(row: HTMLElement, part: string): HTMLElement | null {
  return row.querySelector<HTMLElement>(`[data-part='${part}']`);
}

describe("leaf rows with children: [] — default chevron + rowExpandable", () => {
  it("rowExpandable false → placeholder instead of a dead toggle", async () => {
    installViewport(false);
    view = await mount(
      <ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} expandable={{ rowExpandable: isParent }} />,
    );
    expect(partIn(rowOf("g"), "expand-toggle")?.getAttribute("aria-label")).toBe("展开");
    expect(partIn(rowOf("x"), "expand-toggle")).toBeNull();
    expect(partIn(rowOf("x"), "expand-placeholder")).not.toBeNull();
  });

  it("expand column placement: leaves with rowExpandable false render neither toggle nor placeholder", async () => {
    installViewport(false);
    view = await mount(
      <ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} expandable={{ rowExpandable: isParent }} expandPlacement="column" />,
    );
    expect(partIn(rowOf("g"), "expand-toggle")).not.toBeNull();
    expect(partIn(rowOf("x"), "expand-toggle")).toBeNull();
    expect(partIn(rowOf("x"), "expand-placeholder")).toBeNull();
  });

  it("phone cards: leaves with rowExpandable false get no card toggle", async () => {
    installViewport(true);
    view = await mount(
      <ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} expandable={{ rowExpandable: isParent }} />,
    );
    const cardOf = (key: string) => view!.host.querySelector<HTMLElement>(`[data-test-id='list-cards-card'][data-row-key='${key}']`)!;
    expect(partIn(cardOf("g"), "expand-toggle")).not.toBeNull();
    expect(partIn(cardOf("x"), "expand-toggle")).toBeNull();
  });

  it("without rowExpandable antd's own flag still decides (lazy parents with children: [] keep the toggle)", async () => {
    installViewport(false);
    view = await mount(<ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} expandable={{}} />);
    expect(partIn(rowOf("x"), "expand-toggle")).not.toBeNull();
  });

  it("iconRowExpandable combines antd's flag with the host predicate", () => {
    const record = ROWS[1]!;
    expect(iconRowExpandable({ expandable: true, record }, undefined)).toBe(true);
    expect(iconRowExpandable({ expandable: true, record }, isParent)).toBe(false);
    expect(iconRowExpandable({ expandable: false, record }, () => true)).toBe(false);
  });
});
