// @vitest-environment happy-dom
/**
 * 用户风险:点了主题没反应 / 要等保存完才变;「跟随全站」开关与实际偏好对不上;管理员锁定后成员还能改;
 * 卡片缩略图与真实配色两张皮;键盘用户选不了主题;管理员改全站主题时用旧的通用设置把别人改的品牌盖回去。
 */
import { act, useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppearanceProvider } from "../../appearance/appearance-provider";
import { resolvePalette } from "../../appearance/palette";
import { ACCENT_IDS, THEME_IDS, type SiteAppearanceSettings, type UserAppearancePreference } from "../../appearance/types";
import { createEnterpriseLabelCatalog } from "../label-catalog";
import { EnterpriseAppearanceSettingsSurface } from "../appearance-settings-surface";
import { byTestId, click, mount, settle, type MountedView } from "../behavior-test-utils";
import type { EnterpriseGeneralSettingsAdapter, EnterpriseGeneralSettingsValue } from "../general-settings-surface";
import { resetEnterpriseGeneralSettings } from "../general-settings-store";
import { toastBus } from "../../toast";
import { APPEARANCE_THEME_LABEL_CATALOG } from "./appearance-theme-labels";
import { ROVING_COMMIT_DELAY_MS } from "./use-roving-radio";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).appearanceSettings;
const SITE: SiteAppearanceSettings = { theme: "navy", accent: null, colorScheme: "light", locked: false };

let view: MountedView | null = null;

beforeEach(() => {
  resetEnterpriseGeneralSettings();
  toastBus.clear();
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const name of ["data-theme", "data-accent", "data-color-scheme"]) document.documentElement.removeAttribute(name);
});

/** 宿主的做法:个人偏好受控,写回成功后把新值传回来。 */
function Host({ site, initial, onSave, children }: {
  site: SiteAppearanceSettings;
  initial?: Partial<UserAppearancePreference>;
  onSave: (patch: Partial<UserAppearancePreference>) => Promise<void>;
  children: ReactNode;
}) {
  const [user, setUser] = useState<Partial<UserAppearancePreference>>(initial ?? {});
  return (
    <AppearanceProvider
      site={site}
      user={user}
      onUserChange={async (patch) => {
        await onSave(patch);
        setUser((current) => ({ ...current, ...patch }));
      }}
    >
      {children}
    </AppearanceProvider>
  );
}

function mountPersonal(options: { site?: SiteAppearanceSettings; initial?: Partial<UserAppearancePreference>; onSave?: (patch: Partial<UserAppearancePreference>) => Promise<void> } = {}) {
  const onSave = options.onSave ?? vi.fn(() => Promise.resolve());
  return mount(
    <Host site={options.site ?? SITE} initial={options.initial} onSave={onSave}>
      <EnterpriseAppearanceSettingsSurface labels={LABELS} />
    </Host>,
  );
}

function themeCard(host: ParentNode, theme: string, prefix = "appearance-settings-page-personal"): HTMLButtonElement {
  const card = byTestId(host, `${prefix}-themes`).querySelector(`[data-theme-option='${theme}']`);
  if (!(card instanceof HTMLButtonElement)) throw new Error(`missing theme ${theme}`);
  return card;
}

function swatch(host: ParentNode, accent: string, prefix = "appearance-settings-page-personal"): HTMLButtonElement {
  const item = byTestId(host, `${prefix}-accents`).querySelector(`[data-accent-option='${accent}']`);
  if (!(item instanceof HTMLButtonElement)) throw new Error(`missing accent ${accent}`);
  return item;
}

function followSwitch(host: ParentNode): HTMLButtonElement {
  return byTestId(host, "appearance-settings-page-follow-site-switch") as HTMLButtonElement;
}

/** happy-dom 会把 hex 规范成 rgb():用同一个元素换算期望值。 */
function cssColor(hex: string): string {
  const probe = document.createElement("span");
  probe.style.background = hex;
  return probe.style.background;
}

