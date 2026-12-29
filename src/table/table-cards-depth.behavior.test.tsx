// @vitest-environment happy-dom
/**
 * User risk: 树形行在手机卡片里没法单独给子卡片上样式,宿主只能从外层去猜
 * `card-children` 的结构。卡片必须自带层级标记,并把 `rowClassName` / `cardClassName` 落到卡片根上。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { TableCards } from "./table-cards";
import { cardClassOf } from "./table-cards-tree";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
};

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const ROWS: Row[] = [
  { id: "p1", name: "华东区", children: [{ id: "c1", name: "上海", children: [{ id: "g1", name: "浦东" }] }] },
  { id: "p2", name: "华北区" },
];

const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

type Overrides = Partial<Parameters<typeof TableCards<Row>>[0]>;

async function renderCards(overrides: Overrides = {}) {
  view = await mount(
    <TableCards<Row>
      testId="list"
      rowKey="id"
      labels={LABELS}
      columns={COLUMNS}
      rows={ROWS}
      expandable={{ defaultExpandedRowKeys: ["p1", "c1"] }}
      {...overrides}
    />,
  );
  return view;
}

function card(key: string): HTMLElement {
  const node = view!.host.querySelector<HTMLElement>(`[data-test-id='list-cards-card'][data-row-key='${key}']`);
  if (!node) throw new Error(`no card ${key}`);
  return node;
}

describe("TableCards depth markers", () => {
  it("marks every card with data-depth and child cards with data-child", async () => {
    await renderCards();
    expect(card("p1").dataset.depth).toBe("0");
    expect(card("p1").hasAttribute("data-child")).toBe(false);
    expect(card("p2").dataset.depth).toBe("0");
    expect(card("c1").dataset.depth).toBe("1");
    expect(card("c1").dataset.child).toBe("true");
    expect(card("g1").dataset.depth).toBe("2");
    expect(card("g1").dataset.child).toBe("true");
  });

  it("keeps card-children containers, tagged with the depth of their cards", async () => {
    await renderCards();
    const containers = Array.from(view!.host.querySelectorAll<HTMLElement>("[data-part='card-children']"));
    expect(containers.map((node) => [node.dataset.parentKey, node.dataset.depth])).toEqual([
      ["p1", "1"],
      ["c1", "2"],
    ]);
  });

  it("adds no extra class by default (expandable cards only get cursor-pointer)", async () => {
    await renderCards();
    expect(card("g1").className).toBe("paper-card p-3");
    expect(card("c1").className).toBe("paper-card p-3 cursor-pointer");
  });
});

describe("TableCards class hooks", () => {
  it("applies rowClassName with indent = depth", async () => {
    const calls: [string, number, number][] = [];
    await renderCards({
      rowClassName: (record, index, indent) => {
        calls.push([record.id, index, indent]);
        return `row-${indent}`;
      },
    });
    expect(card("p1").classList.contains("row-0")).toBe(true);
    expect(card("c1").classList.contains("row-1")).toBe(true);
    expect(card("g1").classList.contains("row-2")).toBe(true);
    expect(calls).toContainEqual(["p2", 1, 0]);
  });

  it("accepts a string rowClassName", async () => {
    await renderCards({ rowClassName: "app-row" });
    expect(card("g1").classList.contains("app-row")).toBe(true);
  });

  it("merges cardClassName after rowClassName", async () => {
    await renderCards({
      rowClassName: () => "row",
      cardClassName: (record, { depth, index }) => (depth > 0 ? `child-${index}` : undefined),
    });
    expect(card("p1").className).toBe("paper-card p-3 row cursor-pointer");
    expect(card("c1").className).toBe("paper-card p-3 row child-0 cursor-pointer");
    expect(card("g1").className).toBe("paper-card p-3 row child-0");
  });
});

describe("cardClassOf", () => {
  it("returns an empty string when nothing is given", () => {
    expect(cardClassOf<Row>({ record: ROWS[0]!, index: 0, depth: 0 })).toBe("");
  });

  it("drops empty parts", () => {
    expect(cardClassOf<Row>({ record: ROWS[0]!, index: 0, depth: 1, rowClassName: () => "", cardClassName: () => "x" })).toBe("x");
  });

  it("strips table-only cursor-pointer from rowClassName but not from cardClassName", () => {
    const rowClassName = () => " cursor-pointer  app-row ";
    expect(cardClassOf<Row>({ record: ROWS[0]!, index: 0, depth: 0, rowClassName })).toBe("app-row");
    expect(cardClassOf<Row>({ record: ROWS[0]!, index: 0, depth: 0, rowClassName: "cursor-pointer" })).toBe("");
    expect(cardClassOf<Row>({ record: ROWS[0]!, index: 0, depth: 0, rowClassName, cardClassName: () => "cursor-pointer" })).toBe(
      "app-row cursor-pointer",
    );
  });
});
