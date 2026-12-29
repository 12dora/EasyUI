// @vitest-environment happy-dom
/**
 * In-flight save must lock the form; a logo read that lands after remove must be ignored;
 * Save stays disabled until the picked logo has been read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastBus } from "../toast";
import {
  EnterpriseGeneralSettingsSurface,
  type EnterpriseGeneralSettingsAdapter,
  type EnterpriseGeneralSettingsValue,
} from "./general-settings-surface";
import { resetEnterpriseGeneralSettings } from "./general-settings-store";
import { byTestId, change, click, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import {
  LOADED,
  ManualFileReader,
  attachFile,
  labels,
  makeAdapter,
  trackNativeValue,
} from "./general-settings-test-support";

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

describe("EnterpriseGeneralSettingsSurface in-flight safety", () => {
  it("clears the native file selection so the same logo can be picked again", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const input = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    const nativeValue = trackNativeValue(input, "C:\\fakepath\\logo.webp");
    attachFile(input, new File([new Uint8Array([1, 2, 3, 4])], "logo.webp", { type: "image/webp" }));
    await change(input);
    await settle(20);
    expect(nativeValue()).toBe("");

    // Removing must clear it too, otherwise re-selecting the same file is a no-op.
    input.value = "C:\\fakepath\\logo.webp";
    await click(byTestId(view.host, "general-settings-page-logo-remove"));
    await settle(10);
    expect(nativeValue()).toBe("");
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-preview']")).toBeNull();

    await change(input);
    await settle(20);
    expect((byTestId(view.host, "general-settings-page-logo-preview") as HTMLImageElement).getAttribute("src")?.startsWith("data:image/webp;base64,")).toBe(true);
  });

  it("disables the whole form while saving so an in-flight save cannot discard an edit", async () => {
    let resolveSave: (value: EnterpriseGeneralSettingsValue) => void = () => undefined;
    const adapter = {
      load: vi.fn().mockResolvedValue(LOADED),
      save: vi.fn().mockImplementation(
        () => new Promise<EnterpriseGeneralSettingsValue>((resolve) => { resolveSave = resolve; }),
      ),
    } as unknown as EnterpriseGeneralSettingsAdapter;

    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} feedbackMode="toast" />);
    await settle(20);

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(10);
    const locked = [
      "general-settings-page-title-zh",
      "general-settings-page-subtitle-zh",
      "general-settings-page-footer-html-zh",
      "general-settings-page-logo-input",
      "general-settings-page-logo-remove",
      "general-settings-page-save",
      "general-settings-page-refresh",
    ];
    for (const testId of locked) {
      expect([testId, (byTestId(view.host, testId) as HTMLInputElement).disabled]).toEqual([testId, true]);
    }

    resolveSave(LOADED);
    await settle(20);
    expect((byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement).disabled).toBe(false);
  });
});

describe("EnterpriseGeneralSettingsSurface logo read race", () => {
  beforeEach(() => {
    ManualFileReader.pending = [];
    vi.stubGlobal("FileReader", ManualFileReader);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("holds Save until the picked logo has been read, then saves the new logo", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const input = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    attachFile(input, new File([new Uint8Array([1, 2, 3, 4])], "logo.webp", { type: "image/webp" }));
    await change(input);
    await settle(10);

    // Saving now would send the previous logo and look like the upload was lost.
    const save = byTestId(view.host, "general-settings-page-save") as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await click(save);
    await settle(10);
    expect(adapter.save).not.toHaveBeenCalled();

    await ManualFileReader.last().finish("data:image/webp;base64,BBBB");
    await settle(10);
    expect((byTestId(view.host, "general-settings-page-save") as HTMLButtonElement).disabled).toBe(false);

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    expect(adapter.save).toHaveBeenCalledWith({ ...LOADED, logoDataUrl: "data:image/webp;base64,BBBB" });
  });

  it("ignores a read that lands after the logo was removed", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const input = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    attachFile(input, new File([new Uint8Array([1, 2, 3, 4])], "logo.webp", { type: "image/webp" }));
    await change(input);
    await settle(10);

    await click(byTestId(view.host, "general-settings-page-logo-remove"));
    await settle(10);
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-preview']")).toBeNull();

    // The abandoned read must neither restore a preview nor re-lock Save.
    await ManualFileReader.last().finish("data:image/webp;base64,BBBB");
    await settle(10);
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-preview']")).toBeNull();
    expect((byTestId(view.host, "general-settings-page-save") as HTMLButtonElement).disabled).toBe(false);

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    expect(adapter.save).toHaveBeenCalledWith({ ...LOADED, logoDataUrl: null });
  });
});
