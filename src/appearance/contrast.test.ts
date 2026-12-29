/**
 * 用户风险:每个预设 × 明暗 × 主色组合都会真的被用户选到。任何一个组合里文字对比度不够,
 * 那一套就有看不清的字段标签 / 错误提示 / 链接。这里按 WCAG 2.x 对全矩阵逐项计算。
 *
 * 规则(与 DESIGN-SPEC 1.1 一致):
 * - `--ink` / `--ink-soft` / `--ink-faint` 在 paper、paper-deep、paper-subtle 上 ≥ 4.5:1(弱文字也承载信息,没有 3:1 大字例外)。
 * - 所有 `-ink` 文字令牌(及兼作文字的 `--bond`)在 paper / paper-deep 上 ≥ 4.5:1;在自身 8% / 12% 透明色洗(叠在 paper 上)
 *   ≥ 4.5:1;成功 / 警告 / 危险文字在各自的实色浅底(`-soft`)上 ≥ 4.5:1。
 *   透明色洗叠在灰画布(paper-deep)上不在保证范围:定稿的语义文字色在那里只有 4.3–4.5:1,
 *   所以落在画布上的提示条 / 徽标必须用实色 `-soft` 浅底(见 DESIGN-SPEC 1.1)。
 * - 链接色 `--amber` 在 paper / paper-deep 上 ≥ 4.5:1;作焦点环对 paper ≥ 3:1;信息浅底上的正文 ≥ 4.5:1。
 * - 选中行 `--row-selected` 上的 `--ink-soft` / `--ink-faint` ≥ 4.5:1;`--ink` 在 `--action-soft` / `--amber-soft` 上 ≥ 4.5:1。
 *   (`--ink-faint` 在更浓的 `--action-soft` 上深色只有约 3.5:1 —— 所以选中行不用 action-soft。)
 * - 操作色族:`--on-action` 在 `--action` / `--action-hover` 上 ≥ 4.5:1;`--action-ink` 在 `--action-soft` 与 paper 上
 *   ≥ 4.5:1;`--action` 作为非文字控件(开关、勾选框)对 paper ≥ 3:1。
 *
 * - 次级按钮:`--secondary-ink` 文字在 `--secondary-fill` / `--secondary-fill-hover` 上 ≥ 4.5:1。
 * - 导航选中:`--nav-active`(指示条 / 文字 / 图标)在 `--nav-active-soft` 与 paper 上 ≥ 4.5:1。
 * - 反馈(0.34):Toast / 错误圆标的状态图标(成功 `--evergreen`、错误 `--signal`、警告 `--status-pending-ink`、信息 `--amber`)
 *   对 paper ≥ 3:1(1.4.11 图形);InlineNotice 的图标 + 左色条 + 文字走各自 `-ink` 档,在自身实色浅底上 ≥ 4.5:1
 *   (信息 = `--amber` 在 `--amber-soft` 上)。警告填充 `--status-pending` 对白底只有 2.46:1,不能当图标色。
 * - `--status-draft` 只做圆点 / 轨道:对 paper / paper-deep ≥ 3:1(非文字),从不承载文字。
 * - 深色层级:卡片 `--paper` 对画布 `--paper-deep` 的明度比 ≥ 1.2:1(原 1.08:1,卡片融进画布)。
 *
 * 目前没有任何 3:1 大字例外;若将来需要,必须在下面 EXCEPTIONS 里写明令牌、组合与理由。
 */
import { describe, expect, it } from "vitest";

import { contrastRatio, mixHex } from "./color-math";
import { resolvePalette } from "./palette";
import type { Palette, PaletteToken } from "./palette-types";
import { ACCENT_IDS, THEME_IDS, type AccentId, type ResolvedColorScheme } from "./types";

const EXCEPTIONS: Readonly<Record<string, string>> = {};

const TEXT_ON_SURFACE: PaletteToken[] = ["ink", "inkSoft", "inkFaint"];
/** `-ink` 文字令牌 → 它所在色洗的填充令牌。 */
const INK_ON_WASH: [PaletteToken, PaletteToken][] = [
  ["signalInk", "signal"],
  ["evergreenInk", "evergreen"],
  ["plumInk", "plum"],
  ["statusPendingInk", "statusPending"],
  ["bond", "bond"],
];
const SURFACES: PaletteToken[] = ["paper", "paperDeep"];
/** 文字令牌 → 实色浅底令牌。 */
const INK_ON_SOFT: [PaletteToken, PaletteToken][] = [
  ["signalInk", "signalSoft"],
  ["evergreenInk", "evergreenSoft"],
  ["statusPendingInk", "statusPendingSoft"],
];
const TEXT_SURFACES: PaletteToken[] = ["paper", "paperDeep", "paperSubtle"];

type Check = [label: string, ratio: number, min: number];

function surfaceChecks(p: Palette): Check[] {
  const checks: Check[] = [];
  for (const bg of TEXT_SURFACES) {
    for (const t of TEXT_ON_SURFACE) checks.push([`${t} on ${bg}`, contrastRatio(p[t], p[bg]), 4.5]);
  }
  for (const [t, fill] of INK_ON_WASH) {
    for (const bg of SURFACES) checks.push([`${t} on ${bg}`, contrastRatio(p[t], p[bg]), 4.5]);
    for (const alpha of [0.08, 0.12]) checks.push([`${t} on ${fill}@${alpha} over paper`, contrastRatio(p[t], mixHex(p[fill], p.paper, alpha)), 4.5]);
  }
  for (const [t, soft] of INK_ON_SOFT) checks.push([`${t} on ${soft}`, contrastRatio(p[t], p[soft]), 4.5]);
  checks.push(["inkSoft on paperSoft", contrastRatio(p.inkSoft, p.paperSoft), 4.5]);
  return checks;
}

