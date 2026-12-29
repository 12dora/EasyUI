// @vitest-environment happy-dom
/**
 * 用户风险:包住外壳后覆盖层没铺到外壳上(或把外壳挤下去);打印纸面里的水印没画好就弹打印框(印出来没有水印);
 * 打印页把隐水印也挂上;antd 画不出来时打印一直等。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { EnterpriseAppFrame } from "../enterprise/app-frame";
import { PrintDocument } from "../print/print-document";
import { sheetSettled } from "../print/print-ready";
import type { AppShellNav } from "../shell/AppShell";
import { EasyWatermark } from "./easy-watermark";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkBinding } from "./types";
import { VisibleMark } from "./visible-mark";
import { resolveWatermarkStyle } from "./watermark-style";

const mounted = vi.fn();
vi.mock("./invisible-layers", () => ({
  mountInvisibleLayer: async (options: unknown) => {
    mounted(options);
    return { destroy: () => undefined };
  },
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const nav: AppShellNav = { model: { groups: [] }, openPanelId: null, onOpenPanel: () => undefined, onBack: () => undefined, pathKey: "/app" };

const binding: WatermarkBinding = {
  settings: { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, invisibleEnabled: true },
  identity: { name: "王小明" },
  session: { wmId: 42, siteId: 0, serverTime: new Date().toISOString(), minute: 0, payloadDigits: "001234567890123456789012" },
};

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute("data-color-scheme");
  mounted.mockReset();
});

describe("宿主包住外壳挂水印", () => {
  it("包裹 EnterpriseAppFrame:外壳根节点仍是包裹层的第一个子节点,明水印覆盖层在其后;隐水印随之挂上", async () => {
    view = await mount(
      <EasyWatermark {...binding} className="h-full" testId="wm">
        <EnterpriseAppFrame testId="shell" brand="品牌" nav={nav} footer={null}>
          <p>内容</p>
        </EnterpriseAppFrame>
      </EasyWatermark>,
    );
    await settle();
    const wrapper = byTestId(view.host, "wm");
    expect(wrapper.classList.contains("relative")).toBe(true);
    expect(wrapper.firstElementChild).toBe(byTestId(view.host, "shell"));
    const layer = byTestId(view.host, "wm-visible");
    expect(layer.parentElement).toBe(wrapper);
    expect(layer.classList.contains("easy-watermark-visible")).toBe(true);
    expect(mounted).toHaveBeenCalledTimes(1);
  });
});

describe("打印纸面挂水印", () => {
  it("包住纸面内容:覆盖层在纸面里,画好前纸面不算落定(打印会等);invisible={false} 不挂隐水印", async () => {
    view = await mount(
      <PrintDocument title="报表" ready={false} autoPrint={false} testId="doc">
        <EasyWatermark {...binding} invisible={false} testId="doc-wm">
          <p>正文</p>
        </EasyWatermark>
      </PrintDocument>,
    );
    const sheet = byTestId(view.host, "doc-sheet");
    const layer = byTestId(sheet, "doc-wm-visible");
    expect(layer.classList.contains("easy-watermark-visible")).toBe(true);
    expect(sheetSettled(sheet)).toBe(false);
    await settle(3_000);
    expect(sheetSettled(sheet)).toBe(true);
    expect(mounted).not.toHaveBeenCalled();
  });
});

describe("antd 适配(VisibleMark)", () => {
  it("antd 容器绝对定位铺满、不吃指针;画不出来(无 canvas)也在等待上限后放行", async () => {
    const onDrawn = vi.fn();
    view = await mount(<VisibleMark lines={["王小明"]} style={resolveWatermarkStyle("light")} onDrawn={onDrawn} />);
    const container = view.host.firstElementChild?.firstElementChild as HTMLElement;
    expect(container.style.position).toBe("absolute");
    expect(container.style.pointerEvents).toBe("none");
    await settle(3_000);
    expect(onDrawn).toHaveBeenCalled();
  });
});

describe("真实 VisibleMark 的 aria-busy", () => {
  it("只改配色(文字不变):aria-busy 重新挂上,并在重新画好(等待上限)后撤掉", async () => {
    const settings = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, invisibleEnabled: false };
    view = await mount(<EasyWatermark settings={settings} identity={binding.identity} testId="wm" />);
    await settle(3_000);
    const layer = byTestId(view.host, "wm-visible");
    expect(layer.hasAttribute("aria-busy")).toBe(false);
    await act(async () => {
      document.documentElement.setAttribute("data-color-scheme", "dark");
      await Promise.resolve();
    });
    expect(layer.getAttribute("aria-busy")).toBe("true");
    await settle(3_000);
    expect(layer.hasAttribute("aria-busy")).toBe(false);
  }, 15_000);
});
