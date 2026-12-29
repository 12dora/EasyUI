// @vitest-environment happy-dom
/**
 * 用户风险:管理员改了水印开关 / 样式却没存上(或存成旧值);密度滑块方向反了(向右反而更稀);预览与实际水印对不上;
 * 自定义文字超长仍能提交;服务端缺加密密钥时只看到一句「保存失败」;「还原」在没有还原口时也出现,或打开后
 * 上一张截图的结果还留着;非管理员也看到这张卡片;「显示范围」改了没存上、明水印关着时还露出、预览被范围影响。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EnterpriseAppearanceSettingsSurface } from "../../enterprise/appearance-settings-surface";
import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../../enterprise/behavior-test-utils";
import { createEnterpriseLabelCatalog } from "../../enterprise/label-catalog";
import { toastBus } from "../../toast";
import type { WatermarkAdapter, WatermarkResolution } from "../adapter";
import { DEFAULT_WATERMARK_SETTINGS, WATERMARK_VISIBLE_LIMITS, type WatermarkSettings } from "../types";
import { WatermarkSettingsCard } from "./watermark-settings-card";
import { DENSITY_LEVELS, densityFromGap, gapFromDensity } from "./watermark-style-fields";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 预览 = 生产覆盖层;happy-dom 没有 canvas,换成把收到的设置与文字行摊在属性上的桩,断言「预览用的就是草稿」。
vi.mock("../easy-watermark", async () => {
  const { watermarkLines } = await import("../content");
  return {
    EasyWatermark: ({ settings, identity, invisible, testId, children }: { settings: WatermarkSettings; identity: { name: string }; invisible?: boolean; testId?: string; children: unknown }) => (
      <div
        data-test-id={testId}
        data-opacity={settings.visibleOpacity}
        data-font-size={settings.visibleFontSize}
        data-gap={settings.visibleGap}
        data-invisible={String(invisible)}
      >
        <span data-test-id={`${testId}-lines`}>{watermarkLines(settings, identity, 0).filter((line) => !/\d{4}-\d{2}-\d{2}/.test(line)).join("")}</span>
        {children as never}
      </div>
    ),
  };
});

// 还原工具分包:桩组件,每次挂载记一个序号(重新打开 = 全新一份)。
let decoderMounts = 0;
vi.mock("../decoder", async () => {
  const { useState } = await import("react");
  return {
    WatermarkDecoder: ({ resolve, testId }: { resolve: (digits: string) => Promise<WatermarkResolution>; testId?: string }) => {
      const [mountNo] = useState(() => ++decoderMounts);
      return (
        <button type="button" data-test-id={testId} data-mount={mountNo} onClick={() => void resolve("123")}>
          decoder
        </button>
      );
    },
  };
});

let view: MountedView | null = null;

const STYLE = { visibleOpacity: 10, visibleFontSize: 16, visibleGap: 120 };

function adapterWith(initial: WatermarkSettings, save?: (next: WatermarkSettings) => Promise<WatermarkSettings>, resolve?: WatermarkAdapter["resolve"]) {
  return {
    loadSettings: vi.fn(async () => initial),
    saveSettings: vi.fn(save ?? (async (next: WatermarkSettings) => next)),
    loadSession: vi.fn(async () => null),
    subscribe: vi.fn(() => () => undefined),
    ...(resolve ? { resolve } : {}),
  } satisfies WatermarkAdapter;
}

async function show(adapter: WatermarkAdapter) {
  view = await mount(<WatermarkSettingsCard adapter={adapter} locale="zh-CN" previewIdentity={{ name: "王小明", username: "wangxm", employeeNumber: "ET-00123" }} />);
  await settle();
  return view.host;
}

/** rc-slider 读 `which` / `keyCode`。 */
const KEY_CODES = { ArrowLeft: 37, ArrowRight: 39 } as const;

function handleOf(sliderTestId: string): HTMLElement {
  const handle = document.querySelector(`[data-test-id='${sliderTestId}'] [role='slider']`);
  if (!(handle instanceof HTMLElement)) throw new Error(`Missing slider handle ${sliderTestId}`);
  return handle;
}

