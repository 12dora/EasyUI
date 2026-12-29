// @vitest-environment happy-dom
/**
 * User risk: 手机验收里看到的两处卡片列表问题 ——
 * 十个信用等级芯片把一整屏占满(列表还没露面就得先往下翻),以及右对齐的金额值在卡片里
 * 和其他行错开。这里钉住:筛选收进「筛选」开关(带生效数徽标、有筛选时默认展开、
 * 检索框与排序常显、test id 不变),定义表的值一律左对齐并保留等宽数字。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { TableCards } from "./table-cards";
import { clientSearchColumn, filterColumn, withClientSort, type MobileColumn } from "./table-columns";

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
  amount: number;
}

const ROWS: Row[] = [
  { id: "a", name: "Registry", amount: 1200 },
  { id: "b", name: "Portal", amount: 35 },
];

const CLASSES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

/** 检索列 + 右对齐金额列(可排序) + 十个选项的多选芯片列。 */
function columnsOf(selected: string[] = []): ColumnsType<Row> {
  const amount: MobileColumn<Row> = {
    title: "金额",
    dataIndex: "amount",
    key: "amount",
    align: "right",
    render: (value: number) => <span className="block text-right tabular-nums">{value}</span>,
  };
  return [
    clientSearchColumn<Row>(
      { title: "名称", dataIndex: "name" },
      { param: "q", value: "", labels: LABELS, subject: (row) => ({ name: row.name }) },
    ),
    withClientSort<Row>(amount, (left, right) => left.amount - right.amount),
    filterColumn<Row>(
      { title: "信用等级" },
      {
        param: "credit",
        multiple: true,
        query: { filters: { credit: selected }, q: "", sort: null, page: 1, pageSize: 0 },
        options: CLASSES.map((value) => ({ text: value, value })),
        labels: LABELS,
      },
    ),
  ];
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function renderCards(columns: ColumnsType<Row>, cards?: DataTableLabels["cards"]): Promise<MountedView> {
  installReducedMotion(true);
  view = await mount(
    <TableCards<Row>
      testId="list"
      rowKey="id"
      labels={{ ...LABELS, cards }}
      columns={columns}
      rows={ROWS}
      onFilters={() => undefined}
    />,
  );
  return view;
}

function panel(): HTMLElement {
  return byTestId(view!.host, "list-cards-filters");
}

describe("TableCards 手机筛选折叠", () => {
  it("没有生效筛选时默认收起;控件仍挂载但惰性、对读屏隐藏;检索框与排序常显", async () => {
    await renderCards(columnsOf());
    const toggle = byTestId(view!.host, "list-cards-filters-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.textContent).toContain("筛选");
    expect(view!.host.querySelector("[data-test-id='list-cards-filters-count']")).toBeNull();
    expect(panel().getAttribute("data-open")).toBe("false");
    expect(panel().getAttribute("aria-hidden")).toBe("true");
    expect(panel().hasAttribute("inert")).toBe(true);
    // test id 不变:芯片仍在 DOM 里,只是收起。
    expect(panel().contains(byTestId(view!.host, "list-cards-filter-credit-A"))).toBe(true);
    // 检索框与排序不进折叠区。
    expect(panel().contains(byTestId(view!.host, "list-cards-search-q"))).toBe(false);
    expect(panel().contains(byTestId(view!.host, "list-cards-sort"))).toBe(false);
  });

  it("点开关展开 / 收起;aria-controls 指向折叠区内容", async () => {
    await renderCards(columnsOf());
    const toggle = byTestId(view!.host, "list-cards-filters-toggle");
    const controlled = toggle.getAttribute("aria-controls");
    expect(controlled).toBeTruthy();
    expect(panel().querySelector(`[id='${controlled}']`)).not.toBeNull();
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel().getAttribute("data-open")).toBe("true");
    expect(panel().hasAttribute("inert")).toBe(false);
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel().getAttribute("data-open")).toBe("false");
  });

  it("有筛选生效时默认展开,开关上带生效筛选数", async () => {
    await renderCards(columnsOf(["A", "C"]));
    const toggle = byTestId(view!.host, "list-cards-filters-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(byTestId(view!.host, "list-cards-filters-count").textContent).toBe("1");
    expect(panel().getAttribute("data-open")).toBe("true");
  });

  it("开关文字可由 labels.cards.filters 覆盖", async () => {
    await renderCards(columnsOf(), { filters: "Filters" });
    expect(byTestId(view!.host, "list-cards-filters-toggle").textContent).toContain("Filters");
  });

  it("箭头的旋转过渡在 reduced motion 下关掉", async () => {
    await renderCards(columnsOf());
    const chevron = byTestId(view!.host, "list-cards-filters-toggle").querySelector("[data-part='chevron']");
    expect(chevron?.getAttribute("aria-hidden")).toBe("true");
    expect(chevron?.getAttribute("class")).toContain("motion-reduce:transition-none");
  });

  it("没有筛选列时不出开关,排序照常显示", async () => {
    await renderCards(columnsOf().slice(0, 2));
    expect(view!.host.querySelector("[data-test-id='list-cards-filters-toggle']")).toBeNull();
    expect(byTestId(view!.host, "list-cards-sort")).toBeTruthy();
  });
});

describe("TableCards 定义表的值对齐", () => {
  it("值一律左对齐(压掉宿主的 text-right),保留等宽数字", async () => {
    await renderCards(columnsOf());
    const card = view!.host.querySelector<HTMLElement>("[data-test-id='list-cards-card']")!;
    const value = card.querySelector<HTMLElement>("dd[data-part='value']")!;
    expect(value.textContent).toBe("1200");
    expect(value.className).toContain("text-left");
    expect(value.className).toContain("tabular-nums");
    expect(value.className).toContain("[&_*]:text-left!");
  });
});
