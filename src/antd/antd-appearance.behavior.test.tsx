// @vitest-environment happy-dom
/**
 * 用户风险:切到深色 / 换主题后,antd 表格、输入框、弹窗还停在浅色缺省(EasyAntdConfig 只用静态 token);
 * 嵌套的 ConfigProvider 把浅色 hex 写死,权限表 / 本地账号页在深色下仍是白底黑字;
 * 吸顶表头在灰色工作区上画成一条白带。
 */
import { readFileSync } from "node:fs";
import { Table } from "antd";
import { afterEach, describe, expect, it } from "vitest";

import { AppearanceProvider } from "../appearance/appearance-provider";
import type { SiteAppearanceSettings } from "../appearance/types";
import { HairlineGrid } from "../enterprise/hairline-grid";
import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card } from "../primitives/card";
import { COLOR, appearanceTokens, withAlpha } from "../tokens";
import { EasyAntdProvider } from ".";
import {
  EASY_APPEARANCE_RADIUS,
  actionFamilyOf,
  createEasyAntdAppearanceComponents,
  createEasyAntdAppearanceToken,
} from "./appearance-token";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const name of ["data-theme", "data-color-scheme", "data-accent"]) document.documentElement.removeAttribute(name);
});

const LIGHT: SiteAppearanceSettings = { theme: "navy", accent: null, colorScheme: "light", locked: false };
const DARK: SiteAppearanceSettings = { ...LIGHT, colorScheme: "dark" };

const EMPTY_TABLE = <Table dataSource={[]} columns={[{ title: "Name", dataIndex: "name", key: "name" }]} rowKey="id" />;

function headText(): string {
  return (document.head.textContent ?? "").toLowerCase();
}

/** antd cssVar 输出里是否有 `--ant-<name>:<value>`(大小写不敏感)。 */
function hasAntdVar(name: string, value: string | number): boolean {
  return headText().includes(`--ant-${name}:${String(value).toLowerCase()}`);
}

function withSite(site: SiteAppearanceSettings, children = EMPTY_TABLE) {
  return (
    <AppearanceProvider site={site}>
      <EasyAntdProvider locale="en">{children}</EasyAntdProvider>
    </AppearanceProvider>
  );
}

describe("EasyAntdConfig follows the appearance", () => {
  it("builds the antd token from the resolved appearance and rebuilds it on a scheme change", async () => {
    const light = appearanceTokens("navy", "light", null);
    const dark = appearanceTokens("navy", "dark", null);
    view = await mount(withSite(LIGHT));
    expect(hasAntdVar("color-bg-container", light.color.paper)).toBe(true);
    expect(hasAntdVar("color-primary", actionFamilyOf(light).base)).toBe(true);

    await view.rerender(withSite(DARK));
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("dark");
    expect(hasAntdVar("color-bg-container", dark.color.paper)).toBe(true);
    expect(hasAntdVar("color-bg-layout", dark.color.paperDeep)).toBe(true);
    expect(hasAntdVar("color-text", dark.color.ink)).toBe(true);
    expect(hasAntdVar("color-primary", actionFamilyOf(dark).base)).toBe(true);
    // 深色叠 darkAlgorithm:派生的主色描边不再是默认算法推出的近白色 #f0f6ff。
    expect(hasAntdVar("color-primary-border", "#f0f6ff")).toBe(false);
  });

  it("changes primary (action) and link (accent) colours with the theme and accent", async () => {
    view = await mount(withSite({ ...LIGHT, theme: "jade" }));
    const jade = appearanceTokens("jade", "light", null);
    expect(hasAntdVar("color-link", jade.color.amber)).toBe(true);
    await view.rerender(withSite({ ...LIGHT, theme: "jade", accent: "rouge" }));
    const rouge = appearanceTokens("jade", "light", "rouge");
    expect(hasAntdVar("color-link", rouge.color.amber)).toBe(true);
    expect(hasAntdVar("color-primary", actionFamilyOf(rouge).base)).toBe(true);
  });

  it("defaults antd radii to the appearance radius (control 6 / surface 8) without a wrapper", async () => {
    view = await mount(withSite(LIGHT));
    expect(hasAntdVar("border-radius", `${EASY_APPEARANCE_RADIUS.control}px`)).toBe(true);
    expect(hasAntdVar("border-radius-lg", `${EASY_APPEARANCE_RADIUS.surface}px`)).toBe(true);
    expect(view.host.querySelector('[data-part="easy-radius"]')).toBeNull();
  });

  it("host token overrides still win over the appearance colours", async () => {
    view = await mount(
      <AppearanceProvider site={DARK}>
        <EasyAntdProvider locale="en" token={{ colorPrimary: "#123456" }}>{EMPTY_TABLE}</EasyAntdProvider>
      </AppearanceProvider>,
    );
    expect(hasAntdVar("color-primary", "#123456")).toBe(true);
  });

  it("without an AppearanceProvider uses the default appearance (navy, light)", async () => {
    view = await mount(<EasyAntdProvider locale="en">{EMPTY_TABLE}</EasyAntdProvider>);
    expect(hasAntdVar("color-bg-container", COLOR.paper)).toBe(true);
  });
});

