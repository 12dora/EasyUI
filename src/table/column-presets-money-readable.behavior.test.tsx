// @vitest-environment happy-dom
/**
 * 用户风险:金额列的万 / 亿换算漏传 —— 长列表单元格没有悬停提示,合计格下方没有换算。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { moneyColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  amount?: number | null;
}

const BASE: MobileColumn<Row> = { title: "col", dataIndex: "x" };
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function cell(column: MobileColumn<Row>, row: Row): Promise<HTMLElement | null> {
  view = await mount(<div>{column.render?.(undefined, row, 0) as ReactNode}</div>);
  return view.host.querySelector<HTMLElement>('[data-part="money"]');
}

describe("moneyColumn readable", () => {
  it("readable 给单元格(title)", async () => {
    const column = moneyColumn<Row>(BASE, { pick: (r) => r.amount, readable: "title" });
    expect((await cell(column, { amount: 123_456 }))?.getAttribute("title")).toBe("≈12.3万");
  });

  it("totalReadable 给合计格(below)", async () => {
    const column = moneyColumn<Row>(BASE, { pick: (r) => r.amount, totalReadable: "below" });
    view = await mount(<div>{column.formatTotal?.("11000000")}</div>);
    expect(view.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("1,100万");
  });

  it("不传时与以前一样", async () => {
    const column = moneyColumn<Row>(BASE, { pick: (r) => r.amount });
    expect((await cell(column, { amount: 123_456 }))?.hasAttribute("title")).toBe(false);
  });

  it("primary=readable 传给单元格与合计(totalPrimary 缺省跟随 primary);aggregateValue 仍是精确值", async () => {
    const column = moneyColumn<Row>(BASE, {
      pick: (r) => r.amount,
      primary: "readable",
      readable: "below",
      totalReadable: "inline",
    });
    expect(column.aggregateValue?.({ amount: 123_456_789.5 })).toBe(123_456_789.5);
    const cellEl = await cell(column, { amount: 123_456_789.5 });
    expect(cellEl?.textContent).toBe("1.23亿");
    expect(view!.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("123,456,789.50");
    await view!.unmount();
    view = await mount(<div>{column.formatTotal?.("123456789.50")}</div>);
    expect(view.host.querySelector('[data-part="money"]')?.textContent).toBe("1.23亿");
    expect(view.host.querySelector('[data-part="money-group"]')?.getAttribute("data-readable")).toBe("inline");
    expect(view.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("123,456,789.50");
  });

  it("totalPrimary 可单独覆盖合计行的主显示口径", async () => {
    const override = moneyColumn<Row>(BASE, {
      pick: (r) => r.amount,
      primary: "readable",
      readable: "title",
      totalPrimary: "exact",
      totalReadable: "below",
    });
    view = await mount(<div>{override.formatTotal?.("123456789.50")}</div>);
    expect(view.host.querySelector('[data-part="money"]')?.textContent).toBe("123,456,789.50");
    expect(view.host.querySelector('[data-part="money-readable"]')?.textContent).toBe("≈1.23亿");
  });
});
