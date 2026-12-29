// @vitest-environment happy-dom
/**
 * User risk: a rejected logo must say why; the preview must show the host default
 * while no custom logo is stored, and reset must return to that default.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastBus } from "../toast";
import { EnterpriseGeneralSettingsSurface } from "./general-settings-surface";
import { resetEnterpriseGeneralSettings } from "./general-settings-store";
import { byTestId, change, click, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";
import {
  HOST_LOGO,
  HostShellProbe,
  LOADED,
  NO_CUSTOM_LOGO,
  attachFile,
  labels,
  logoPreview,
  makeAdapter,
  pngOfSize,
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

describe("EnterpriseGeneralSettingsSurface logo files", () => {
  it("rejects a cropped logo above 128 KiB with the size label and keeps the stored logo", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const input = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    attachFile(input, pngOfSize(128 * 1024 + 1));
    await change(input);
    await settle(10);

    expect(view.host.textContent).toContain(labels.logoTooLarge);
    expect((byTestId(view.host, "general-settings-page-logo-preview") as HTMLImageElement).getAttribute("src")).toBe(LOADED.logoDataUrl);
  });

  it("rejects a non-image type with the invalid label", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const input = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    attachFile(input, new File([new Uint8Array(8)], "logo.svg", { type: "image/svg+xml" }));
    await change(input);
    await settle(10);

    expect(view.host.textContent).toContain(labels.logoInvalid);
    expect(view.host.textContent).not.toContain(labels.logoTooLarge);
  });

  it("accepts an allowed image and saves it as a data URL", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    const input = byTestId(view.host, "general-settings-page-logo-input") as HTMLInputElement;
    attachFile(input, new File([new Uint8Array([1, 2, 3, 4])], "logo.webp", { type: "image/webp" }));
    await change(input);
    await settle(20);

    const preview = byTestId(view.host, "general-settings-page-logo-preview") as HTMLImageElement;
    expect(preview.getAttribute("src")?.startsWith("data:image/webp;base64,")).toBe(true);

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    const saved = (adapter.save as unknown as { mock: { calls: Array<Array<{ logoDataUrl?: string }>> } }).mock.calls[0]?.[0];
    expect(saved?.logoDataUrl?.startsWith("data:image/webp;base64,")).toBe(true);
  });

  it("clears the logo to null when it is removed", async () => {
    const adapter = makeAdapter();
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    await click(byTestId(view.host, "general-settings-page-logo-remove"));
    await settle(10);
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-preview']")).toBeNull();

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    expect(adapter.save).toHaveBeenCalledWith({ ...LOADED, logoDataUrl: null });
  });
});

describe("EnterpriseGeneralSettingsSurface logo preview", () => {
  it("previews the host default logo, uncaptioned, while no custom logo is stored", async () => {
    const adapter = makeAdapter(NO_CUSTOM_LOGO);
    view = await mount(
      <EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} defaultLogoSrc={HOST_LOGO} />,
    );
    await settle(20);

    // Without this the administrator cannot see which logo the application is using.
    expect(logoPreview(view.host).getAttribute("src")).toBe(HOST_LOGO);
    expect(logoPreview(view.host).getAttribute("data-logo-source")).toBe("default");
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-caption']")).toBeNull();
    // 上传入口就是预览块本身(悬停显示动作),不再另设按钮。
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-upload']")).toBeNull();
    expect(byTestId(view.host, "general-settings-page-logo-tile").getAttribute("aria-label")).toBe("Logo：上传");
    // Nothing to remove: the default is not the administrator's to clear.
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-remove']")).toBeNull();
  });

  it("marks an uploaded logo as custom and returns to the default preview on remove", async () => {
    const adapter = makeAdapter();
    view = await mount(
      <EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} defaultLogoSrc={HOST_LOGO} />,
    );
    await settle(20);

    expect(logoPreview(view.host).getAttribute("src")).toBe(LOADED.logoDataUrl);
    expect(logoPreview(view.host).getAttribute("data-logo-source")).toBe("custom");
    expect(byTestId(view.host, "general-settings-page-logo-tile").getAttribute("aria-label")).toBe("Logo：更换");
    expect(byTestId(view.host, "general-settings-page-logo-remove").textContent).toBe("恢复默认");

    await click(byTestId(view.host, "general-settings-page-logo-remove"));
    await settle(10);

    // Reset means "back to the default logo", not "back to no preview at all".
    expect(logoPreview(view.host).getAttribute("src")).toBe(HOST_LOGO);
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-remove']")).toBeNull();

    await click(byTestId(view.host, "general-settings-page-save"));
    await settle(20);
    expect(adapter.save).toHaveBeenCalledWith({ ...LOADED, logoDataUrl: null });
  });

  it("learns the default logo from the host shell's brand fallback, without a prop", async () => {
    const adapter = makeAdapter(NO_CUSTOM_LOGO);
    view = await mount(
      <>
        <HostShellProbe />
        <EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />
      </>,
    );
    await settle(20);

    expect(logoPreview(view.host).getAttribute("src")).toBe(HOST_LOGO);
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-remove']")).toBeNull();
  });

  it("shows no preview when neither a custom nor a host logo is known", async () => {
    const adapter = makeAdapter(NO_CUSTOM_LOGO);
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} />);
    await settle(20);

    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-preview']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='general-settings-page-logo-caption']")).toBeNull();
  });
});
