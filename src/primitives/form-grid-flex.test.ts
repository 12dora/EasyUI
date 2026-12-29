/**
 * 用户风险:跨 2 列的选择器占满一行,剩下一个字段独占下一行(如多列表单或两列对话框里);
 * 反过来,收窄不该发生在省不了行的地方(下一行 ≥ 2 个字段、整行项、没有下一行),也不该把任何格子拉长。
 */
import { describe, expect, it } from "vitest";

import { planFlexSpans, trackCount, type FlexSpanCell } from "./form-grid-flex";

const wide: FlexSpanCell = { span: 2, min: 1 };
const one: FlexSpanCell = { span: 1 };
const two: FlexSpanCell = { span: 2 };
const full: FlexSpanCell = { span: "full" };
const plan = (cells: FlexSpanCell[], columns: number) => [...planFlexSpans(cells, columns)].sort();

describe("planFlexSpans 弹性收窄规则", () => {
  it("下一行只有一个字段、收窄能把它提上来 → 收", () => {
    // 4 列:客户(2) + 1 + 1 | 业务类型(1) → 客户 1 列,业务类型并入第一行。
    expect(plan([wide, one, one, one], 4)).toEqual([0]);
  });

  it("收窄的格子会跳进更上一行的空列时不收(客户要和提上来的字段同一行)", () => {
    // 4 列:合同号 + 签订日 + 币种(空 1 列) | 客户(2) + 业务类型 + 产品 | 备注 → 客户收 1 列会挤进第一行,不收。
    expect(plan([one, one, one, wide, one, one, one], 4)).toEqual([]);
  });

  it("下一行有 ≥ 2 个字段 → 不动", () => {
    expect(plan([wide, one, one, one, one], 4)).toEqual([]);
  });

  it("没有下一行 → 不动(只收不放,行尾留空)", () => {
    expect(plan([wide, one], 4)).toEqual([]);
    expect(plan([wide], 4)).toEqual([]);
  });

  it("下一行是整行项 → 不动", () => {
    expect(plan([wide, one, one, full], 4)).toEqual([]);
  });

  it("两列栅格:客户 2 + 函件日 1 → 客户 1 + 函件日 1", () => {
    expect(plan([wide, one], 2)).toEqual([0]);
  });

  it("要腾出 2 列时收前两个可收格子(k = 2);只收 1 个不够时不会只收一半", () => {
    // 4 列:A(2) + B(2) | C(2) → A、B 各收 1 列,C 并入第一行。
    expect(plan([wide, wide, two], 4)).toEqual([0, 1]);
    // 只有一个可收格子、却要腾 2 列 → 不动。
    expect(plan([wide, two, two], 4)).toEqual([]);
  });

  it("只收最少的 k 个,按源码顺序取", () => {
    // 3 列:A(2) | B(2) + c(1):下一行有两个字段 → 不动。
    expect(plan([wide, wide, one], 3)).toEqual([]);
    // 3 列:A(2) + 1 | 1 → 收 A。
    expect(plan([wide, one, one], 3)).toEqual([0]);
    // 4 列:A(2) + B(2) | c(1) → 只收 A。
    expect(plan([wide, wide, one], 4)).toEqual([0]);
  });

  it("没有声明下限的 2 列格子不收", () => {
    expect(plan([two, one, one, one], 4)).toEqual([]);
  });

  it("收完从下一行接着看", () => {
    // 4 列:[A(2) 1 1] [1] [整行] [B(2) 1 1] [1] → 两处都收。
    expect(plan([wide, one, one, one, full, wide, one, one, one], 4)).toEqual([0, 5]);
    // 没有整行隔开时按真实分行:[A(2) 1 1] [1 B(2) 1] [1] → 第一行的下一行有 3 个字段不动,第二行收 B。
    expect(plan([wide, one, one, one, wide, one, one], 4)).toEqual([4]);
  });

  it("单列栅格(< 30rem)什么也不做", () => {
    expect(plan([wide, one], 1)).toEqual([]);
    expect(plan([wide, one], 0)).toEqual([]);
  });
});

describe("trackCount", () => {
  it("解析后的像素列表按轨道计;线名不算;repeat(n) 按 n;auto-fill / none 读不出为 0", () => {
    expect(trackCount("200px 200px 200px 200px")).toBe(4);
    expect(trackCount("[a] 180.5px [b] 180.5px")).toBe(2);
    expect(trackCount("repeat(3, minmax(0px, 1fr))")).toBe(3);
    expect(trackCount("repeat(auto-fill, minmax(12rem, 1fr))")).toBe(0);
    expect(trackCount("none")).toBe(0);
    expect(trackCount("")).toBe(0);
  });
});