/** 反馈组件的图标 / 色条与草稿点、深色层级对比度检查组合。 */
const FEEDBACK_ICON_ON_PAPER: PaletteToken[] = ["evergreen", "signal", "statusPendingInk", "amber"];

function feedbackChecks(p: Palette, scheme: ResolvedColorScheme): Check[] {
  const checks: Check[] = FEEDBACK_ICON_ON_PAPER.map((t): Check => [`toast icon ${t} on paper`, contrastRatio(p[t], p.paper), 3]);
  checks.push(["notice info amber on amberSoft", contrastRatio(p.amber, p.amberSoft), 4.5]);
  for (const bg of SURFACES) checks.push([`statusDraft (non-text) on ${bg}`, contrastRatio(p.statusDraft, p[bg]), 3]);
  if (scheme === "dark") checks.push(["dark paper vs paperDeep layering", contrastRatio(p.paper, p.paperDeep), 1.2]);
  return checks;
}

function accentChecks(p: Palette): Check[] {
  const checks: Check[] = [];
  for (const bg of SURFACES) checks.push([`amber link on ${bg}`, contrastRatio(p.amber, p[bg]), 4.5]);
  checks.push(["amber focus ring vs paper", contrastRatio(p.amber, p.paper), 3]);
  checks.push(["ink on amberSoft (info wash)", contrastRatio(p.ink, p.amberSoft), 4.5]);
  for (const fill of ["action", "actionHover", "inkActive"] as const) checks.push([`onAction on ${fill}`, contrastRatio(p.onAction, p[fill]), 4.5]);
  checks.push(["actionInk on actionSoft", contrastRatio(p.actionInk, p.actionSoft), 4.5]);
  checks.push(["actionInk on paper", contrastRatio(p.actionInk, p.paper), 4.5]);
  checks.push(["action control vs paper", contrastRatio(p.action, p.paper), 3]);
  // 选中行:行内的次要 / 弱文字在 `--row-selected` 上仍过 AA;正文在选中浅底与信息浅底上过 AA。
  checks.push(["inkSoft on rowSelected", contrastRatio(p.inkSoft, p.rowSelected), 4.5]);
  checks.push(["inkFaint on rowSelected", contrastRatio(p.inkFaint, p.rowSelected), 4.5]);
  checks.push(["ink on actionSoft", contrastRatio(p.ink, p.actionSoft), 4.5]);
  checks.push(["navActive on navActiveSoft", contrastRatio(p.navActive, p.navActiveSoft), 4.5]);
  checks.push(["navActive on paper", contrastRatio(p.navActive, p.paper), 4.5]);
  checks.push(["ink on navActiveSoft", contrastRatio(p.ink, p.navActiveSoft), 4.5]);
  // 次级按钮:链接色文字在静止 / 悬停浅底上都过 AA。
  checks.push(["secondaryInk on secondaryFill", contrastRatio(p.secondaryInk, p.secondaryFill), 4.5]);
  checks.push(["secondaryInk on secondaryFillHover", contrastRatio(p.secondaryInk, p.secondaryFillHover), 4.5]);
  return checks;
}

function failures(label: string, checks: Check[]): string[] {
  return checks
    .filter(([name, ratio, min]) => ratio < min && !(`${label} ${name}` in EXCEPTIONS))
    .map(([name, ratio, min]) => `${label} ${name}: ${ratio.toFixed(2)} < ${min}`);
}

describe("WCAG AA 全矩阵", () => {
  const schemes: ResolvedColorScheme[] = ["light", "dark"];
  const accents: (AccentId | null)[] = [null, ...ACCENT_IDS];

  for (const theme of THEME_IDS) {
    for (const scheme of schemes) {
      it(`${theme} / ${scheme}:文字与 -ink 令牌`, () => {
        expect(failures(`${theme}/${scheme}`, surfaceChecks(resolvePalette(theme, scheme, null)))).toEqual([]);
      });

      it(`${theme} / ${scheme}:反馈图标 / 提示条 / 草稿点 / 深色层级`, () => {
        const all = accents.flatMap((accent) => failures(`${theme}/${scheme}/${accent ?? "preset"}`, feedbackChecks(resolvePalette(theme, scheme, accent), scheme)));
        expect(all).toEqual([]);
      });

      it(`${theme} / ${scheme}:每个主色的链接 / 焦点环 / 操作色族`, () => {
        const all = accents.flatMap((accent) => failures(`${theme}/${scheme}/${accent ?? "preset"}`, accentChecks(resolvePalette(theme, scheme, accent))));
        expect(all).toEqual([]);
      });
    }
  }

  it("计算本身可信:已知值", () => {
    expect(contrastRatio("#0F172A", "#FFFFFF")).toBeCloseTo(17.85, 1);
    expect(contrastRatio("#64748B", "#F8FAFC")).toBeCloseTo(4.55, 1);
    expect(mixHex("#000000", "#FFFFFF", 0.5)).toBe("#808080");
  });

  it("历史低对比度组合确实失败(换回旧值即回归):警告填充当图标 2.46、旧草稿 2.16、旧深色层级 1.08", () => {
    expect(contrastRatio("#E8920C", "#FFFFFF")).toBeLessThan(3);
    expect(contrastRatio("#A9B1BC", "#FFFFFF")).toBeLessThan(3);
    expect(contrastRatio("#1C1D21", "#141518")).toBeLessThan(1.2);
  });
});
