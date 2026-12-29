// @vitest-environment happy-dom
/**
 * 用户风险:金额列 zero="fallback" 用二进制舍入判断是否为 0,把显示得出来的极小金额(5e-7 六位小数 = 0.000001)藏成占位。
 * 判断与显示走同一套十进制舍入。其余列预设用例见 column-presets.behavior.test.tsx。
 */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { moneyColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  amount?: number | string | null;
}

const BASE: MobileColumn<Row> = { title: "col", dataIndex: "x" };
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function show(column: MobileColumn<Row>, row: Row): Promise<HTMLElement> {
  const content = column.render?.(undefined, row, 0) as ReactNode;
  view = await mount(<div data-part="probe">{content}</div>);
  return view.host.firstElementChild as HTMLElement;
}

describe("moneyColumn zero=fallback 的零判断", () => {
  const column = moneyColumn<Row>(BASE, { pick: (r) => r.amount, zero: "fallback", decimals: 6 });

  it("5e-7 六位小数显示 0.000001,不当 0 藏掉", async () => {
    expect((await show(column, { amount: 5e-7 })).textContent).toBe("0.000001");
  });

  it("4e-7 六位小数舍入为 0,显示占位", async () => {
    expect((await show(column, { amount: 4e-7 })).textContent).toBe("—");
  });
});
