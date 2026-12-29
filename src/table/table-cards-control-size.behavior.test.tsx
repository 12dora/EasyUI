// @vitest-environment happy-dom
/**
 * 用户风险:手机卡片工具条里「筛选」开关 32px、排序下拉 32px、多选芯片又是另一种 32px 胶囊 ——
 * 同一行两个高度,芯片也和 FilterBar 的条件胶囊长得不一样。这里钉住:开关 / 检索 / 排序走同一控件档
 * (缺省 md,ControlSizeProvider 可换),多选芯片复用 FilterToggleChip(同档 + easy-hit)。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { ControlSizeProvider } from "../control-size";
import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Field } from "../primitives/field";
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

const ROWS: Row[] = [{ id: "a", name: "Registry", amount: 1200 }];

function columnsOf(): ColumnsType<Row> {
  const amount: MobileColumn<Row> = { title: "金额", dataIndex: "amount", key: "amount" };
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
        query: { filters: { credit: [] }, q: "", sort: null, page: 1, pageSize: 0 },
        options: ["A", "B"].map((value) => ({ text: value, value })),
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

function Cards() {
  return <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columnsOf()} rows={ROWS} onFilters={() => undefined} />;
}

function classesOf(element: Element): string[] {
  return (element.getAttribute("class") ?? "").split(/\s+/);
}

describe("卡片工具条控件尺寸", () => {
  it("缺省 md:筛选开关、检索框、排序下拉同为 h-8", async () => {
    installReducedMotion(true);
    view = await mount(<Cards />);
    const host = view.host;
    expect(classesOf(byTestId(host, "list-cards-filters-toggle"))).toContain("h-8");
    expect(classesOf(byTestId(host, "list-cards-filters-toggle"))).not.toContain("min-h-8");
    expect(byTestId(host, "list-cards-sort").dataset.size).toBe("md");
    expect(byTestId(host, "list-cards-search-q").dataset.size).toBe("md");
  });

  it("ControlSizeProvider 换档时整行一起换", async () => {
    installReducedMotion(true);
    view = await mount(
      <ControlSizeProvider size="sm">
        <Cards />
      </ControlSizeProvider>,
    );
    expect(classesOf(byTestId(view.host, "list-cards-filters-toggle"))).toContain("h-6");
    expect(byTestId(view.host, "list-cards-sort").dataset.size).toBe("sm");
  });

  it("多选芯片复用 FilterToggleChip,与开关同档(缺省 md 32px,sm 24px)+ easy-hit", async () => {
    installReducedMotion(true);
    view = await mount(<Cards />);
    const chip = byTestId(view.host, "list-cards-filter-credit-A");
    expect(chip.dataset.part).toBe("filter-toggle-chip");
    expect(classesOf(chip)).toEqual(expect.arrayContaining(["h-8", "easy-hit"]));
    expect(byTestId(view.host, "list-cards-filter-credit-all").dataset.part).toBe("filter-toggle-chip");
    await view.unmount();
    view = await mount(
      <ControlSizeProvider size="sm">
        <Cards />
      </ControlSizeProvider>,
    );
    expect(classesOf(byTestId(view.host, "list-cards-filter-credit-A"))).toContain("h-6");
  });
});

describe("卡片工具条与外层 Field", () => {
  it("检索框 / 排序下拉不接管外层 Field 的 id 与错误态", async () => {
    installReducedMotion(true);
    view = await mount(
      <Field label="客户列表" error="至少选择一条">
        <div>
          <Cards />
        </div>
      </Field>,
    );
    const search = byTestId(view.host, "list-cards-search-q");
    const sort = byTestId(view.host, "list-cards-sort");
    for (const control of [search, sort]) {
      expect(control.hasAttribute("id")).toBe(false);
      expect(control.hasAttribute("aria-invalid")).toBe(false);
      expect(control.hasAttribute("aria-describedby")).toBe(false);
    }
  });
});
