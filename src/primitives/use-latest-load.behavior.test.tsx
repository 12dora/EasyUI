// @vitest-environment happy-dom
/**
 * 用户风险:设置页的加载 / 保存在页面切换、适配器更换后才返回,旧结果盖掉新结果,
 * 或离开页面后还在 PUT、弹「已保存」。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toastBus } from "../toast";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkSettings } from "../watermark/types";
import { useWatermarkSettingsController, type WatermarkSettingsController } from "../watermark/settings/watermark-settings-controller";
import { useSiteAppearanceController, type SiteAppearanceController } from "../enterprise/appearance/site-appearance-controller";
import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EnterpriseGeneralSettingsSurface, type EnterpriseGeneralSettingsAdapter, type EnterpriseGeneralSettingsValue } from "../enterprise/general-settings-surface";
import { resetEnterpriseGeneralSettings } from "../enterprise/general-settings-store";
import { labels, LOADED, makeAdapter } from "../enterprise/general-settings-test-support";
import { useLatestLoad, type LatestLoad } from "./use-latest-load";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: Error): void;
}

function defer<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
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

describe("useLatestLoad", () => {
  it("a new round expires the previous one; unmount expires the current one", async () => {
    let latest: LatestLoad | null = null;
    function Probe() {
      latest = useLatestLoad();
      return null;
    }
    view = await mount(<Probe />);
    const first = latest!.begin();
    const second = latest!.begin();
    expect(first.aborted).toBe(true);
    expect(second.aborted).toBe(false);
    await view.unmount();
    view = null;
    expect(second.aborted).toBe(true);
  });
});

describe("general settings surface", () => {
  it("applies only the latest load when the adapter is swapped mid-flight", async () => {
    const slow = defer<EnterpriseGeneralSettingsValue>();
    const stale: EnterpriseGeneralSettingsAdapter = { load: vi.fn(() => slow.promise), save: vi.fn() };
    const fresh = makeAdapter({ ...LOADED, titleZh: "新标题" });
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={stale} labels={labels} />);
    await settle(20);
    await view.rerender(<EnterpriseGeneralSettingsSurface adapter={fresh} labels={labels} />);
    await settle(20);
    await act(async () => slow.resolve({ ...LOADED, titleZh: "旧标题" }));
    expect((byTestId(view.host, "general-settings-page-title-zh") as HTMLInputElement).value).toBe("新标题");
  });

  it("shows no failure toast when a load rejects after unmount", async () => {
    const pending = defer<EnterpriseGeneralSettingsValue>();
    const adapter: EnterpriseGeneralSettingsAdapter = { load: vi.fn(() => pending.promise), save: vi.fn() };
    view = await mount(<EnterpriseGeneralSettingsSurface adapter={adapter} labels={labels} feedbackMode="toast" />);
    await settle(20);
    await view.unmount();
    view = null;
    await act(async () => pending.reject(new Error("late")));
    expect(toastBus.getSnapshot()).toHaveLength(0);
  });
});

describe("site appearance controller", () => {
  const messages = { globalSaved: "已保存", globalSaveFailed: "保存失败" };
  let controller: SiteAppearanceController | null = null;

  function Harness({ adapter }: { adapter: EnterpriseGeneralSettingsAdapter }) {
    controller = useSiteAppearanceController(adapter, messages);
    return null;
  }

  it("keeps the newest reload when an older one resolves last", async () => {
    const first = defer<EnterpriseGeneralSettingsValue>();
    const second = defer<EnterpriseGeneralSettingsValue>();
    const load = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const adapter: EnterpriseGeneralSettingsAdapter = { load, save: vi.fn() };
    view = await mount(<Harness adapter={adapter} />);
    await settle(20);
    await act(async () => { void controller!.reload(); });
    await act(async () => second.resolve({ ...LOADED, titleZh: "新" }));
    await act(async () => first.resolve({ ...LOADED, titleZh: "旧" }));
    expect(controller!.value?.titleZh).toBe("新");
  });

  it("drops queued patches and stays silent once the page is unmounted", async () => {
    const release = defer<EnterpriseGeneralSettingsValue>();
    const load = vi.fn().mockResolvedValueOnce(LOADED).mockReturnValueOnce(release.promise).mockResolvedValue(LOADED);
    const save = vi.fn((next: EnterpriseGeneralSettingsValue) => Promise.resolve(next));
    view = await mount(<Harness adapter={{ load, save }} />);
    await settle(20);
    await act(async () => {
      controller!.save({ showFooter: false });
      controller!.save({ appearanceLocked: true });
    });
    await view.unmount();
    view = null;
    await act(async () => release.resolve(LOADED));
    await settle(20);
    expect(save).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(2);
    expect(toastBus.getSnapshot()).toHaveLength(0);
  });
});

describe("watermark settings controller", () => {
  let controller: WatermarkSettingsController | null = null;

  function Harness({ adapter }: { adapter: { loadSettings(): Promise<WatermarkSettings>; saveSettings(next: WatermarkSettings): Promise<WatermarkSettings> } }) {
    controller = useWatermarkSettingsController(adapter, "已保存");
    return null;
  }

  it("ignores a load that resolves after a newer retry", async () => {
    const first = defer<WatermarkSettings>();
    const second = defer<WatermarkSettings>();
    const loadSettings = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    view = await mount(<Harness adapter={{ loadSettings, saveSettings: vi.fn() }} />);
    await settle(20);
    await act(async () => { void controller!.reload(); });
    await act(async () => second.resolve({ ...DEFAULT_WATERMARK_SETTINGS, customText: "新" }));
    await act(async () => first.resolve({ ...DEFAULT_WATERMARK_SETTINGS, customText: "旧" }));
    expect(controller!.value?.customText).toBe("新");
    expect(controller!.draft?.customText).toBe("新");
  });
});