/** 在滑块手柄上按键(antd / rc-slider 的键盘操作)。 */
async function pressOn(sliderTestId: string, key: keyof typeof KEY_CODES) {
  const handle = handleOf(sliderTestId);
  await act(async () => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true });
    Object.defineProperty(event, "which", { value: KEY_CODES[key] });
    Object.defineProperty(event, "keyCode", { value: KEY_CODES[key] });
    handle.dispatchEvent(event);
  });
}

function preview(host: HTMLElement) {
  return byTestId(host, "watermark-settings-preview-mark");
}

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
}

beforeEach(() => {
  toastBus.clear();
  installReducedMotion();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  toastBus.clear();
});

describe("WatermarkSettingsCard — 开关与内容", () => {
  it("加载后显示已存的开关与内容;预览按草稿实时变化,且只开明水印", async () => {
    const host = await show(adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, includeAccount: true }));
    expect(byTestId(host, "watermark-settings-visible").getAttribute("aria-checked")).toBe("true");
    expect(byTestId(host, "watermark-settings-invisible").getAttribute("aria-checked")).toBe("false");
    expect((byTestId(host, "watermark-settings-include-account") as HTMLInputElement).checked).toBe(true);
    expect(byTestId(host, "watermark-settings-preview-mark-lines").textContent).toBe("王小明wangxm");
    expect(preview(host).getAttribute("data-invisible")).toBe("false");
    await click(byTestId(host, "watermark-settings-include-employee-tail"));
    await fill(byTestId(host, "watermark-settings-custom-text") as HTMLInputElement, "内部资料");
    expect(byTestId(host, "watermark-settings-preview-mark-lines").textContent).toBe("王小明wangxm0123内部资料");
  });

  it("明水印关闭:预览显示占位,样式组不出现", async () => {
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS));
    expect(byTestId(host, "watermark-settings-preview").textContent).toContain("明水印未开启");
    expect(host.querySelector("[data-test-id='watermark-settings-style']")).toBeNull();
    await click(byTestId(host, "watermark-settings-visible"));
    expect(host.querySelector("[data-test-id='watermark-settings-style']")).not.toBeNull();
  });

  it("显示范围:只在明水印开着时出现,选中项取已存值;预览不看它", async () => {
    const host = await show(adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, visibleScope: "public" }));
    expect(host.querySelector("[data-test-id='watermark-settings-visible-scope']")).toBeNull();
    await click(byTestId(host, "watermark-settings-visible"));
    const group = byTestId(host, "watermark-settings-visible-scope");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.textContent).toBe("全部仅外网");
    const options = Array.from(group.querySelectorAll("button"));
    expect(options.map((option) => option.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    // 预览照常画(范围只管显示在哪个网络区域)
    expect(preview(host).getAttribute("data-opacity")).toBe("10");
    await click(byTestId(host, "watermark-settings-visible"));
    expect(host.querySelector("[data-test-id='watermark-settings-visible-scope']")).toBeNull();
  });

  it("显示范围:改成「全部」后出现保存栏,保存整份 PUT 带上 visibleScope;放弃回到已存值", async () => {
    const adapter = adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, visibleScope: "public" });
    const host = await show(adapter);
    expect(host.querySelector("[data-test-id='watermark-settings-save']")).toBeNull();
    const pick = async (label: string) => {
      const option = Array.from(byTestId(host, "watermark-settings-visible-scope").querySelectorAll("button")).find((button) => button.textContent === label);
      if (!option) throw new Error(`Missing option ${label}`);
      await click(option);
    };
    await pick("全部");
    expect(byTestId(host, "watermark-settings-save")).not.toBeNull();
    expect(preview(host).getAttribute("data-gap")).toBe("120");
    await click(byTestId(host, "watermark-settings-discard"));
    expect(host.querySelector("[data-test-id='watermark-settings-save']")).toBeNull();
    await pick("全部");
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    expect(adapter.saveSettings).toHaveBeenCalledWith({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, visibleScope: "all" });
    expect(host.querySelector("[data-test-id='watermark-settings-save']")).toBeNull();
  });

  it("显示范围文案:英文为 Show in / Everywhere / Public network only", async () => {
    view = await mount(<WatermarkSettingsCard adapter={adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true })} locale="en" />);
    await settle();
    const group = byTestId(view.host, "watermark-settings-visible-scope");
    expect(group.textContent).toBe("EverywherePublic network only");
    expect(view.host.textContent).toContain("Show in");
  });
});

