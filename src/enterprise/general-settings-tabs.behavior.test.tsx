// @vitest-environment happy-dom
/**
 * User risk: switching the language tab used to remount the panel via `key`
 * (banned for hosts: scroll / focus lost, animation replayed). The panels now
 * live in TabSwitch: kept mounted, slide in on first visit, crossfade when shown again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterpriseGeneralSettingsSurface, type EnterpriseGeneralSettingsAdapter, type EnterpriseGeneralSettingsValue } from "./general-settings-surface";
import { resetEnterpriseGeneralSettings } from "./general-settings-store";
import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).generalSettings;
let view: MountedView | null = null;

const LOADED: EnterpriseGeneralSettingsValue = {
  titleZh: "学习工作台",
  titleEn: "Example Admin",
  subtitleZh: "企业学习",
  subtitleEn: "Enterprise learning",
  footerHtmlZh: "",
  footerHtmlEn: "",
  logoDataUrl: null,
};

function makeAdapter(): EnterpriseGeneralSettingsAdapter {
  return {
    load: vi.fn().mockResolvedValue(LOADED),
    save: vi.fn().mockImplementation((next: EnterpriseGeneralSettingsValue) => Promise.resolve(next)),
  };
}

beforeEach(() => {
  installReducedMotion(false);
  resetEnterpriseGeneralSettings();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  resetEnterpriseGeneralSettings();
  installReducedMotion(false);
  vi.restoreAllMocks();
});

describe("EnterpriseGeneralSettingsSurface locale tabs", () => {
  it("switches language panels in place (TabSwitch): no remount, slide-in on first visit", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const panels = () => Array.from(view!.host.querySelectorAll<HTMLElement>("[role='tabpanel']"));
    const [chinesePanel] = panels();
    expect(panels()).toHaveLength(1);
    // 首屏不播(只有切换才播),也不再用 key 重挂 + .easy-tab-panel-enter。
    expect(chinesePanel?.className).not.toContain("easy-tab-panel-enter");
    expect(chinesePanel?.hasAttribute("data-enter-direction")).toBe(false);

    await click(byTestId(view.host, "general-settings-page-locale-tab-en"));
    await settle(10);
    const englishPanel = panels().find((panel) => !panel.hidden);
    expect(englishPanel).not.toBe(chinesePanel);
    expect(englishPanel?.getAttribute("data-enter-direction")).toBe("forward");
    expect(englishPanel?.className).toContain("easy-tab-switch-enter-forward");
    expect(byTestId(view.host, "general-settings-page-title-en")).toBeTruthy();
    // 中文面板常驻(hidden + inert),切回时是同一个节点,只淡入。
    expect(chinesePanel?.hidden).toBe(true);

    await click(byTestId(view.host, "general-settings-page-locale-tab-zh-CN"));
    await settle(10);
    const shownAgain = panels().find((panel) => !panel.hidden);
    expect(shownAgain).toBe(chinesePanel);
    expect(shownAgain?.className).toContain("easy-motion-fade");
  });

  it("language tabs sit on top of their own flush card; the logo is in a separate card", async () => {
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter()} labels={labels} />);
    await settle(20);
    const localeCard = byTestId(view.host, "general-settings-page-locale-card");
    expect(localeCard.getAttribute("data-flush")).toBe("true");
    expect(localeCard.firstElementChild?.contains(byTestId(view.host, "general-settings-page-locale-tab-en"))).toBe(true);
    expect(localeCard.contains(byTestId(view.host, "general-settings-page-title-zh"))).toBe(true);
    expect(byTestId(view.host, "general-settings-page-logo-card").contains(byTestId(view.host, "general-settings-page-logo"))).toBe(true);
    expect(view.host.querySelectorAll("[data-part='card'] [data-part='card']")).toHaveLength(0);
  });

  it("derives every part, logo control included, from testId", async () => {
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter()} labels={labels} testId="brand" />);
    await settle(20);
    for (const id of ["brand", "brand-section", "brand-save", "brand-logo", "brand-logo-tile", "brand-logo-input", "brand-locale-tab-en", "brand-title-zh", "brand-footer-html-zh"]) {
      expect(byTestId(view.host, id)).toBeTruthy();
    }
    expect(view.host.querySelector("[data-test-id^='general-'], [data-test-id^='app-settings'], [data-test-id^='footer-html']")).toBeNull();
  });
});
