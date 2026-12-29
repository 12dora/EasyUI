// @vitest-environment happy-dom
/**
 * 用户风险:设置卡片预览框里叠着站点自己的明水印,管理员看到的不是草稿(「所见即所得」不成立);
 * 让位后框外也被挖空;预览关掉(明水印未开启)时站点水印仍压在「未开启」提示上;没有站点水印的宿主里预览出错。
 * antd 部分(visible-mark)换成桩。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../../enterprise/behavior-test-utils";

vi.mock("../visible-mark", () => ({ VisibleMark: () => <i data-test-id="mark-stub" /> }));

import { EasyWatermark } from "../easy-watermark";
import { DEFAULT_WATERMARK_SETTINGS } from "../types";
import { WATERMARK_SETTINGS_LABEL_CATALOG } from "./watermark-settings-labels";
import { WatermarkSettingsPreview } from "./watermark-settings-preview";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = WATERMARK_SETTINGS_LABEL_CATALOG["zh-CN"];
const identity = { name: "王小明" };
const SITE = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true };

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) } as DOMRect;
}

let view: MountedView | null = null;

async function frames() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(40);
  });
}

function preview(visibleEnabled: boolean) {
  return <WatermarkSettingsPreview labels={labels} draft={{ ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled }} identity={identity} testId="card" />;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.dataset.testId === "site-visible") return rect(0, 0, 1000, 800);
    // 预览框 = 带 border 的那个 div(预览根的第二个子节点)
    if (this.classList.contains("h-56")) return rect(500, 120, 400, 224);
    return rect(0, 0, 0, 0);
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("设置卡片预览 × 站点明水印", () => {
  it("站点明水印在预览框让位,框内只有草稿的覆盖层;框外照常铺满", async () => {
    view = await mount(
      <EasyWatermark settings={SITE} identity={identity} testId="site">
        <div>{preview(true)}</div>
      </EasyWatermark>,
    );
    await frames();
    const site = byTestId(view.host, "site-visible");
    expect(site.style.getPropertyValue("clip-path")).toContain("500px 120px, 900px 120px, 900px 344px, 500px 344px, 500px 120px");
    // 草稿覆盖层在框内、没被挖洞
    const draftLayer = byTestId(view.host, "card-preview-mark-visible");
    expect(byTestId(view.host, "card-preview").contains(draftLayer)).toBe(true);
    expect(draftLayer.style.getPropertyValue("clip-path")).toBe("");
    // 站点覆盖层不在预览里:预览框内只有一层明水印
    expect(byTestId(view.host, "card-preview").querySelectorAll(".easy-watermark-visible")).toHaveLength(1);
  });

  it("明水印未开启的预览(只有提示)同样让位", async () => {
    view = await mount(
      <EasyWatermark settings={SITE} identity={identity} testId="site">
        <div>{preview(false)}</div>
      </EasyWatermark>,
    );
    await frames();
    expect(byTestId(view.host, "site-visible").style.getPropertyValue("clip-path")).toContain("500px 120px");
    expect(byTestId(view.host, "card-preview").textContent).toContain(labels.previewOff);
  });

  it("预览撤掉后站点明水印复原整层", async () => {
    view = await mount(
      <EasyWatermark settings={SITE} identity={identity} testId="site">
        <div>{preview(true)}</div>
      </EasyWatermark>,
    );
    await frames();
    await view.rerender(
      <EasyWatermark settings={SITE} identity={identity} testId="site">
        <div />
      </EasyWatermark>,
    );
    expect(byTestId(view.host, "site-visible").style.getPropertyValue("clip-path")).toBe("");
  });

  it("没有站点水印(陈列站)时预览照常渲染", async () => {
    view = await mount(preview(true));
    await frames();
    expect(byTestId(view.host, "card-preview-mark-visible").style.getPropertyValue("clip-path")).toBe("");
  });
});
