/**
 * 用户风险:明细表里短名字的产品列占了大半行,长型号的下拉被 124px 截断;宽度来回跳(选中、打开下拉时列宽变)。
 * 钉住 `fit` / `grow` 的纯计算:上下限夹取、按权重分余量、放不下时停在基础宽、收窄的迟滞与焦点保护、都没写时不走这里。
 */
import { describe, expect, it } from "vitest";

import { fixedWidthOfKind, minWidthOfKind } from "../value-kind";
import { FIT_MAX_WIDTH, FIT_SHRINK_HYSTERESIS, fitWidthOf, growOf, isWeighted, settleFitWidths, weightedSizesOf } from "./editable-table-fit";
import { headerMinWidthOf } from "./node-text";
import type { EditableColumn } from "./editable-table-types";

type Row = Record<string, unknown>;

const PICKER_MIN = minWidthOfKind("picker") ?? 0;
const TEXT_MIN = minWidthOfKind("text") ?? 0;
const SELECT_WIDTH = fixedWidthOfKind("select") ?? 0;
const QTY_WIDTH = fixedWidthOfKind("quantity") ?? 0;

const PRODUCT: EditableColumn<Row> = { key: "product", title: "产品", kind: "picker" };
const MODEL: EditableColumn<Row> = { key: "model", title: "对外型号", kind: "select", fit: true };
const QTY: EditableColumn<Row> = { key: "qty", title: "数量", kind: "quantity" };
const REMARK: EditableColumn<Row> = { key: "remark", title: "备注", kind: "text", grow: 2 };

describe("fitWidthOf — 上下限", () => {
  it("没量到取下限;量到的夹在 [下限, 上限],定宽类型以定宽为下限", () => {
    expect(fitWidthOf(MODEL, undefined)).toBe(SELECT_WIDTH);
    expect(fitWidthOf(MODEL, 60)).toBe(SELECT_WIDTH);
    expect(fitWidthOf(MODEL, 210.2)).toBe(211);
    expect(fitWidthOf(MODEL, 900)).toBe(FIT_MAX_WIDTH);
  });

  it("`fit.min` / `fit.max` 覆盖缺省;表头所需永远是下限", () => {
    const column: EditableColumn<Row> = { ...MODEL, fit: { min: 80, max: 200 } };
    expect(fitWidthOf(column, 60)).toBe(80);
    expect(fitWidthOf(column, 260)).toBe(200);
    const header: EditableColumn<Row> = { key: "h", title: "很长很长很长很长很长的表头标题", fit: { min: 40 } };
    expect(fitWidthOf(header, 10)).toBe(headerMinWidthOf(header));
  });
});

describe("growOf / isWeighted", () => {
  it("缺省权重:弹性类型 1、定宽类型 0、显式 width 0", () => {
    expect(growOf(PRODUCT)).toBe(1);
    expect(growOf(MODEL)).toBe(0);
    expect(growOf(QTY)).toBe(0);
    expect(growOf(REMARK)).toBe(2);
    expect(growOf({ ...REMARK, width: 200 })).toBe(0);
  });

  it("任一列写了 fit 或 grow 才按权重;显式 width 的 fit 不算", () => {
    expect(isWeighted([PRODUCT, QTY])).toBe(false);
    expect(isWeighted([PRODUCT, { ...MODEL, width: 180 }])).toBe(false);
    expect(isWeighted([PRODUCT, MODEL])).toBe(true);
    expect(isWeighted([PRODUCT, REMARK])).toBe(true);
  });
});

describe("weightedSizesOf — 按权重分余量", () => {
  const columns = [PRODUCT, MODEL, QTY, REMARK];

  it("余量按 grow 比例分;最后一个可伸展列只给下限,剩下的由它吸收", () => {
    const sizes = weightedSizesOf(columns, { model: 230 }, { available: 1000, reserved: 72 });
    const bases = PICKER_MIN + 230 + QTY_WIDTH + TEXT_MIN;
    const leftover = 1000 - 72 - 24 - bases;
    expect(sizes[0]).toEqual({ width: PICKER_MIN + Math.floor(leftover / 3), minWidth: undefined });
    expect(sizes[1]).toEqual({ width: 230, minWidth: undefined });
    expect(sizes[2]).toEqual({ width: QTY_WIDTH, minWidth: undefined });
    expect(sizes[3]).toEqual({ width: undefined, minWidth: TEXT_MIN + Math.floor((leftover * 2) / 3) });
  });

  it("grow: 0 的弹性列停在下限(或量出的宽)", () => {
    const sizes = weightedSizesOf([{ ...PRODUCT, grow: 0 }, MODEL, REMARK], {}, { available: 1000, reserved: 0 });
    expect(sizes[0]).toEqual({ width: PICKER_MIN, minWidth: undefined });
    expect(sizes[2]?.width).toBeUndefined();
  });

  it("放不下:各列停在基础宽(全是数字宽,横向滚动),宽的 fit 列不被均分挤窄", () => {
    const sizes = weightedSizesOf(columns, { model: 300 }, { available: 500, reserved: 72 });
    expect(sizes.map((size) => size.width)).toEqual([PICKER_MIN, 300, QTY_WIDTH, TEXT_MIN]);
  });

  it("容器还没量到:可伸展列按其中最大的下限预留,其余数字宽", () => {
    const sizes = weightedSizesOf([PRODUCT, MODEL, REMARK], {}, { available: 0, reserved: 0 });
    expect(sizes).toEqual([
      { width: undefined, minWidth: Math.max(PICKER_MIN, TEXT_MIN) },
      { width: SELECT_WIDTH, minWidth: undefined },
      { width: undefined, minWidth: Math.max(PICKER_MIN, TEXT_MIN) },
    ]);
  });

  it("显式 width 优先:不量、不伸展", () => {
    const sizes = weightedSizesOf([{ ...MODEL, width: 150 }, REMARK], { model: 300 }, { available: 800, reserved: 0 });
    expect(sizes[0]).toEqual({ width: 150, minWidth: undefined });
  });
});

describe("settleFitWidths — 不来回跳", () => {
  it("变宽立即跟上;小幅变窄不收;大幅变窄收窄;焦点在这一列时不收窄", () => {
    const current = { model: 200 };
    expect(settleFitWidths(current, { model: 240 }, null)).toEqual({ model: 240 });
    expect(settleFitWidths(current, { model: 200 - FIT_SHRINK_HYSTERESIS }, null)).toBe(current);
    expect(settleFitWidths(current, { model: 150 }, null)).toEqual({ model: 150 });
    expect(settleFitWidths(current, { model: 150 }, "model")).toBe(current);
  });

  it("没有变化时返回同一个对象(不重渲染)", () => {
    const current = { a: 100, b: 120 };
    expect(settleFitWidths(current, { a: 100, b: 120 }, null)).toBe(current);
    expect(settleFitWidths(current, { a: 100 }, null)).toEqual({ a: 100 });
  });
});
