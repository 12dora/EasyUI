// @vitest-environment happy-dom
/**
 * User risk: the brand is read once for the whole app. A missed fallback shows
 * an empty topbar; a missed event leaves the old name up until a full reload.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EnterpriseGeneralSettingsValue } from "./general-settings-surface";
import {
  primeEnterpriseGeneralSettings,
  resetEnterpriseGeneralSettings,
  resolveEnterpriseBrand,
  resolveEnterpriseFooterHtml,
  resolveEnterpriseShowFooter,
  useEnterpriseGeneralSettings,
  useEnterpriseShowFooter,
} from "./general-settings-store";
import { mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SETTINGS: EnterpriseGeneralSettingsValue = {
  titleZh: "学习工作台",
  titleEn: "Example Admin",
  subtitleZh: "企业学习",
  subtitleEn: "Enterprise learning",
  footerHtmlZh: "<span>中文页脚</span>",
  footerHtmlEn: "<span>English footer</span>",
  logoDataUrl: "data:image/png;base64,AAAA",
};

const EMPTY: EnterpriseGeneralSettingsValue = {
  titleZh: "",
  titleEn: "",
  subtitleZh: "",
  subtitleEn: "",
  footerHtmlZh: "",
  footerHtmlEn: "",
  logoDataUrl: null,
};

let view: MountedView | null = null;

function BrandProbe({ load }: { load: () => Promise<EnterpriseGeneralSettingsValue> }) {
  const { settings, error } = useEnterpriseGeneralSettings(load);
  const brand = resolveEnterpriseBrand(settings, "zh-CN", { title: "默认名称" });
  return <p data-test-id="probe">{error ? "error" : brand.title}</p>;
}

beforeEach(() => {
  resetEnterpriseGeneralSettings();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  resetEnterpriseGeneralSettings();
  vi.restoreAllMocks();
});

describe("resolveEnterpriseBrand", () => {
  it("falls back per field when the setting is missing or blank", () => {
    expect(resolveEnterpriseBrand(null, "zh-CN", { title: "默认名称" })).toEqual({
      title: "默认名称",
      subtitle: null,
      logoSrc: null,
    });
    expect(resolveEnterpriseBrand(EMPTY, "en", { title: "Fallback", subtitle: "Sub", logoSrc: "/logo.webp" })).toEqual({
      title: "Fallback",
      subtitle: "Sub",
      logoSrc: "/logo.webp",
    });
  });

  it("prefers the configured per-locale values and the uploaded logo", () => {
    expect(resolveEnterpriseBrand(SETTINGS, "zh-CN", { title: "默认名称", logoSrc: "/logo.webp" })).toEqual({
      title: "学习工作台",
      subtitle: "企业学习",
      logoSrc: "data:image/png;base64,AAAA",
    });
    expect(resolveEnterpriseBrand(SETTINGS, "en", { title: "Fallback" }).title).toBe("Example Admin");
  });
});

describe("resolveEnterpriseFooterHtml", () => {
  it("returns the html for the locale and undefined when nothing is configured", () => {
    expect(resolveEnterpriseFooterHtml(SETTINGS, "zh-CN")).toBe("<span>中文页脚</span>");
    expect(resolveEnterpriseFooterHtml(SETTINGS, "en")).toBe("<span>English footer</span>");
    expect(resolveEnterpriseFooterHtml(EMPTY, "zh-CN")).toBeUndefined();
    expect(resolveEnterpriseFooterHtml(null, "en")).toBeUndefined();
  });
});

describe("useEnterpriseGeneralSettings", () => {
  it("loads once for several consumers and re-renders on the update event", async () => {
    const load = vi.fn().mockResolvedValue(SETTINGS);
    view = await mount(
      <>
        <BrandProbe load={load} />
        <BrandProbe load={load} />
      </>,
    );
    await settle(20);
    expect(load).toHaveBeenCalledTimes(1);
    expect(view.host.textContent).toBe("学习工作台学习工作台");

    await act(async () => primeEnterpriseGeneralSettings({ ...SETTINGS, titleZh: "培训中心" }));
    await settle(20);
    expect(view.host.textContent).toBe("培训中心培训中心");
  });

  it("keeps a saved value when the GET it raced with resolves afterwards", async () => {
    let resolveLoad: (value: EnterpriseGeneralSettingsValue) => void = () => undefined;
    const load = vi.fn(
      () => new Promise<EnterpriseGeneralSettingsValue>((resolve) => { resolveLoad = resolve; }),
    );
    view = await mount(
      <>
        <BrandProbe load={load} />
        <BrandProbe load={load} />
      </>,
    );
    await settle(10);

    await act(async () => primeEnterpriseGeneralSettings({ ...SETTINGS, titleZh: "已保存" }));
    await settle(10);
    expect(view.host.textContent).toBe("已保存已保存");

    await act(async () => { resolveLoad({ ...SETTINGS, titleZh: "旧名称" }); });
    await settle(20);
    expect(view.host.textContent).toBe("已保存已保存");

    // The shared cache must be primed too, or the next mount re-reads the stale name.
    const later = vi.fn().mockResolvedValue({ ...SETTINGS, titleZh: "旧名称" });
    await view.rerender(<BrandProbe load={later} />);
    await settle(20);
    expect(later).not.toHaveBeenCalled();
    expect(view.host.textContent).toBe("已保存");
  });

  it("does not report an error when the GET a save abandoned rejects afterwards", async () => {
    let rejectLoad: (reason: unknown) => void = () => undefined;
    const load = vi.fn(
      () => new Promise<EnterpriseGeneralSettingsValue>((_resolve, reject) => { rejectLoad = reject; }),
    );
    view = await mount(<BrandProbe load={load} />);
    await settle(10);

    await act(async () => primeEnterpriseGeneralSettings({ ...SETTINGS, titleZh: "已保存" }));
    await settle(10);

    await act(async () => { rejectLoad(new Error("offline")); });
    await settle(20);
    expect(view.host.textContent).toBe("已保存");
  });

  it("abandons an in-flight request on reset so the next consumer refetches", async () => {
    let resolveLoad: (value: EnterpriseGeneralSettingsValue) => void = () => undefined;
    const load = vi.fn(
      () => new Promise<EnterpriseGeneralSettingsValue>((resolve) => { resolveLoad = resolve; }),
    );
    view = await mount(<BrandProbe load={load} />);
    await settle(10);

    resetEnterpriseGeneralSettings();
    await act(async () => { resolveLoad({ ...SETTINGS, titleZh: "旧名称" }); });
    await settle(20);

    const second = vi.fn().mockResolvedValue({ ...SETTINGS, titleZh: "新名称" });
    await view.rerender(<BrandProbe load={second} />);
    await settle(20);
    expect(second).toHaveBeenCalledTimes(1);
    expect(view.host.textContent).toBe("新名称");
  });

  it("hands a later successful GET to a consumer whose own request failed", async () => {
    // The topbar and the footer read the same settings. When the topbar mounts
    // during an outage and the footer's later request succeeds, the topbar must
    // re-brand too — otherwise half the shell stays on the fallback name until
    // the user reloads the page.
    const failing = vi.fn().mockRejectedValue(new Error("offline"));
    view = await mount(<BrandProbe load={failing} />);
    await settle(20);
    expect(view.host.textContent).toBe("error");

    // The first probe keeps the same `load`, so its effect does not re-run: the
    // only thing that can rescue it is the second probe's result.
    const succeeding = vi.fn().mockResolvedValue(SETTINGS);
    await view.rerender(
      <>
        <BrandProbe load={failing} />
        <BrandProbe load={succeeding} />
      </>,
    );
    await settle(20);
    expect(failing).toHaveBeenCalledTimes(1);
    expect(succeeding).toHaveBeenCalledTimes(1);
    expect(view.host.textContent).toBe("学习工作台学习工作台");
  });

  it("reports a load failure instead of caching it", async () => {
    const load = vi.fn().mockRejectedValue(new Error("offline"));
    view = await mount(<BrandProbe load={load} />);
    await settle(20);
    expect(view.host.textContent).toBe("error");

    const second = vi.fn().mockResolvedValue(SETTINGS);
    await view.rerender(<BrandProbe load={second} />);
    await settle(20);
    expect(second).toHaveBeenCalledTimes(1);
    expect(view.host.textContent).toBe("学习工作台");
  });
});

function ShowFooterProbe({ load }: { load: () => Promise<EnterpriseGeneralSettingsValue> }) {
  const showFooter = useEnterpriseShowFooter(load);
  return <p data-test-id="footer-probe">{showFooter ? "show" : "hide"}</p>;
}

describe("showFooter (global footer switch)", () => {
  it("treats a missing field, unknown settings and an explicit true as show", () => {
    expect(resolveEnterpriseShowFooter(null)).toBe(true);
    expect(resolveEnterpriseShowFooter(EMPTY)).toBe(true);
    expect(resolveEnterpriseShowFooter({ ...EMPTY, showFooter: true })).toBe(true);
    expect(resolveEnterpriseShowFooter({ ...EMPTY, showFooter: false })).toBe(false);
  });

  it("normalises a loaded value without the field to showFooter: true", async () => {
    let seen: EnterpriseGeneralSettingsValue | null = null;
    function Capture() {
      const { settings } = useEnterpriseGeneralSettings(load);
      seen = settings;
      return null;
    }
    const load = vi.fn().mockResolvedValue(SETTINGS);
    view = await mount(<Capture />);
    await settle(20);
    expect(seen).toEqual({ ...SETTINGS, showFooter: true });
  });

  it("stays shown while loading and when the load fails", async () => {
    const load = vi.fn().mockRejectedValue(new Error("offline"));
    view = await mount(<ShowFooterProbe load={load} />);
    expect(view.host.textContent).toBe("show");
    await settle(20);
    expect(view.host.textContent).toBe("show");
  });

  it("hides the footer as soon as a save primes showFooter: false", async () => {
    const load = vi.fn().mockResolvedValue({ ...SETTINGS, showFooter: true });
    view = await mount(<ShowFooterProbe load={load} />);
    await settle(20);
    expect(view.host.textContent).toBe("show");
    await act(async () => primeEnterpriseGeneralSettings({ ...SETTINGS, showFooter: false }));
    expect(view.host.textContent).toBe("hide");
    // A primed value without the field is normalised back to "show".
    await act(async () => primeEnterpriseGeneralSettings(SETTINGS));
    expect(view.host.textContent).toBe("show");
  });
});
