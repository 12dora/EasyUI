// @vitest-environment happy-dom
/**
 * User risk: the general settings page is the only place an administrator can
 * rebrand the application, so a save must carry BOTH languages plus the logo,
 * and a rejected logo must say why instead of silently doing nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastBus } from "../toast";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import {
  EnterpriseGeneralSettingsSurface,
  type EnterpriseGeneralSettingsAdapter,
  type EnterpriseGeneralSettingsValue,
} from "./general-settings-surface";
import {
  ENTERPRISE_GENERAL_UPDATED_EVENT,
  resetEnterpriseGeneralSettings,
} from "./general-settings-store";
import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import { labels, LOADED, makeAdapter } from "./general-settings-test-support";

// 裁剪画布不在本文件的关注范围:选图后对话框直接把原图当作裁剪结果交出(裁剪本身见 general-logo-crop.behavior.test.tsx)。
vi.mock("../upload/image-crop-dialog", async () => (await import("../upload/image-crop-test-support")).passThroughCropModule);

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(true);
  toastBus.clear();
  resetEnterpriseGeneralSettings();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  toastBus.clear();
  resetEnterpriseGeneralSettings();
  vi.restoreAllMocks();
});

describe("EnterpriseGeneralSettingsSurface", () => {
  it("edits both language tabs and saves one complete value, announcing the update", async () => {
    const adapter = makeAdapter();
    const updates: EnterpriseGeneralSettingsValue[] = [];
    const listener = (event: Event) => updates.push((event as CustomEvent<EnterpriseGeneralSettingsValue>).detail);
    window.addEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, listener);

    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    // The surface is the page's only H1.
    expect(view.host.querySelectorAll("h1")).toHaveLength(1);
    expect(byTestId(view.host, "general-settings-page")).toBeTruthy();

    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "学习中心");
    await fill(byTestId(view.host, "general-settings-page-subtitle-zh") as HTMLInputElement, "培训与考试");
    await fill(byTestId(view.host, "general-settings-page-footer-html-zh") as HTMLTextAreaElement, "<span>中文页脚</span>");

    // Locale tabs use the default EasyUI underline skin (one sliding indicator, no per-tab border).
    const localeStrip = byTestId(view.host, "general-settings-page-locale-tab-en").closest("[role='tablist']");
    expect(localeStrip?.querySelectorAll("[data-tab-indicator]")).toHaveLength(1);
    expect(byTestId(view.host, "general-settings-page-locale-tab-en").className).not.toContain("border-b-2");

    await click(byTestId(view.host, "general-settings-page-locale-tab-en"));
    expect(byTestId(view.host, "general-settings-page-locale-tab-en").getAttribute("aria-selected")).toBe("true");
    await fill(byTestId(view.host, "general-settings-page-title-en") as HTMLInputElement, "Learning Center");
    await fill(byTestId(view.host, "general-settings-page-subtitle-en") as HTMLInputElement, "Training and exams");
    await fill(byTestId(view.host, "general-settings-page-footer-html-en") as HTMLTextAreaElement, "<span>English footer</span>");

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);

    expect(adapter.save).toHaveBeenCalledWith({
      titleZh: "学习中心",
      titleEn: "Learning Center",
      subtitleZh: "培训与考试",
      subtitleEn: "Training and exams",
      footerHtmlZh: "<span>中文页脚</span>",
      footerHtmlEn: "<span>English footer</span>",
      logoDataUrl: "data:image/png;base64,AAAA",
    });
    expect(updates).toHaveLength(1);
    expect(updates[0]?.titleEn).toBe("Learning Center");
    window.removeEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, listener);
  });

  it("offers a retry when the initial load fails in inline mode", async () => {
    const adapter = {
      load: vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(LOADED),
      save: vi.fn(),
    } as unknown as EnterpriseGeneralSettingsAdapter;

    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);
    expect(view.host.textContent).toContain(labels.loadFailed);

    // Consumers locate the retry by this id, in both feedback modes.
    expect(byTestId(view.host, "general-settings-page-refresh").className).toContain("border-hairline-strong"); // 提示动作一律描边
    await click(byTestId(view.host, "general-settings-page-refresh"));
    await settle(20);
    expect(byTestId(view.host, "general-settings-page-title-zh")).toBeTruthy();
  });

  it("shows a skeleton while loading in toast mode", async () => {
    let resolveLoad: (value: EnterpriseGeneralSettingsValue) => void = () => undefined;
    const adapter = {
      load: vi.fn().mockImplementation(() => new Promise<EnterpriseGeneralSettingsValue>((resolve) => { resolveLoad = resolve; })),
      save: vi.fn(),
    } as unknown as EnterpriseGeneralSettingsAdapter;

    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} feedbackMode="toast" />);
    await settle(20);
    expect(byTestId(view.host, "general-settings-page-skeleton")).toBeTruthy();
    expect(byTestId(view.host, "general-settings-page-refresh")).toBeTruthy();

    resolveLoad(LOADED);
    await settle(30);
    expect(byTestId(view.host, "general-settings-page-title-zh")).toBeTruthy();
  });
});

describe("general settings copy", () => {
  it("drops the leave-blank hints and the logo captions, and names the reset action", () => {
    const zh = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).generalSettings;
    const en = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" }).generalSettings;
    expect(["appTitleHint", "subtitleHint", "logoDefaultCaption", "logoCustomCaption"].filter((key) => key in zh || key in en)).toEqual([]);
    expect([zh.resetToDefault, zh.logoRemove, zh.logoReplace]).toEqual(["恢复默认", "恢复默认", "更换"]);
    expect([en.resetToDefault, en.logoRemove, en.logoReplace]).toEqual(["Reset to default", "Reset to default", "Replace"]);
    expect(zh.logoHint).toBe("PNG、JPEG 或 WebP，选择后裁剪。");
  });
});

describe("EnterpriseGeneralSettingsSurface and the 外观 footer switch", () => {
  it("never sends showFooter, so a stale draft cannot turn the footer back on", async () => {
    // 通用页打开时页脚还开着;随后另一位管理员在「外观」把页脚关了。这里再保存标题,
    // PUT 里不能带 showFooter(后端缺省即保留存量值),外壳要跟着服务端响应走。
    const adapter = makeAdapter({ ...LOADED, showFooter: true });
    adapter.save = vi.fn().mockImplementation((next: EnterpriseGeneralSettingsValue) =>
      Promise.resolve({ ...next, showFooter: false }),
    );
    const updates: EnterpriseGeneralSettingsValue[] = [];
    const listener = (event: Event) => updates.push((event as CustomEvent<EnterpriseGeneralSettingsValue>).detail);
    window.addEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, listener);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);
    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "学习中心");
    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    window.removeEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, listener);
    const payload = vi.mocked(adapter.save).mock.calls[0]?.[0];
    expect(payload?.titleZh).toBe("学习中心");
    expect(payload && "showFooter" in payload).toBe(false);
    expect(updates).toHaveLength(1);
    expect(updates[0]?.showFooter).toBe(false);
  });

  it("never sends the appearance fields, but primes the shell with the stored ones", async () => {
    // 外观四项归「外观」页管:通用页的草稿里即使带着旧值也不能送出去,外壳要拿到服务端响应里的全站外观。
    const stale = { appearanceTheme: "jade", appearanceAccent: "rouge", appearanceColorScheme: "dark", appearanceLocked: false } as const;
    const stored = { appearanceTheme: "navy", appearanceAccent: null, appearanceColorScheme: "system", appearanceLocked: true } as const;
    const adapter = makeAdapter({ ...LOADED, ...stale });
    adapter.save = vi.fn().mockImplementation((next: EnterpriseGeneralSettingsValue) => Promise.resolve({ ...next, ...stored }));
    const updates: EnterpriseGeneralSettingsValue[] = [];
    const listener = (event: Event) => updates.push((event as CustomEvent<EnterpriseGeneralSettingsValue>).detail);
    window.addEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, listener);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);
    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "学习中心");
    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    window.removeEventListener(ENTERPRISE_GENERAL_UPDATED_EVENT, listener);
    const payload = vi.mocked(adapter.save).mock.calls[0]?.[0] ?? {};
    expect(["appearanceTheme", "appearanceAccent", "appearanceColorScheme", "appearanceLocked"].filter((key) => key in payload)).toEqual([]);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject(stored);
  });
});
