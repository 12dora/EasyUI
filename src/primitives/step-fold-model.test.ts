/**
 * 用户风险:长流程链里当前 / 受阻步被折掉看不到;折叠顺序与 owner 规则不一致(先折最早完成的,再折远处未开始的);
 * 侧滑窄档 / 手机 / 宽容器可见步数错档;按车明细里在办的车没列出来。
 */
import { describe, expect, it } from "vitest";

import { BREAKPOINTS_REM, remToPx, STEPS_FOLD_WIDE_REM, VIEWPORT_SM_REM } from "../breakpoints";
import { foldSteps, pickStepParts, STEP_FOLD_BUDGET, stepFoldBudget, stepStateWithParts, type StepFoldInput, type StepFoldState } from "./step-fold-model";

function chain(states: StepFoldState[]): StepFoldInput[] {
  return states.map((state, i) => ({ key: `s${i + 1}`, state }));
}

/** 段落写成紧凑串:步骤 = key,折叠段 = [group:key,key]。 */
function shape(items: StepFoldInput[], budget: number): string[] {
  return foldSteps(items, budget).segments.map((segment) =>
    segment.kind === "step" ? segment.item.key : `[${segment.group}:${segment.items.map((item) => item.key).join(",")}]`,
  );
}

const D = "done" as const;
const C = "current" as const;
const B = "blocked" as const;
const U = "upcoming" as const;

describe("foldSteps", () => {
  it("总步数 ≤ 预算 + 1 时不折", () => {
    const items = chain([D, D, C, C, U, U]);
    const result = foldSteps(items, 5);
    expect(result.foldedCount).toBe(0);
    expect(result.segments.every((segment) => segment.kind === "step")).toBe(true);
    expect(result.activeCount).toBe(2);
  });

  it("12 步链、第 7 步受阻第 8 步在办、预算 5:先折最早完成的,再折远处未开始的", () => {
    const items = chain([D, D, D, D, D, D, B, C, U, U, U, U]);
    expect(shape(items, 5)).toEqual(["[done:s1,s2,s3,s4,s5]", "s6", "s7", "s8", "s9", "s10", "[upcoming:s11,s12]"]);
    const result = foldSteps(items, 5);
    expect(result.total).toBe(12);
    expect(result.foldedCount).toBe(7);
    expect(result.activeCount).toBe(2);
  });

  it("预算 3:当前 + 下一步 + 最后完成", () => {
    const items = chain([D, D, D, D, C, U, U, U]);
    expect(shape(items, 3)).toEqual(["[done:s1,s2,s3]", "s4", "s5", "s6", "[upcoming:s7,s8]"]);
  });

  it("在办步骤多于预算时一个都不折,其余全折", () => {
    const items = chain([D, D, C, C, B, C, U, U]);
    expect(shape(items, 3)).toEqual(["[done:s1,s2]", "s3", "s4", "s5", "s6", "[upcoming:s7,s8]"]);
  });

  it("只有一步的段直接显示该步(不为它占一行折叠行)", () => {
    const items = chain([D, D, C, U, U, U, U]);
    // 预算 4:保留 s3(当前)、s4(下一步)、s2(最后完成)、s5(近处未开始);s1 单独一段 → 直接显示。
    expect(shape(items, 4)).toEqual(["s1", "s2", "s3", "s4", "s5", "[upcoming:s6,s7]"]);
  });

  it("并行在办之间夹着的已完成就地成段;混合段标 mixed", () => {
    const items = chain([D, D, D, C, D, D, U, C, U, U, U]);
    expect(shape(items, 2)).toEqual(["[done:s1,s2,s3]", "s4", "[mixed:s5,s6,s7]", "s8", "[upcoming:s9,s10,s11]"]);
  });

  it("skipped 不显示也不计数;Infinity = 全部显示", () => {
    const items = chain([D, "skipped", D, C, U]);
    const result = foldSteps(items, Infinity);
    expect(result.total).toBe(4);
    expect(result.segments.map((segment) => (segment.kind === "step" ? segment.index : -1))).toEqual([0, 1, 2, 3]);
  });

  it("没有在办步骤时下一步 = 第一个未开始;缺省状态按 upcoming", () => {
    const items: StepFoldInput[] = [...chain([D, D, D, D, D]), { key: "s6" }, { key: "s7" }, { key: "s8" }];
    expect(shape(items, 3)).toEqual(["[done:s1,s2,s3,s4]", "s5", "s6", "s7", "s8"]);
  });

  it("下一步 = 第一个在办之后的第一个未开始,不是最后一个在办之后", () => {
    const items = chain([D, C, U, C, U, U, U, U]);
    expect(shape(items, 4)).toEqual(["s1", "s2", "s3", "s4", "[upcoming:s5,s6,s7,s8]"]);
  });

  it.each([
    ["全部完成", [D, D, D, D, D, D, D, D], 5, ["[done:s1,s2,s3]", "s4", "s5", "s6", "s7", "s8"]],
    ["一步都没完成", [C, U, U, U, U, U, U, U], 5, ["s1", "s2", "s3", "s4", "s5", "[upcoming:s6,s7,s8]"]],
    ["第一步受阻", [B, U, U, U, U, U, U, U], 5, ["s1", "s2", "s3", "s4", "s5", "[upcoming:s6,s7,s8]"]],
    ["最后一步受阻", [D, D, D, D, D, D, D, B], 5, ["[done:s1,s2,s3]", "s4", "s5", "s6", "s7", "s8"]],
    ["总数 = 预算 + 2、被折的两步不相邻 → 不折", [D, D, C, U, U, U, U], 5, ["s1", "s2", "s3", "s4", "s5", "s6", "s7"]],
    // 手机预算 3:s2 是宿主的旁注步骤(keep),不被折;keep 不占「最后完成」「下一步」的判定。
    ["keep 的已完成步骤在预算 3 下也不折", [D, D, D, D, D, C, U, U], 3, ["s1", "s2", "[done:s3,s4,s5]", "s6", "s7", "s8"], ["s2"]],
  ] as const)("%s", (_name, states, budget, expected, kept: readonly string[] = []) => {
    const items = chain([...states]).map((item) => (kept.includes(item.key) ? { ...item, keep: true } : item));
    expect(shape(items, budget)).toEqual(expected);
    const result = foldSteps(items, budget);
    expect(result.foldedCount).toBe(expected.filter((part) => part.startsWith("[")).reduce((sum, part) => sum + part.split(",").length, 0));
  });

  it("折叠段 key 稳定为 fold:<首项 key>,indexes 与 items 对应", () => {
    const items = chain([D, D, D, D, C, U, U, U]);
    const fold = foldSteps(items, 3).segments.find((segment) => segment.kind === "fold");
    expect(fold).toMatchObject({ kind: "fold", key: "fold:s1", indexes: [0, 1, 2] });
  });
});

