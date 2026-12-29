/**
 * 用户风险:指标格(当前点 + 数字 + 单位 + 最优勾)比列宽宽,右对齐向左溢出被裁,读到的是残缺数字(「,200」)。
 */
import { describe, expect, it } from "vitest";

import { metricColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";

interface Row {
  v?: number | string | null;
  best?: boolean;
  src?: string;
}

const BASE: MobileColumn<Row> = { title: "col", key: "m" };

describe("fitRows(按内容定宽)", () => {
  const FULL = { pick: (r: Row) => r.v, format: "integer" as const, unit: "字/秒", best: (r: Row) => Boolean(r.best), current: (r: Row) => r.src === "cur", width: 96 };
  const WIDEST: Row = { v: 10251, best: true, src: "cur" };

  it("未传 fitRows 时宽度不变(只按表头)", () => {
    expect(metricColumn<Row>(BASE, FULL).width).toBe(96);
  });

  it("当前点 + 数字 + 单位 + 最优勾放得下:显式 96 被抬到内容宽(点 6 + 数字 49 + 单位 33 + 勾 14 + 3 个缝 12 + 内边距 24 = 138 → 140)", () => {
    const width = metricColumn<Row>(BASE, { ...FULL, fitRows: [{ v: 3200 }, WIDEST] }).width as number;
    expect(width).toBeGreaterThanOrEqual(138);
    expect(width % 4).toBe(0);
    expect(width).toBe(140);
  });

  it("只升不降:内容比显式宽度窄时保持原宽;空行集不改宽度", () => {
    expect(metricColumn<Row>(BASE, { pick: (r) => r.v, format: "integer", width: 200, fitRows: [WIDEST] }).width).toBe(200);
    expect(metricColumn<Row>(BASE, { ...FULL, fitRows: [] }).width).toBe(96);
    expect(metricColumn<Row>(BASE, { ...FULL, fitRows: [{ v: null }, {}] }).width).toBe(96);
  });

  it("只数当前行真正画出的部分:同一数字没有当前点 / 勾 / 单位时窄得多", () => {
    const plain = metricColumn<Row>(BASE, { pick: (r) => r.v, format: "integer", width: 40, fitRows: [WIDEST] }).width as number;
    expect(plain).toBe(76);
  });

  it("开了细条时不小于细条轨道(64)+ 内边距,同列的条一样长", () => {
    expect(metricColumn<Row>(BASE, { pick: (r) => r.v, format: "integer", width: 40, bar: { max: 5000 }, fitRows: [{ v: 5 }] }).width).toBe(88);
  });

  it("单位可以是按行取的函数;表头需求仍然生效", () => {
    const unit = (r: Row) => (r.src === "cur" ? "字/秒" : undefined);
    const column = metricColumn<Row>({ title: "一个很长很长的表头标题", key: "m" }, { pick: (r) => r.v, format: "integer", unit, width: 40, fitRows: [WIDEST] });
    expect(column.width as number).toBeGreaterThanOrEqual(11 * 14);
  });
});
