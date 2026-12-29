/**
 * 用户风险:设置页带导航时,SettingsGroup 右栏只剩 ≈ 27.7rem 内容宽 < 30rem,卡片里的 FormGrid / ToggleGrid
 * 掉进手机单列 —— 宽屏上一列一个字段。jsdom 不排版,这里按模板与分组的真实类名 / 常量把几何算一遍:
 * 工作区从 ws-lg 到 120rem、有无导航、md / lg 两档,右栏卡片的内容宽都 ≥ 30rem 且放得下 ≥ 2 列表单(列最小 12rem)。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  BREAKPOINTS_REM,
  FORM_COLUMN_MIN_REM,
  SETTINGS_GROUP_CONTENT_MIN_REM,
  SETTINGS_GROUP_GAP_REM,
  SETTINGS_GROUP_HEADING_MIN_REM,
} from "../breakpoints";
import { SETTINGS_NAV_GAP_REM, SETTINGS_NAV_REM, SETTINGS_WIDTH_REM, settingsWidthClass, type SettingsCappedWidth } from "./settings-page-template";

/** lg 卡片内边距(p-5)两侧 + 1px 边框两侧。 */
const CARD_CHROME_REM = 2 * 1.25 + 2 / 16;
/** 缺省「行距」下的表单栅格间距 G(--ui-gap-md 16px)。 */
const GAP_REM = 1;

/** 左 minmax(12rem,1fr) + 右 minmax(33rem,2fr) 在给定宽度里的右栏宽(CSS grid 的 fr 解法)。 */
function rightColumn(groupRem: number): number {
  if (groupRem < BREAKPOINTS_REM.settingsGroupTwoColumns) return groupRem;
  const free = groupRem - SETTINGS_GROUP_GAP_REM;
  const share = free / 3;
  if (2 * share < SETTINGS_GROUP_CONTENT_MIN_REM) return SETTINGS_GROUP_CONTENT_MIN_REM;
  if (share < SETTINGS_GROUP_HEADING_MIN_REM) return free - SETTINGS_GROUP_HEADING_MIN_REM;
  return 2 * share;
}

function maxRem(maxWidth: SettingsCappedWidth, withNav: boolean): number {
  return SETTINGS_WIDTH_REM[maxWidth] + (withNav ? SETTINGS_NAV_REM + SETTINGS_NAV_GAP_REM : 0);
}

/** 工作区宽 → 分组栏宽:导航 ws-xl 起才出现。 */
function groupWidth(workspaceRem: number, maxWidth: SettingsCappedWidth, withNav: boolean): number {
  const navShown = withNav && workspaceRem >= BREAKPOINTS_REM.workspace.xl;
  const template = Math.min(workspaceRem, maxRem(maxWidth, navShown));
  return navShown ? template - SETTINGS_NAV_REM - SETTINGS_NAV_GAP_REM : template;
}

function columns(contentRem: number): number {
  return Math.floor((contentRem + GAP_REM) / (FORM_COLUMN_MIN_REM + GAP_REM));
}

describe("设置页几何(导航 + SettingsGroup + 卡片里的 FormGrid)", () => {
  const widths = Array.from({ length: (120 - BREAKPOINTS_REM.workspace.lg) * 2 + 1 }, (_, i) => BREAKPOINTS_REM.workspace.lg + i / 2);

  for (const maxWidth of ["md", "lg"] as const) {
    for (const withNav of [false, true]) {
      it(`maxWidth=${maxWidth}${withNav ? " + 导航" : ""}:右栏卡片内容 ≥ 30rem、≥ 2 列`, () => {
        for (const workspace of widths) {
          const content = rightColumn(groupWidth(workspace, maxWidth, withNav)) - CARD_CHROME_REM;
          expect(content, `workspace ${workspace}rem`).toBeGreaterThanOrEqual(BREAKPOINTS_REM.workspace.sm);
          expect(columns(content), `workspace ${workspace}rem`).toBeGreaterThanOrEqual(2);
        }
      });
    }
  }

  it("ws-xl 起有导航(lg):分组左右并排,右栏 ≥ 2 列", () => {
    const group = groupWidth(BREAKPOINTS_REM.workspace["2xl"] + 10, "lg", true);
    expect(group).toBe(SETTINGS_WIDTH_REM.lg);
    expect(group).toBeGreaterThanOrEqual(BREAKPOINTS_REM.settingsGroupTwoColumns);
    expect(columns(rightColumn(group) - CARD_CHROME_REM)).toBeGreaterThanOrEqual(2);
  });

  it("有导航时限宽 = 分组栏宽 + 导航 + 间距(类名里的数值与常量一致)", () => {
    for (const maxWidth of ["md", "lg"] as const) {
      const value = /ws-xl:max-w-\[([\d.]+)rem\]/.exec(settingsWidthClass(maxWidth, true))?.[1];
      expect(Number(value)).toBe(maxRem(maxWidth, true));
      expect(settingsWidthClass(maxWidth, false)).not.toContain("ws-xl:");
    }
  });

  it("maxWidth=full 不限宽也不居中", () => {
    for (const withNav of [false, true]) expect(settingsWidthClass("full", withNav)).toBe("w-full");
  });

  it("SettingsGroup 的两栏类取自同一组常量", () => {
    const source = readFileSync(join(__dirname, "settings-group.tsx"), "utf8");
    const columns =
      `@min-[${BREAKPOINTS_REM.settingsGroupTwoColumns}rem]/settings-group:` +
      `grid-cols-[minmax(${SETTINGS_GROUP_HEADING_MIN_REM}rem,1fr)_minmax(${SETTINGS_GROUP_CONTENT_MIN_REM}rem,2fr)]`;
    expect(source).toContain(columns);
    expect(source).toContain(`gap-x-${SETTINGS_GROUP_GAP_REM * 4}`);
  });
});
