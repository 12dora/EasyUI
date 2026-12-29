// @vitest-environment happy-dom
/**
 * 用户风险:数量列的重量换算漏传或串到别的列 —— 件数列出现吨提示,合计格(按显示单位)没有换算,
 * 或不传 `weight` 的老用法 DOM 变了。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { quantityColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  qty?: number | null;
  unit?: string;
}

const BASE: MobileColumn<Row> = { title: "col", dataIndex: "x" };
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function cell(column: MobileColumn<Row>, row: Row): Promise<HTMLElement | null> {
  view = await mount(<div>{column.render?.(undefined, row, 0) as ReactNode}</div>);
  return view.host.querySelector<HTMLElement>('[data-part="quantity-cell"]');
}

describe("quantityColumn weight / readable", () => {
  it("weight + readable=title:单元格悬停提示", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, decimals: 2, unit: "kg", weight: "kg", readable: "title" });
    expect((await cell(column, { qty: 12_345 }))?.getAttribute("title")).toBe("≈ 12.35 吨");
  });

  it("totalReadable=below:合计格按显示单位换算(千克合计显示成吨就传 t)", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, unit: "吨", weight: "t", totalReadable: "below" });
    view = await mount(<div>{column.formatTotal?.("12345")}</div>);
    expect(view.host.querySelector('[data-part="quantity-readable"]')?.textContent).toBe("≈ 1.23 万吨");
    expect(view.host.querySelector('[data-part="quantity-unit"]')?.textContent).toBe("吨");
  });

  it("readable 只管单元格、totalReadable 只管合计", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, weight: "kg", readable: "title" });
    view = await mount(<div>{column.formatTotal?.(12_345)}</div>);
    expect(view.host.querySelector('[data-part="quantity-cell"]')?.hasAttribute("title")).toBe(false);
    expect(view.host.querySelector('[data-part="quantity-readable"]')).toBeNull();
  });

  it("weight 按行取:不是重量的行不出提示;合计不认按行取的 weight", async () => {
    const column = quantityColumn<Row>(BASE, {
      pick: (r) => r.qty,
      unit: (r) => r.unit,
      weight: (r) => (r.unit === "kg" ? "kg" : undefined),
      readable: "title",
      totalReadable: "below",
    });
    expect((await cell(column, { qty: 12_345, unit: "kg" }))?.getAttribute("title")).toBe("≈ 12.35 吨");
    await view?.unmount();
    expect((await cell(column, { qty: 12_345, unit: "件" }))?.hasAttribute("title")).toBe(false);
    await view?.unmount();
    view = await mount(<div>{column.formatTotal?.(12_345)}</div>);
    expect(view.host.querySelector('[data-part="quantity-readable"]')).toBeNull();
  });

  it("整列无单位、weight 固定:合计照常附注", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, weight: "kg", totalReadable: "below" });
    view = await mount(<div>{column.formatTotal?.(52_000)}</div>);
    expect(view.host.querySelector('[data-part="quantity-readable"]')?.textContent).toBe("52 吨");
  });

  it("单位按行取、weight 固定:合计不附注(各行单位可能不同)", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, unit: (r) => r.unit, weight: "kg", totalReadable: "below" });
    view = await mount(<div>{column.formatTotal?.(52_000)}</div>);
    expect(view.host.querySelector('[data-part="quantity-readable"]')).toBeNull();
  });

  it("没传 weight:有 readable 也永远没有提示(件数 / 体积列)", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, unit: "件", readable: "title", totalReadable: "below" });
    expect((await cell(column, { qty: 25_000_000 }))?.hasAttribute("title")).toBe(false);
    await view?.unmount();
    view = await mount(<div>{column.formatTotal?.(25_000_000)}</div>);
    expect(view.host.querySelector('[data-part="quantity-readable"]')).toBeNull();
  });

  it("不传时与以前一样:数字 + 单位,无 title;空值走占位", async () => {
    const column = quantityColumn<Row>(BASE, { pick: (r) => r.qty, unit: "吨" });
    const el = await cell(column, { qty: 12_345 });
    expect(el?.hasAttribute("title")).toBe(false);
    expect(el?.textContent).toBe("12,345吨");
    await view?.unmount();
    view = await mount(<div>{column.render?.(undefined, { qty: null }, 0) as ReactNode}</div>);
    expect(view.host.querySelector('[data-part="quantity-cell"]')).toBeNull();
    expect(view.host.querySelector('[data-part="cell-empty"]')).not.toBeNull();
  });

  it("primary=readable 与 totalPrimary 缺省跟随 primary;aggregateValue 仍是精确值", async () => {
    const column = quantityColumn<Row>(BASE, {
      pick: (r) => r.qty,
      unit: "kg",
      weight: "kg",
      decimals: 2,
      primary: "readable",
      readable: "below",
      totalReadable: "inline",
    });
    expect(column.aggregateValue?.({ qty: 1_234_567.89 })).toBe(1_234_567.89);
    const cellEl = await cell(column, { qty: 1_234_567.89 });
    expect(cellEl?.textContent).toBe("1,234.57吨");
    expect(view!.host.querySelector('[data-part="quantity-readable"]')?.textContent).toBe("1,234,567.89\u00a0kg");
    await view!.unmount();
    view = await mount(<div>{column.formatTotal?.("1234567.89")}</div>);
    expect(view.host.querySelector('[data-part="quantity-cell"]')?.textContent).toBe("1,234.57吨");
    expect(view.host.querySelector('[data-part="quantity-group"]')?.getAttribute("data-readable")).toBe("inline");
  });

  it("totalPrimary 可单独覆盖合计行的主显示口径", async () => {
    const override = quantityColumn<Row>(BASE, {
      pick: (r) => r.qty,
      unit: "kg",
      weight: "kg",
      primary: "readable",
      readable: "title",
      totalPrimary: "exact",
      totalReadable: "below",
    });
    view = await mount(<div>{override.formatTotal?.(12_345)}</div>);
    expect(view.host.querySelector('[data-part="quantity-cell"]')?.textContent).toBe("12,345kg");
    expect(view.host.querySelector('[data-part="quantity-readable"]')?.textContent).toBe("≈ 12.35 吨");
  });
});
