/**
 * 通用设置行为测试共用夹具:适配器、样例值、文件选择、手动 FileReader。
 * 只给测试用,不进任何导出入口。
 */
import { act } from "react";
import { vi } from "vitest";

import { byTestId } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";
import {
  type EnterpriseGeneralSettingsAdapter,
  type EnterpriseGeneralSettingsValue,
} from "./general-settings-surface";
import { resolveEnterpriseBrand } from "./general-settings-store";

export const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).generalSettings;

export const LOADED: EnterpriseGeneralSettingsValue = {
  titleZh: "学习工作台",
  titleEn: "Example Admin",
  subtitleZh: "企业学习",
  subtitleEn: "Enterprise learning",
  footerHtmlZh: "<strong>页脚</strong>",
  footerHtmlEn: "<strong>Footer</strong>",
  logoDataUrl: "data:image/png;base64,AAAA",
};

export function makeAdapter(value: EnterpriseGeneralSettingsValue = LOADED): EnterpriseGeneralSettingsAdapter {
  return {
    load: vi.fn().mockResolvedValue(value),
    save: vi.fn().mockImplementation((next: EnterpriseGeneralSettingsValue) => Promise.resolve(next)),
  };
}

export const HOST_LOGO = "/assets/brand/brand_logo.webp";

export const NO_CUSTOM_LOGO: EnterpriseGeneralSettingsValue = { ...LOADED, logoDataUrl: null };

/** Stand-in for a host shell: branding itself is how the package learns the default logo. */
export function HostShellProbe() {
  const brand = resolveEnterpriseBrand(null, "zh-CN", { title: "学习工作台", logoSrc: HOST_LOGO });
  return <span data-test-id="host-brand">{brand.title}</span>;
}

export function logoPreview(host: ParentNode): HTMLImageElement {
  return byTestId(host, "general-settings-page-logo-preview") as HTMLImageElement;
}

export function attachFile(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
}

/**
 * happy-dom, like a browser, refuses a scripted `value` write on a file input,
 * so the selection is modelled with an instance accessor: the test can seed a
 * fake path and observe whether the surface cleared it.
 */
export function trackNativeValue(input: HTMLInputElement, initial: string): () => string {
  let current = initial;
  Object.defineProperty(input, "value", {
    configurable: true,
    get: () => current,
    set: (next: string) => { current = String(next); },
  });
  return () => current;
}

export function pngOfSize(bytes: number): File {
  return new File([new Uint8Array(bytes)], "logo.png", { type: "image/png" });
}

/**
 * Reading a file is asynchronous in the browser too, but happy-dom resolves it
 * on its own schedule. This stand-in hands the test the moment the result lands,
 * which is the only way to act *between* the selection and the `load` event.
 */
export class ManualFileReader {
  static pending: ManualFileReader[] = [];
  result: string | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(_file: File): void {
    ManualFileReader.pending.push(this);
  }
  async finish(dataUrl: string): Promise<void> {
    this.result = dataUrl;
    await act(async () => { this.onload?.(); });
  }
  static last(): ManualFileReader {
    const reader = ManualFileReader.pending.at(-1);
    if (!reader) throw new Error("No file read was started");
    return reader;
  }
}