/** 方向键停手后的提交延迟 + 余量。 */
const COMMIT_WAIT = ROVING_COMMIT_DELAY_MS + 60;

async function keyDown(element: Element, key: string) {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("个人外观", () => {
  it("七张主题卡片按定稿顺序排列,是单选组,名称与选中状态正确", async () => {
    view = await mountPersonal();
    const group = byTestId(view.host, "appearance-settings-page-personal-themes");
    expect(group.getAttribute("role")).toBe("radiogroup");
    expect(group.getAttribute("aria-label")).toBe("主题");
    const cards = Array.from(group.querySelectorAll("[role='radio']"));
    expect(cards.map((card) => card.getAttribute("data-theme-option"))).toEqual([...THEME_IDS]);
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual(["海军蓝", "云白", "雅灰", "商务蓝", "靛紫", "松石绿", "活力橙"]);
    expect(themeCard(view.host, "navy").getAttribute("aria-checked")).toBe("true");
    expect(themeCard(view.host, "jade").getAttribute("aria-checked")).toBe("false");
    expect(themeCard(view.host, "navy").querySelector("[data-part='theme-check']")).not.toBeNull();
  });

  it("缩略图取自该预设的解析色板", async () => {
    view = await mountPersonal();
    for (const theme of THEME_IDS) {
      const palette = resolvePalette(theme, "light", null);
      const preview = themeCard(view.host, theme).querySelector("[data-part='theme-preview']") as HTMLElement;
      expect(preview.style.background, theme).toBe(cssColor(palette.paperDeep));
      const action = preview.querySelector("[data-part='theme-preview-action']") as HTMLElement;
      expect(action.style.background, theme).toBe(cssColor(palette.action));
    }
  });

  it("点卡片立即生效(乐观)并只写回主题这一项", async () => {
    let release: () => void = () => undefined;
    const onSave = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
    view = await mountPersonal({ onSave });
    await click(themeCard(view.host, "jade"));
    expect(onSave).toHaveBeenCalledWith({ theme: "jade" });
    expect(themeCard(view.host, "jade").getAttribute("aria-checked")).toBe("true");
    expect(document.documentElement.getAttribute("data-theme")).toBe("jade");
    expect(byTestId(view.host, "appearance-settings-page-personal-saving").textContent).toBe("正在保存");
    await act(async () => release());
    await settle();
    expect(view.host.querySelector("[data-test-id='appearance-settings-page-personal-saving']")).toBeNull();
    expect(followSwitch(view.host).getAttribute("aria-checked")).toBe("false");
  });

  it("主色:第一个是「主题自带」,色块名作读屏名与提示;选中写回", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave, initial: { accent: "grape" } });
    const group = byTestId(view.host, "appearance-settings-page-personal-accents");
    expect(group.getAttribute("role")).toBe("radiogroup");
    const items = Array.from(group.querySelectorAll("[role='radio']"));
    expect(items.map((item) => item.getAttribute("data-accent-option"))).toEqual(["preset", ...ACCENT_IDS]);
    expect(items[0]?.getAttribute("aria-label")).toBe("主题自带");
    expect(swatch(view.host, "rouge").getAttribute("title")).toBe("胭脂红");
    expect(swatch(view.host, "grape").getAttribute("aria-checked")).toBe("true");
    await click(swatch(view.host, "preset"));
    expect(onSave).toHaveBeenLastCalledWith({ accent: null });
    await settle();
    await click(swatch(view.host, "forest"));
    expect(onSave).toHaveBeenLastCalledWith({ accent: "forest" });
  });

  it("模式分段:浅色 / 深色 / 跟随系统", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave });
    const toggle = byTestId(view.host, "appearance-settings-page-personal-scheme");
    expect(Array.from(toggle.querySelectorAll("[data-scheme]")).map((node) => node.textContent)).toEqual(["浅色", "深色", "跟随系统"]);
    await click(toggle.querySelector("[data-scheme='dark']") as Element);
    expect(onSave).toHaveBeenCalledWith({ colorScheme: "dark" });
    expect(document.documentElement.getAttribute("data-color-scheme")).toBe("dark");
  });

  it("「跟随全站」:缺省开;关掉落成当前生效值,再打开三项回到 site", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave, site: { ...SITE, theme: "corporate" } });
    expect(followSwitch(view.host).getAttribute("aria-checked")).toBe("true");
    await click(followSwitch(view.host));
    expect(onSave).toHaveBeenLastCalledWith({ theme: "corporate", accent: null, colorScheme: "light" });
    await settle();
    expect(followSwitch(view.host).getAttribute("aria-checked")).toBe("false");
    await click(followSwitch(view.host));
    expect(onSave).toHaveBeenLastCalledWith({ theme: "site", accent: "site", colorScheme: "site" });
  });

  it("管理员锁定:开关禁用 + 提示一句,控件显示全站值且不可改", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave, site: { ...SITE, theme: "indigo", locked: true }, initial: { theme: "jade" } });
    expect(followSwitch(view.host).disabled).toBe(true);
    expect(byTestId(view.host, "appearance-settings-page-locked-note").textContent).toBe("管理员已锁定全站外观。");
    expect(themeCard(view.host, "indigo").getAttribute("aria-checked")).toBe("true");
    expect(themeCard(view.host, "jade").disabled).toBe(true);
    await click(themeCard(view.host, "jade"));
    await keyDown(byTestId(view.host, "appearance-settings-page-personal-themes"), "ArrowRight");
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("个人外观:键盘", () => {
  it("键盘:方向键移动焦点并选中(界面立即跟随),停手后才保存;Home / End 到两端,只有选中项可 Tab", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave });
    const group = byTestId(view.host, "appearance-settings-page-personal-themes");
    expect(themeCard(view.host, "navy").tabIndex).toBe(0);
    expect(themeCard(view.host, "cloud").tabIndex).toBe(-1);
    await keyDown(group, "ArrowRight");
    expect(document.activeElement).toBe(themeCard(view.host, "cloud"));
    expect(themeCard(view.host, "cloud").getAttribute("aria-checked")).toBe("true");
    expect(themeCard(view.host, "cloud").tabIndex).toBe(0);
    expect(onSave).not.toHaveBeenCalled();
    await settle(COMMIT_WAIT);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenLastCalledWith({ theme: "cloud" });
    await keyDown(group, "End");
    await settle(COMMIT_WAIT);
    expect(onSave).toHaveBeenLastCalledWith({ theme: "orange" });
    await keyDown(group, "ArrowRight");
    await settle(COMMIT_WAIT);
    expect(onSave).toHaveBeenLastCalledWith({ theme: "navy" });
    await keyDown(byTestId(view.host, "appearance-settings-page-personal-accents"), "ArrowLeft");
    await settle(COMMIT_WAIT);
    expect(onSave).toHaveBeenLastCalledWith({ accent: "gray" });
  });

  it("连按方向键 5 次:只保存一次,值是最后一个", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave });
    const group = byTestId(view.host, "appearance-settings-page-personal-themes");
    for (let step = 0; step < 5; step += 1) await keyDown(group, "ArrowRight");
    expect(themeCard(view.host, "jade").getAttribute("aria-checked")).toBe("true");
    expect(onSave).not.toHaveBeenCalled();
    await settle(COMMIT_WAIT);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ theme: "jade" });
  });

  it("方向键后焦点离开整组:立即保存还没保存的值;点击 / 空格 / 回车(原生 click)立即保存", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    view = await mountPersonal({ onSave });
    const group = byTestId(view.host, "appearance-settings-page-personal-accents");
    await keyDown(group, "ArrowRight");
    await keyDown(group, "ArrowRight");
    await act(async () => followSwitch(view!.host).focus());
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenLastCalledWith({ accent: "corporate" });
    await settle(COMMIT_WAIT);
    expect(onSave).toHaveBeenCalledTimes(1);
    await click(themeCard(view.host, "gray"));
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave).toHaveBeenLastCalledWith({ theme: "gray" });
  });
});