describe("stepFoldBudget", () => {
  it("手机 3;容器 ≤ 30rem(含边界)5;更宽 7;宽度未知按宽档", () => {
    const wide = remToPx(STEPS_FOLD_WIDE_REM, 16);
    expect(wide).toBe(480);
    expect(stepFoldBudget(400, { phone: true })).toBe(STEP_FOLD_BUDGET.phone);
    expect(stepFoldBudget(400)).toBe(5);
    expect(stepFoldBudget(wide)).toBe(5);
    expect(stepFoldBudget(wide + 1)).toBe(7);
    expect(stepFoldBudget(0)).toBe(7);
  });

  it("标量与断点表同值(一处定义)", () => {
    expect(BREAKPOINTS_REM.stepsFoldWide).toBe(STEPS_FOLD_WIDE_REM);
    expect(BREAKPOINTS_REM.viewport.sm).toBe(VIEWPORT_SM_REM);
  });

  it("按根字号换算:根字号 20px 时 500px 仍是窄档", () => {
    expect(stepFoldBudget(500, { rootFontPx: 20 })).toBe(5);
    expect(stepFoldBudget(500, { rootFontPx: 16 })).toBe(7);
  });
});

describe("步骤明细", () => {
  it("有受阻的明细时步骤标成受阻,否则沿用步骤状态", () => {
    expect(stepStateWithParts("current", [{ key: "a", state: "done" }, { key: "b", state: "blocked" }])).toBe("blocked");
    expect(stepStateWithParts("current", [{ key: "a", state: "done" }])).toBe("current");
    expect(stepStateWithParts(undefined)).toBe("upcoming");
  });

  it("至多列 3 项:先在办 / 受阻,再最近完成,再未开始", () => {
    const parts = [
      { key: "t1", state: "done" as const },
      { key: "t2", state: "done" as const },
      { key: "t3", state: "upcoming" as const },
      { key: "t4", state: "current" as const },
      { key: "t5", state: "blocked" as const },
    ];
    const { shown, hidden } = pickStepParts(parts);
    expect(shown.map((part) => part.key)).toEqual(["t4", "t5", "t2"]);
    expect(hidden).toBe(2);
  });
});
