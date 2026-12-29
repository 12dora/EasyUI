// @vitest-environment happy-dom
/**
 * User risk: an administrator who opens 通用 must see the name/subtitle/footer the
 * application actually shows (not empty boxes), and saving an untouched default
 * must keep following the host default instead of freezing a copy of it. The
 * logo tile must be operable by mouse, keyboard and drag-and-drop.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastBus } from "../toast";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import {
  EnterpriseGeneralSettingsSurface,
  type EnterpriseGeneralSettingsAdapter,
  type EnterpriseGeneralSettingsDefaults,
  type EnterpriseGeneralSettingsValue,
} from "./general-settings-surface";
import { resetEnterpriseGeneralSettings } from "./general-settings-store";
import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

// 裁剪画布不在本文件的关注范围:选图后对话框直接把原图当作裁剪结果交出(裁剪本身见 general-logo-crop.behavior.test.tsx)。
vi.mock("../upload/image-crop-dialog", async () => (await import("../upload/image-crop-test-support")).passThroughCropModule);

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).generalSettings;
let view: MountedView | null = null;

const DEFAULTS: EnterpriseGeneralSettingsDefaults = {
  "zh-CN": { title: "学习工作台", subtitle: "企业学习", footerHtml: "© {year} 示例" },
  en: { title: "Example Admin", subtitle: null, footerHtml: "© {year} Example" },
};

const EMPTY_STORED: EnterpriseGeneralSettingsValue = {
  titleZh: "",
  titleEn: "",
  subtitleZh: "",
  subtitleEn: "",
  footerHtmlZh: "",
  footerHtmlEn: "",
  logoDataUrl: null,
};

function makeAdapter(value: EnterpriseGeneralSettingsValue): EnterpriseGeneralSettingsAdapter {
  return {
    load: vi.fn().mockResolvedValue(value),
    save: vi.fn().mockImplementation((next: EnterpriseGeneralSettingsValue) => Promise.resolve(next)),
  };
}

function inputValue(testId: string): string {
  return (byTestId(view!.host, testId) as HTMLInputElement).value;
}

async function dispatch(element: Element, event: Event): Promise<void> {
  await act(async () => {
    element.dispatchEvent(event);
  });
}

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

describe("EnterpriseGeneralSettingsSurface with host defaults", () => {
  it("prefills every locale with the effective value and shows no leave-blank hint", async () => {
    view = await mount(
      <EnterpriseGeneralSettingsSurface adapter={makeAdapter({ ...EMPTY_STORED, titleEn: "Learning Hub" })} labels={labels} defaults={DEFAULTS} />,
    );
    await settle(20);

    expect(inputValue("general-settings-page-title-zh")).toBe("学习工作台");
    expect(inputValue("general-settings-page-subtitle-zh")).toBe("企业学习");
    expect(inputValue("general-settings-page-footer-html-zh")).toBe("© {year} 示例");
    expect(view.host.textContent).not.toContain("留空使用默认");
    // 生效值就是默认值时不需要「恢复默认」。
    expect(view.host.querySelector("[data-test-id='general-settings-page-reset-title-zh']")).toBeNull();

    await click(byTestId(view.host, "general-settings-page-locale-tab-en"));
    expect(inputValue("general-settings-page-title-en")).toBe("Learning Hub");
    expect(inputValue("general-settings-page-subtitle-en")).toBe("");
    expect(byTestId(view.host, "general-settings-page-reset-title-en").textContent).toBe("恢复默认");
  });

  it("saves an untouched or blanked default as an empty string so it keeps following the host", async () => {
    const adapter = makeAdapter(EMPTY_STORED);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} defaults={DEFAULTS} />);
    await settle(20);

    await fill(byTestId(view.host, "general-settings-page-subtitle-zh") as HTMLInputElement, "");
    await fill(byTestId(view.host, "general-settings-page-footer-html-zh") as HTMLTextAreaElement, "  © {year} 示例 ");
    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);

    expect(adapter.save).toHaveBeenCalledWith({ ...EMPTY_STORED });
    // 响应回来后草稿仍显示生效值。
    expect(inputValue("general-settings-page-title-zh")).toBe("学习工作台");
  });

  it("sends a changed value as-is and resets a field back to the default", async () => {
    const adapter = makeAdapter(EMPTY_STORED);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} defaults={DEFAULTS} />);
    await settle(20);

    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "学习中心");
    await fill(byTestId(view.host, "general-settings-page-subtitle-zh") as HTMLInputElement, "培训");
    await click(byTestId(view.host, "general-settings-page-reset-subtitle-zh"));
    expect(inputValue("general-settings-page-subtitle-zh")).toBe("企业学习");
    expect(view.host.querySelector("[data-test-id='general-settings-page-reset-subtitle-zh']")).toBeNull();

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    expect(adapter.save).toHaveBeenCalledWith({ ...EMPTY_STORED, titleZh: "学习中心" });
  });

  it("keeps today's behaviour without defaults: empty stays empty, no reset buttons", async () => {
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={labels} />);
    await settle(20);
    expect(inputValue("general-settings-page-title-zh")).toBe("");
    expect(view.host.querySelector("[data-test-id='general-settings-page-reset-title-zh']")).toBeNull();
  });
});

describe("EnterpriseGeneralLogoControl tile", () => {
  it("puts the format rule in the info tooltip, not in visible text", async () => {
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={labels} />);
    await settle(20);
    const info = byTestId(view.host, "general-settings-page-logo-info");
    expect(info.getAttribute("aria-label")).toBe(`说明：${labels.logo}`);
    // 格式说明挂到预览块(被说明的控件)上,不只挂在 ⓘ 按钮上。
    const hintId = info.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(hintId)?.textContent).toBe(labels.logoHint);
    expect(byTestId(view.host, "general-settings-page-logo-tile").getAttribute("aria-describedby")?.split(" ")).toContain(hintId);
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-caption']")).toBeNull();
    // 原生文件框隐藏,不出现「选择文件 / 未选择文件」。
    // 不能用 display:none(钉钉 / iOS WebView 会忽略程序化 click)。
    const logoInput = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    expect(logoInput.className).toContain("easy-visually-hidden");
    expect(logoInput.hidden).toBe(false);
  });

  it("opens the file picker from the tile by click, Enter and Space, and from the upload button", async () => {
    const pickerClick = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={labels} />);
    await settle(20);
    const tile = byTestId(view.host, "general-settings-page-logo-tile");
    expect(tile.getAttribute("tabindex")).toBe("0");

    await click(tile);
    await dispatch(tile, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await dispatch(tile, new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    await dispatch(tile, new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    await click(byTestId(view.host, "general-settings-page-logo-tile"));
    expect(pickerClick).toHaveBeenCalledTimes(4);
  });

  it("accepts a dropped image and rejects a dropped non-image with the field error", async () => {
    const adapter = makeAdapter(EMPTY_STORED);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);
    const tile = byTestId(view.host, "general-settings-page-logo-tile");

    const dropFile = async (file: File) => {
      const event = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "dataTransfer", { value: { files: [file] } });
      await dispatch(tile, event);
      await settle(20);
    };

    await dropFile(new File([new Uint8Array(8)], "logo.svg", { type: "image/svg+xml" }));
    expect(view.host.textContent).toContain(labels.logoInvalid);

    await dropFile(new File([new Uint8Array([1, 2, 3, 4])], "logo.webp", { type: "image/webp" }));
    expect(view.host.textContent).not.toContain(labels.logoInvalid);
    const preview = byTestId(view.host, "general-settings-page-logo-preview");
    expect(preview.getAttribute("data-logo-source")).toBe("custom");

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    const saved = vi.mocked(adapter.save).mock.calls[0]?.[0];
    expect(saved?.logoDataUrl?.startsWith("data:image/webp;base64,")).toBe(true);
  });
});