const GENERAL: EnterpriseGeneralSettingsValue = {
  titleZh: "工作台",
  titleEn: "Workbench",
  subtitleZh: "",
  subtitleEn: "",
  footerHtmlZh: "",
  footerHtmlEn: "",
  logoDataUrl: null,
  showFooter: true,
  appearanceTheme: "navy",
  appearanceAccent: null,
  appearanceColorScheme: "light",
  appearanceLocked: false,
};

function makeAdapter(value: EnterpriseGeneralSettingsValue = GENERAL) {
  return {
    load: vi.fn().mockResolvedValue(value),
    save: vi.fn().mockImplementation((next: EnterpriseGeneralSettingsValue) => Promise.resolve(next)),
  } satisfies EnterpriseGeneralSettingsAdapter;
}

function mountAdmin(adapter: EnterpriseGeneralSettingsAdapter, canManageGlobal = true) {
  return mount(
    <Host site={SITE} onSave={() => Promise.resolve()}>
      <EnterpriseAppearanceSettingsSurface labels={LABELS} canManageGlobal={canManageGlobal} generalSettingsAdapter={adapter} />
    </Host>,
  );
}

function toasts(): string[] {
  return toastBus.getSnapshot().map((item) => item.message);
}

describe("全站外观(管理员)", () => {
  it("成员看不到全站卡片,也不读通用设置", async () => {
    const adapter = makeAdapter();
    view = await mountAdmin(adapter, false);
    await settle(20);
    expect(view.host.querySelector("[data-test-id='appearance-settings-page-global-section']")).toBeNull();
    expect(adapter.load).not.toHaveBeenCalled();
  });

  it("显示已存的全站值;改主题先重读再合并整份 PUT,保存中只挂在主题这一段", async () => {
    const rebranded = { ...GENERAL, titleZh: "新名称", appearanceAccent: "rouge" as const };
    const adapter = makeAdapter({ ...GENERAL, appearanceTheme: "corporate", appearanceLocked: true });
    let release: (value: EnterpriseGeneralSettingsValue) => void = () => undefined;
    view = await mountAdmin(adapter);
    await settle(20);
    const section = byTestId(view.host, "appearance-settings-page-global-section");
    expect(themeCard(section, "corporate", "appearance-settings-page-site").getAttribute("aria-checked")).toBe("true");
    expect(byTestId(section, "appearance-settings-page-site-lock-switch").getAttribute("aria-checked")).toBe("true");
    expect(byTestId(section, "appearance-settings-page-show-footer-switch").getAttribute("aria-checked")).toBe("true");
    adapter.load.mockResolvedValue(rebranded);
    adapter.save.mockImplementation((next: EnterpriseGeneralSettingsValue) => new Promise((resolve) => { release = () => resolve(next); }));
    await click(themeCard(section, "jade", "appearance-settings-page-site"));
    await settle(10);
    expect(themeCard(section, "jade", "appearance-settings-page-site").getAttribute("aria-checked")).toBe("true");
    expect(byTestId(section, "appearance-settings-page-site-theme-saving").textContent).toBe("正在保存");
    expect(section.querySelector("[data-test-id='appearance-settings-page-site-accent-saving']")).toBeNull();
    expect(adapter.load).toHaveBeenCalledTimes(2);
    expect(adapter.save).toHaveBeenCalledWith({ ...rebranded, appearanceTheme: "jade" });
    await act(async () => release(rebranded));
    await settle(10);
    expect(section.querySelector("[data-test-id='appearance-settings-page-site-theme-saving']")).toBeNull();
    expect(toasts()).toContain("全局外观设置已保存");
  });

  it("主色 / 模式 / 锁定各自保存;连续改动串行,后一次不会把前一次盖回去", async () => {
    let stored: EnterpriseGeneralSettingsValue = GENERAL;
    const adapter = {
      load: vi.fn(() => Promise.resolve(stored)),
      save: vi.fn((next: EnterpriseGeneralSettingsValue) => { stored = next; return Promise.resolve(next); }),
    } satisfies EnterpriseGeneralSettingsAdapter;
    view = await mountAdmin(adapter);
    await settle(20);
    const section = byTestId(view.host, "appearance-settings-page-global-section");
    await click(swatch(section, "grape", "appearance-settings-page-site"));
    await click(byTestId(section, "appearance-settings-page-site-scheme").querySelector("[data-scheme='system']") as Element);
    await click(byTestId(section, "appearance-settings-page-site-lock-switch"));
    await settle(20);
    expect(adapter.save).toHaveBeenCalledTimes(3);
    expect(stored).toMatchObject({ appearanceAccent: "grape", appearanceColorScheme: "system", appearanceLocked: true, showFooter: true });
  });

  it("全站主题:连按方向键 5 次只重读 + PUT 一次、只提示一次,写的是最后一个值", async () => {
    const adapter = makeAdapter();
    view = await mountAdmin(adapter);
    await settle(20);
    const section = byTestId(view.host, "appearance-settings-page-global-section");
    const group = byTestId(section, "appearance-settings-page-site-themes");
    for (let step = 0; step < 5; step += 1) await keyDown(group, "ArrowRight");
    expect(adapter.save).not.toHaveBeenCalled();
    await settle(COMMIT_WAIT);
    await settle(20);
    expect(adapter.save).toHaveBeenCalledTimes(1);
    expect(adapter.save).toHaveBeenCalledWith({ ...GENERAL, appearanceTheme: "jade" });
    expect(adapter.load).toHaveBeenCalledTimes(2);
    expect(toasts().filter((message) => message === "全局外观设置已保存")).toHaveLength(1);
  });

  it("保存失败:撤回到已存值并提示", async () => {
    const adapter = makeAdapter();
    adapter.save.mockRejectedValue(new Error("forbidden"));
    view = await mountAdmin(adapter);
    await settle(20);
    const section = byTestId(view.host, "appearance-settings-page-global-section");
    await click(themeCard(section, "orange", "appearance-settings-page-site"));
    await settle(20);
    expect(themeCard(section, "orange", "appearance-settings-page-site").getAttribute("aria-checked")).toBe("false");
    expect(themeCard(section, "navy", "appearance-settings-page-site").getAttribute("aria-checked")).toBe("true");
    expect(toasts()).toContain("全局外观设置保存失败，请重试");
  });
});