describe("WatermarkSettingsCard — 保存与校验", () => {
  it("没改动时不出现保存栏;改后保存整份设置(自定义文字去首尾空白)并提示", async () => {
    const adapter = adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, siteId: 3 });
    const host = await show(adapter);
    expect(host.querySelector("[data-test-id='watermark-settings-save']")).toBeNull();
    await click(byTestId(host, "watermark-settings-visible"));
    await fill(byTestId(host, "watermark-settings-custom-text") as HTMLInputElement, " 内部资料 ");
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    // siteId 的剥离在适配器(createPlatformWatermarkAdapter)里,卡片照常交整份草稿
    expect(adapter.saveSettings).toHaveBeenCalledWith({ ...DEFAULT_WATERMARK_SETTINGS, siteId: 3, visibleEnabled: true, customText: "内部资料" });
    expect(toastBus.getSnapshot().map((item) => item.message)).toContain("水印设置已保存");
    expect(host.querySelector("[data-test-id='watermark-settings-save']")).toBeNull();
  });

  it("放弃:草稿回到已存值,保存栏消失", async () => {
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS));
    await click(byTestId(host, "watermark-settings-visible"));
    expect(byTestId(host, "watermark-settings-visible").getAttribute("aria-checked")).toBe("true");
    await click(byTestId(host, "watermark-settings-discard"));
    expect(byTestId(host, "watermark-settings-visible").getAttribute("aria-checked")).toBe("false");
    expect(host.querySelector("[data-test-id='watermark-settings-save']")).toBeNull();
  });

  it("自定义文字超过 80 字:提示且点保存不提交", async () => {
    const adapter = adapterWith(DEFAULT_WATERMARK_SETTINGS);
    const host = await show(adapter);
    await fill(byTestId(host, "watermark-settings-custom-text") as HTMLInputElement, "字".repeat(81));
    expect(host.textContent).toContain("最多 80 个字");
    await click(byTestId(host, "watermark-settings-save"));
    expect(adapter.saveSettings).not.toHaveBeenCalled();
  });

  it("父级重渲染给了新的内联 adapter:不重新加载、不冲掉未存的草稿", async () => {
    const adapter = adapterWith(DEFAULT_WATERMARK_SETTINGS);
    const host = await show(adapter);
    await fill(byTestId(host, "watermark-settings-custom-text") as HTMLInputElement, "内部资料");
    await view!.rerender(<WatermarkSettingsCard adapter={{ ...adapter }} locale="zh-CN" />);
    await settle();
    expect(adapter.loadSettings).toHaveBeenCalledTimes(1);
    expect((byTestId(host, "watermark-settings-custom-text") as HTMLInputElement).value).toBe("内部资料");
  });

  it("按码点计长(80 个扩展区汉字可存);含零宽字符则提示且点保存不提交", async () => {
    const adapter = adapterWith(DEFAULT_WATERMARK_SETTINGS);
    const host = await show(adapter);
    await fill(byTestId(host, "watermark-settings-custom-text") as HTMLInputElement, "𠀀".repeat(80));
    expect(byTestId(host, "watermark-settings-save")).toBeTruthy();
    await fill(byTestId(host, "watermark-settings-custom-text") as HTMLInputElement, "内部​资料");
    expect(host.textContent).toContain("不能含制表符、零宽字符等不可见字符");
    await click(byTestId(host, "watermark-settings-save"));
    expect(adapter.saveSettings).not.toHaveBeenCalled();
  });

  it("加载中:状态区有可读名称", async () => {
    const adapter = { ...adapterWith(DEFAULT_WATERMARK_SETTINGS), loadSettings: () => new Promise<WatermarkSettings>(() => undefined) };
    view = await mount(<WatermarkSettingsCard adapter={adapter} locale="zh-CN" />);
    expect(byTestId(view.host, "watermark-settings-loading").getAttribute("aria-label")).toBe("正在加载水印设置");
  });

  it("服务端缺加密密钥(WATERMARK_ENVELOPE_KEY_REQUIRED):给出可操作的提示,草稿保留", async () => {
    const error = Object.assign(new Error("422"), { status: 422, detail: { code: "WATERMARK_ENVELOPE_KEY_REQUIRED", message: "invisible watermark requires the envelope key to be configured" } });
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS, async () => Promise.reject(error)));
    await click(byTestId(host, "watermark-settings-invisible"));
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    expect(byTestId(host, "watermark-settings-error").textContent).toContain("未配置加密密钥");
    expect(byTestId(host, "watermark-settings-invisible").getAttribute("aria-checked")).toBe("true");
  });

  it("其它保存失败:通用提示", async () => {
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS, async () => Promise.reject(new Error("boom"))));
    await click(byTestId(host, "watermark-settings-visible"));
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    expect(byTestId(host, "watermark-settings-error").textContent).toBe("水印设置保存失败，请重试");
  });

  it("服务端 422 设置不合规(自定义文字或样式数值):给出检查设置的提示", async () => {
    const error = Object.assign(new Error("422"), { status: 422, detail: { code: "VALIDATION_ERROR", field: "custom_text" } });
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS, async () => Promise.reject(error)));
    await click(byTestId(host, "watermark-settings-visible"));
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    expect(byTestId(host, "watermark-settings-error").textContent).toBe("水印设置无效，请检查后重试");
  });

  it("加载失败:提示 + 重试", async () => {
    const adapter = { ...adapterWith(DEFAULT_WATERMARK_SETTINGS), loadSettings: vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue(DEFAULT_WATERMARK_SETTINGS) };
    const host = await show(adapter);
    expect(byTestId(host, "watermark-settings-load-failed").textContent).toContain("水印设置加载失败");
    await click(byTestId(host, "watermark-settings-retry"));
    await settle();
    expect(host.querySelector("[data-test-id='watermark-settings-visible']")).not.toBeNull();
  });
});

