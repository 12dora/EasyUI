// @vitest-environment happy-dom
/**
 * User risk: custom text (including `{year}`) must reach the backend verbatim,
 * keyboard users must not lose focus after 「恢复默认」, and the logo tile must
 * stay inert while disabled and keep Save locked until a dropped file is cropped and read.
 * 裁剪对话框换成直通替身(打开即把原图当裁剪结果交出):这里只关心「拖入 → 裁剪结果 → 读取 → Save」这条链;
 * 裁剪期间的 pending 与取消见 general-logo-crop.behavior.test.tsx。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastBus } from "../toast";
import { InfoTooltip } from "../primitives/info-tooltip";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import {
  EnterpriseGeneralSettingsSurface,
  type EnterpriseGeneralSettingsAdapter,
  type EnterpriseGeneralSettingsDefaults,
  type EnterpriseGeneralSettingsValue,
} from "./general-settings-surface";
import { resetEnterpriseGeneralSettings } from "./general-settings-store";
import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("../upload/image-crop-dialog", async () => (await import("../upload/image-crop-test-support")).passThroughCropModule);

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

async function dispatch(element: Element, event: Event): Promise<void> {
  await act(async () => {
    element.dispatchEvent(event);
  });
}

function dropEvent(files: File[]): Event {
  const event = new Event("drop", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files } });
  return event;
}

function saveButton(): HTMLButtonElement {
  return byTestId(view!.host, "general-settings-page-save") as HTMLButtonElement;
}

/** 拦下 FileReader,让读取停在半路,由测试决定何时完成。 */
function holdFileReads() {
  const pending: FileReader[] = [];
  vi.spyOn(FileReader.prototype, "readAsDataURL").mockImplementation(function (this: FileReader) {
    pending.push(this);
  });
  return async (dataUrl: string) => {
    const reader = pending.at(-1)!;
    Object.defineProperty(reader, "result", { value: dataUrl });
    await act(async () => {
      reader.onload?.(new ProgressEvent("load") as ProgressEvent<FileReader>);
    });
    await settle(20);
  };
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

describe("general settings text fields", () => {
  it("saves a custom footer with {year} literally and another locale's default as-is", async () => {
    const adapter = makeAdapter(EMPTY_STORED);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} defaults={DEFAULTS} />);
    await settle(20);

    await fill(byTestId(view.host, "general-settings-page-footer-html-zh") as HTMLTextAreaElement, "© {year} 自定义公司");
    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "Example Admin");
    await click(saveButton());
    await settle(20);

    expect(adapter.save).toHaveBeenCalledWith({ ...EMPTY_STORED, titleZh: "Example Admin", footerHtmlZh: "© {year} 自定义公司" });
  });

  it("hides reset buttons when the host gives no resetToDefault label", async () => {
    view = await mount(
      <EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={{ ...labels, resetToDefault: undefined }} defaults={DEFAULTS} />,
    );
    await settle(20);
    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "学习中心");
    expect(view.host.querySelector("[data-test-id='general-settings-page-reset-title-zh']")).toBeNull();
  });

  it("names the reset button after its field and moves focus to the input after reset", async () => {
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={labels} defaults={DEFAULTS} />);
    await settle(20);
    const input = byTestId(view.host, "general-settings-page-subtitle-zh") as HTMLInputElement;
    await fill(input, "培训");
    const reset = byTestId(view.host, "general-settings-page-reset-subtitle-zh") as HTMLButtonElement;
    expect(reset.getAttribute("aria-label")).toBe(`${labels.resetToDefault}：${labels.subtitle}`);

    reset.focus();
    await click(reset);
    await settle(30);
    expect(document.activeElement).toBe(input);
  });
});

describe("general settings logo tile", () => {
  it("keeps Save disabled until the cropped file is read, even across an empty drop", async () => {
    const finishRead = holdFileReads();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={labels} />);
    await settle(20);
    const tile = byTestId(view.host, "general-settings-page-logo-tile");

    await dispatch(tile, dropEvent([new File([new Uint8Array(4)], "logo.png", { type: "image/png" })]));
    expect(saveButton().disabled).toBe(true);
    // 拖进来的不是文件:不能打断正在进行的读取。
    await dispatch(tile, dropEvent([]));
    expect(saveButton().disabled).toBe(true);

    await finishRead("data:image/png;base64,AAAA");
    expect(saveButton().disabled).toBe(false);
    expect(byTestId(view.host, "general-settings-page-logo-preview").getAttribute("data-logo-source")).toBe("custom");
  });

  it("ignores click and drop while disabled", async () => {
    const pickerClick = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    const adapter = makeAdapter(EMPTY_STORED);
    vi.mocked(adapter.save).mockImplementation(() => new Promise(() => undefined));
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} defaults={DEFAULTS} />);
    await settle(20);
    await fill(byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement, "学习中心");
    await click(saveButton());
    await settle(20);

    const tile = byTestId(view.host, "general-settings-page-logo-tile");
    expect(tile.getAttribute("aria-disabled")).toBe("true");
    await click(tile);
    const drop = dropEvent([new File([new Uint8Array(4)], "logo.png", { type: "image/png" })]);
    await dispatch(tile, drop);
    await settle(20);
    expect(pickerClick).not.toHaveBeenCalled();
    expect(view.host.querySelector("[data-logo-source='custom']")).toBeNull();
  });

  it("labels tile and reset, wires the error, and focuses upload after reset", async () => {
    const finishRead = holdFileReads();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={makeAdapter(EMPTY_STORED)} labels={labels} />);
    await settle(20);
    const tile = byTestId(view.host, "general-settings-page-logo-tile");
    expect(tile.getAttribute("aria-label")).toBe(`${labels.logo}：${labels.logoUploadAction ?? labels.logoUpload}`);

    await dispatch(tile, dropEvent([new File([new Uint8Array(4)], "logo.svg", { type: "image/svg+xml" })]));
    const [hintId, errorId] = (tile.getAttribute("aria-describedby") ?? "").split(" ");
    expect(document.getElementById(hintId ?? "")?.textContent).toBe(labels.logoHint);
    expect(document.getElementById(errorId ?? "")?.textContent).toBe(labels.logoInvalid);

    await dispatch(tile, dropEvent([new File([new Uint8Array(4)], "logo.png", { type: "image/png" })]));
    await finishRead("data:image/png;base64,AAAA");
    const remove = byTestId(view.host, "general-settings-page-logo-remove") as HTMLButtonElement;
    expect(remove.getAttribute("aria-label")).toBe(`${labels.resetToDefault ?? labels.logoRemove}：Logo`);
    remove.focus();
    await click(remove);
    await settle(30);
    expect(document.activeElement).toBe(byTestId(view.host, "general-settings-page-logo-tile"));
  });
});

describe("InfoTooltip align", () => {
  // 浮层已 portal 到 body、由 AnchoredPopover 定位:align 映射为 placement,不再靠居中工具类。
  it("aligns the portalled tooltip to the trigger's start when align is start", async () => {
    view = await mount(
      <InfoTooltip label="说明" align="start" testId="tip">
        说明
      </InfoTooltip>,
    );
    expect(document.querySelector("[data-test-id='tip-content']")).toBeNull();
    await click(byTestId(view.host, "tip"));
    const content = document.querySelector<HTMLElement>("[data-test-id='tip-content']");
    expect(content).not.toBeNull();
    expect(view.host.contains(content)).toBe(false);
    expect(content?.getAttribute("data-placement")).toBe("bottom-start");
    expect(content?.className).not.toContain("-translate-x-1/2");
  });
});