describe("appearance → antd token mapping", () => {
  const light = appearanceTokens("navy", "light", null);
  const dark = appearanceTokens("corporate", "dark", null);

  it("maps text / surfaces / hairlines / status / on-action (the algorithm is chosen by EasyAntdConfig, not in the token)", () => {
    const token = createEasyAntdAppearanceToken(dark);
    const action = actionFamilyOf(dark);
    expect(token).toMatchObject({
      colorTextBase: dark.color.ink,
      colorBgBase: dark.color.paper,
      colorText: dark.color.ink,
      colorTextSecondary: dark.color.inkSoft,
      colorTextTertiary: dark.color.inkFaint,
      colorBgContainer: dark.color.paper,
      colorBgLayout: dark.color.paperDeep,
      colorBorder: dark.color.hairlineStrong,
      colorBorderSecondary: dark.color.hairline,
      colorError: dark.color.signal,
      colorErrorText: dark.color.signalInk,
      colorErrorTextHover: dark.color.signalInk,
      colorWarningText: dark.status.pendingInk,
      colorSuccessText: dark.color.evergreenInk,
      colorSuccess: dark.color.evergreen,
      colorWarning: dark.status.pending,
      colorInfo: dark.color.amber,
      colorLink: dark.color.amber,
      colorPrimary: action.base,
      controlItemBgActive: action.soft,
      colorTextLightSolid: action.on,
      colorBgMask: withAlpha(dark.overlayScrim, "0.40"),
      boxShadow: dark.shadow.raised,
      boxShadowCard: dark.shadow.card,
    });
    expect(token).not.toHaveProperty("algorithm");
  });

  it("field focus uses the link/focus colour, table rows the soft hairline, progress the action colour", () => {
    const components = createEasyAntdAppearanceComponents(light);
    expect(components.Input).toMatchObject({ activeBorderColor: light.color.amber });
    expect(components.Select).toMatchObject({ activeBorderColor: light.color.amber });
    expect(components.DatePicker).toMatchObject({ activeBorderColor: light.color.amber });
    expect(components.Table).toMatchObject({ borderColor: light.color.hairlineSoft, rowSelectedBg: light.color.rowSelected, rowSelectedHoverBg: light.color.rowSelected });
    expect(components.Progress).toMatchObject({ defaultColor: actionFamilyOf(light).base });
  });

  it("status text in Form explain / Tag uses the -ink text colours, fills stay fills", () => {
    for (const tokens of [light, dark]) {
      const components = createEasyAntdAppearanceComponents(tokens);
      const inks = { colorError: tokens.color.signalInk, colorWarning: tokens.status.pendingInk, colorSuccess: tokens.color.evergreenInk };
      expect(components.Form).toMatchObject(inks);
      expect(components.Tag).toMatchObject(inks);
      expect(createEasyAntdAppearanceToken(tokens)).toMatchObject({ colorError: tokens.color.signal, colorWarning: tokens.status.pending });
    }
  });

  it("reads the action family from the typed appearance fields (ink / soft differ in dark)", () => {
    for (const tokens of [light, dark]) {
      expect(actionFamilyOf(tokens)).toEqual({
        base: tokens.color.action,
        hover: tokens.color.actionHover,
        active: tokens.navyAction.active,
        soft: tokens.color.actionSoft,
        ink: tokens.color.actionInk,
        on: tokens.color.onAction,
      });
    }
    expect(dark.color.actionInk).not.toBe(dark.color.action);
  });
});

describe("nested antd providers inherit the appearance", () => {
  const ROWS = [{ id: "a", name: "Alpha" }];
  const grid = <HairlineGrid<{ id: string; name: string }> rowKey="id" dataSource={ROWS} empty="—" stickyHeader columns={[{ key: "name", dataIndex: "name", title: "Name" }]} />;

  it("HairlineGrid writes no light colour of its own in dark mode", async () => {
    view = await mount(withSite(DARK, grid));
    const lightInk = appearanceTokens("navy", "light", null).color.ink;
    expect(headText()).not.toContain(`--ant-color-text:${lightInk.toLowerCase()}`);
    expect(hasAntdVar("color-text", appearanceTokens("navy", "dark", null).color.ink)).toBe(true);
  });

  it("HairlineGrid's pinned header matches its surface: workspace → paper-deep, Card → paper", async () => {
    view = await mount(withSite(LIGHT, grid));
    expect(view.host.querySelector("th")?.style.background).toBe("rgb(var(--paper-deep))");
    await view.rerender(withSite(LIGHT, <Card>{grid}</Card>));
    expect(view.host.querySelector("th")?.style.background).toBe("rgb(var(--paper))");
  });

  it("HairlineGrid and the local-accounts surface carry no hard-coded colour tokens", () => {
    for (const file of ["../enterprise/hairline-grid.tsx", "../enterprise-local-accounts/index.tsx", "../enterprise/authorization-descriptor-keys.tsx"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).not.toMatch(/#[0-9a-f]{6}\b/i);
      expect(source, file).not.toMatch(/ANTD_(CONTROL_STATE|NAVY_BUTTON)_TOKEN|COLOR\.\w+/);
    }
  });
});