describe("WatermarkSettingsCard — 样式滑块", () => {
  it("密度与间距互为反向:向右更密(间距更小),两端对上范围", () => {
    const { gap } = WATERMARK_VISIBLE_LIMITS;
    expect(densityFromGap(gap.max)).toBe(1);
    expect(densityFromGap(gap.min)).toBe(DENSITY_LEVELS);
    expect(gapFromDensity(1)).toBe(gap.max);
    expect(gapFromDensity(DENSITY_LEVELS)).toBe(gap.min);
    expect(gapFromDensity(densityFromGap(120))).toBe(120);
    expect(densityFromGap(gap.max + 100)).toBe(1);
  });

  it("深浅 / 字号 / 密度改动实时进预览,保存时整份 PUT 带上三项", async () => {
    const adapter = adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, ...STYLE, visibleEnabled: true });
    const host = await show(adapter);
    expect(preview(host).getAttribute("data-opacity")).toBe("10");
    await pressOn("watermark-settings-opacity", "ArrowRight");
    await pressOn("watermark-settings-font-size", "ArrowLeft");
    await pressOn("watermark-settings-density", "ArrowRight");
    expect(preview(host).getAttribute("data-opacity")).toBe("11");
    expect(preview(host).getAttribute("data-font-size")).toBe("15");
    // 密度向右一档 = 间距少一步
    expect(preview(host).getAttribute("data-gap")).toBe(String(120 - WATERMARK_VISIBLE_LIMITS.gap.step));
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    expect(adapter.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ visibleOpacity: 11, visibleFontSize: 15, visibleGap: 112 }));
  });

  it("密度的提示 / 读屏文字报实际间距,不是档位数", async () => {
    const host = await show(adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, ...STYLE, visibleEnabled: true }));
    expect(handleOf("watermark-settings-density").getAttribute("aria-valuetext")).toBe("间距 120px");
    await pressOn("watermark-settings-density", "ArrowRight");
    expect(handleOf("watermark-settings-density").getAttribute("aria-valuetext")).toBe(`间距 ${120 - WATERMARK_VISIBLE_LIMITS.gap.step}px`);
    expect(handleOf("watermark-settings-opacity").getAttribute("aria-valuetext")).toBe("10%");
  });

  it("数字框输入小数:取整后才进草稿,PUT 只带整数", async () => {
    const adapter = adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, ...STYLE, visibleEnabled: true });
    const host = await show(adapter);
    const box = byTestId(host, "watermark-settings-opacity-input") as HTMLInputElement;
    await fill(box, "12.6");
    await fill(byTestId(host, "watermark-settings-font-size-input") as HTMLInputElement, "18.2");
    expect(preview(host).getAttribute("data-opacity")).toBe("13");
    expect(preview(host).getAttribute("data-font-size")).toBe("18");
    await click(byTestId(host, "watermark-settings-save"));
    await settle();
    expect(adapter.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ visibleOpacity: 13, visibleFontSize: 18 }));
  });

  it("「恢复默认样式」只改草稿:三项回到缺省,不自动保存;已是缺省时不可点", async () => {
    const adapter = adapterWith({ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, visibleOpacity: 24, visibleFontSize: 28, visibleGap: 64 });
    const host = await show(adapter);
    await click(byTestId(host, "watermark-settings-reset-style"));
    expect(preview(host).getAttribute("data-opacity")).toBe(String(DEFAULT_WATERMARK_SETTINGS.visibleOpacity));
    expect(preview(host).getAttribute("data-font-size")).toBe(String(DEFAULT_WATERMARK_SETTINGS.visibleFontSize));
    expect(preview(host).getAttribute("data-gap")).toBe(String(DEFAULT_WATERMARK_SETTINGS.visibleGap));
    expect(adapter.saveSettings).not.toHaveBeenCalled();
    expect(byTestId(host, "watermark-settings-reset-style").hasAttribute("disabled")).toBe(true);
    expect(byTestId(host, "watermark-settings-save")).toBeTruthy();
  });
});

