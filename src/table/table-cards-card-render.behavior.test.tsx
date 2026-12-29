// @vitest-environment happy-dom
/**
 * User risk:复合数值列(如「最近成交价」)—— 表格里走势按钮排在价格左边、价格 + 日期竖排靠右;
 * 同一份列定义落到手机卡片,图标把左对齐的价格往右推,竖排的 `items-end` 让价格与其它字段错开。
 * 这里钉住:列上给了 `cardRender` 时卡片用它(按钮排到值后面)、表格仍用 `render`;
 * 定义表的值把竖排 flex 的 `items-end` 压回左边。
 */
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import type { DataTableLabels } from "./data-table";
import { TableCards } from "./table-cards";
import type { MobileColumn } from "./table-columns";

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
  price: number;
  date: string;
}

const ROWS: Row[] = [{ id: "a", name: "示例商品", price: 1200, date: "2026-10-13" }];

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

function installPhone(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes("not all and (min-width: 48rem)"),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

/** 价格 + 日期竖排(表格里靠右)。 */
function PriceStack({ row }: { row: Row }) {
  return (
    <span className="flex flex-col items-end text-right">
      <span data-part="price">{row.price}</span>
      <span>{row.date}</span>
    </span>
  );
}

/** 表格:走势按钮在价格左边;卡片:按钮排到值后面。 */
function columns(): MobileColumn<Row>[] {
  return [
    { title: "名称", dataIndex: "name", key: "name" },
    {
      title: "最近成交价",
      dataIndex: "price",
      key: "price",
      align: "right",
      render: (_value: number, row: Row) => (
        <span className="flex items-center justify-end gap-1.5">
          <button type="button">走势</button>
          <PriceStack row={row} />
        </span>
      ),
      cardRender: (_value: number, row: Row) => (
        <span className="flex items-center gap-1.5">
          <PriceStack row={row} />
          <button type="button">走势</button>
        </span>
      ),
    },
  ];
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function cardValue(): HTMLElement {
  const value = view!.host.querySelector<HTMLElement>("[data-test-id='list-cards-card'] dd[data-part='value']");
  if (!value) throw new Error("card value not rendered");
  return value;
}

describe("列的卡片专用渲染 cardRender", () => {
  it("TableCards 用 cardRender:按钮排在值后面", async () => {
    view = await mount(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columns()} rows={ROWS} onFilters={() => undefined} />,
    );
    expect(cardValue().textContent).toBe("12002026-10-13走势");
  });

  it("ClientTable:手机卡片用 cardRender,表格仍用 render", async () => {
    installPhone();
    view = await mount(<ClientTable<Row> testId="list" rowKey="id" labels={LABELS} columns={columns()} rows={ROWS} />);
    expect(cardValue().textContent).toBe("12002026-10-13走势");

    await view.rerender(
      <ClientTable<Row> testId="list" rowKey="id" labels={LABELS} columns={columns()} rows={ROWS} mobile="table" />,
    );
    const cell = view.host.querySelector("tbody tr[data-row-key] td:nth-child(2)");
    expect(cell?.textContent).toBe("走势12002026-10-13");
  });

  it("没有 cardRender 时卡片沿用 render", async () => {
    const plain = columns().map((column) => ({ ...column, cardRender: undefined }));
    view = await mount(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={plain} rows={ROWS} onFilters={() => undefined} />,
    );
    expect(cardValue().textContent).toBe("走势12002026-10-13");
  });
});

describe("定义表的值对齐(竖排 flex)", () => {
  it("竖排容器的 items-end 压回左边,横排 flex 不动", async () => {
    view = await mount(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columns()} rows={ROWS} onFilters={() => undefined} />,
    );
    const value = cardValue();
    expect(value.className).toContain("[&_.flex-col]:items-start!");
    expect(value.className).not.toMatch(/\[&_\*\]:items-/);
    expect(value.className).toContain("[&_*]:text-left!");
  });
});