describe("文案", () => {
  it("中英文目录给出定稿的主题与主色名称,目录带主题文案", () => {
    expect(APPEARANCE_THEME_LABEL_CATALOG["zh-CN"].themes.gray).toBe("雅灰");
    expect(APPEARANCE_THEME_LABEL_CATALOG.en.themes.cloud).toBe("Cloud white");
    expect(Object.keys(APPEARANCE_THEME_LABEL_CATALOG.en.themes)).toEqual([...THEME_IDS]);
    expect(Object.keys(APPEARANCE_THEME_LABEL_CATALOG["zh-CN"].accents)).toEqual([...ACCENT_IDS]);
    expect(createEnterpriseLabelCatalog("zh-CN", { appName: "a", appDescription: "b" }).appearanceSettings.theme?.followSite).toBe("跟随全站");
    expect(createEnterpriseLabelCatalog("en", { appName: "a", appDescription: "b" }).appearanceSettings.theme?.followSite).toBe("Follow site");
  });

  it("宿主可只覆盖部分键,其余按界面语言取缺省", async () => {
    view = await mount(<EnterpriseAppearanceSettingsSurface labels={{ ...LABELS, theme: { personalTitle: "我的外观" } }} />);
    expect(byTestId(view.host, "appearance-settings-page-personal-section").textContent).toContain("我的外观");
    expect(byTestId(view.host, "appearance-settings-page-personal-section").textContent).toContain("跟随全站");
  });
});