describe("WatermarkSettingsCard — 还原", () => {
  it("adapter 没有 resolve:标题行不出现「还原」", async () => {
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS));
    expect(host.querySelector("[data-test-id='watermark-settings-restore']")).toBeNull();
  });

  it("「还原」打开 xl 对话框并按需加载还原工具;resolve 交给 adapter;Esc 关闭,再打开是全新一份", async () => {
    const resolve = vi.fn(async () => ({ valid: true, version: 1, siteId: 0, siteMatch: true, wmId: 1, minute: 0, time: "2026-01-01T00:00:00Z", user: null }));
    const host = await show(adapterWith(DEFAULT_WATERMARK_SETTINGS, undefined, resolve));
    const button = byTestId(host, "watermark-settings-restore");
    expect(button.textContent).toBe("还原");
    expect(document.querySelector("[data-test-id='watermark-settings-restore-dialog']")).toBeNull();
    await click(button);
    await settle();
    const dialog = byTestId(document.body, "watermark-settings-restore-dialog");
    expect(byTestId(dialog, "watermark-settings-restore-dialog-title").textContent).toBe("水印还原");
    expect(dialog.querySelector("[role='dialog']")?.className).toContain("max-w-5xl");
    const decoder = byTestId(dialog, "watermark-settings-restore-dialog-decoder");
    const firstMount = decoder.getAttribute("data-mount");
    await click(decoder);
    expect(resolve).toHaveBeenCalledWith("123");
    await pressEscape();
    await settle();
    expect(document.querySelector("[data-test-id='watermark-settings-restore-dialog']")).toBeNull();
    await click(button);
    await settle();
    expect(byTestId(document.body, "watermark-settings-restore-dialog-decoder").getAttribute("data-mount")).not.toBe(firstMount);
  });
});

describe("外观页的水印插槽", () => {
  const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "应用", appDescription: "" }).appearanceSettings;

  it("只有管理员才渲染插槽内容", async () => {
    const slot = <div data-test-id="watermark-slot" />;
    view = await mount(<EnterpriseAppearanceSettingsSurface labels={labels} watermark={slot} />);
    expect(view.host.querySelector("[data-test-id='watermark-slot']")).toBeNull();
    await view.rerender(<EnterpriseAppearanceSettingsSurface labels={labels} canManageGlobal watermark={slot} />);
    expect(view.host.querySelector("[data-test-id='watermark-slot']")).not.toBeNull();
  });
});
