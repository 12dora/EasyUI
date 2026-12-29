// @vitest-environment happy-dom
/**
 * 用户风险:明水印覆盖层被 display:none / visibility:hidden / opacity:0 藏起或被移出文档后无人知晓(只靠 antd 守自己的水印块),
 * 或同一次篡改被反复上报;藏起后不恢复;好的时候误报;关掉明水印后还在观察 / 监听。
 * 看门狗由 DOM 变动触发(MutationObserver,回调在微任务里),不推进任何定时器也必须发现篡改。
 * antd 部分(visible-mark)换成桩:只看 EasyWatermark 的看门狗编排。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";

vi.mock("./visible-mark", () => ({ VisibleMark: () => <i data-test-id="mark-stub" /> }));

import { EasyWatermark } from "./easy-watermark";
import { LAYER_WATCHDOG_FALLBACK_MS } from "./layer-watchdog";
import { DEFAULT_WATERMARK_SETTINGS } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identity = { name: "王小明" };
const ON = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true };

let view: MountedView | null = null;
const onTamper = vi.fn();

/** 只冲刷微任务(观察回调);不推进定时器。 */
async function tick(times = 1) {
  for (let round = 0; round < times; round += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function layer(): HTMLElement {
  return document.querySelector<HTMLElement>("[data-test-id='wm-visible']")!;
}

function tree(settings = ON) {
  return (
    <EasyWatermark settings={settings} identity={identity} onTamper={onTamper} testId="wm">
      <p>内容</p>
    </EasyWatermark>
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  onTamper.mockReset();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("明水印覆盖层看门狗", () => {
  it("完好时不报;挂载时关键显示属性写成行内 !important", async () => {
    view = await mount(tree());
    expect(layer().style.getPropertyPriority("opacity")).toBe("important");
    expect(layer().style.getPropertyPriority("visibility")).toBe("important");
    expect(layer().style.getPropertyPriority("display")).toBe("important");
    await tick(3);
    expect(onTamper).not.toHaveBeenCalled();
  });

  it.each([
    ["display", "none"],
    ["visibility", "hidden"],
    ["opacity", "0"],
  ])("%s:%s 被藏起 → 报 hidden 并恢复,同一次篡改只报一次", async (property, value) => {
    view = await mount(tree());
    const node = layer();
    node.style.setProperty(property, value);
    await tick();
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(layer()).toBe(node);
    expect(getComputedStyle(node).display).not.toBe("none");
    expect(getComputedStyle(node).visibility).not.toBe("hidden");
    expect(node.style.getPropertyValue("opacity")).toBe("1");
    await tick(2);
    expect(onTamper).toHaveBeenCalledTimes(1);
  });

  it("节点被移出文档 → 报 removed,同一个节点放回包裹层", async () => {
    view = await mount(tree());
    const node = layer();
    const wrapper = node.parentElement!;
    node.remove();
    await tick();
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(onTamper).toHaveBeenCalledWith("removed");
    expect(node.isConnected).toBe(true);
    expect(node.parentElement).toBe(wrapper);
  });

  it("恢复完好后再被篡改,再报一次", async () => {
    view = await mount(tree());
    layer().style.setProperty("display", "none");
    await tick();
    await tick();
    layer().style.setProperty("opacity", "0");
    await tick();
    expect(onTamper).toHaveBeenCalledTimes(2);
  });

  it("不给 onTamper 也恢复;明水印关掉后不再观察", async () => {
    view = await mount(
      <EasyWatermark settings={ON} identity={identity} testId="wm">
        <p>内容</p>
      </EasyWatermark>,
    );
    layer().style.setProperty("display", "none");
    await tick();
    expect(getComputedStyle(layer()).display).not.toBe("none");
    await view.rerender(tree(DEFAULT_WATERMARK_SETTINGS));
    expect(document.querySelector("[data-test-id='wm-visible']")).toBeNull();
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    await tick(2);
    expect(onTamper).not.toHaveBeenCalled();
  });

  it("页面回到前台时再查一次(观察器不可用时同样能恢复)", async () => {
    vi.stubGlobal("MutationObserver", undefined);
    try {
      view = await mount(tree());
      layer().style.setProperty("visibility", "hidden");
      await tick();
      expect(onTamper).not.toHaveBeenCalled();
      await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
      expect(onTamper).toHaveBeenCalledWith("hidden");
      expect(getComputedStyle(layer()).visibility).not.toBe("hidden");
    } finally {
      vi.unstubAllGlobals();
    }
  });

});

describe("明水印覆盖层看门狗:行内声明与兜底", () => {
  it("行内声明被删(此刻仍可见)也算篡改:当场写回 !important,之后插入的样式表藏不住它", async () => {
    view = await mount(tree());
    const node = layer();
    node.style.removeProperty("display");
    await tick();
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(node.style.getPropertyValue("display")).toBe("block");
    expect(node.style.getPropertyPriority("display")).toBe("important");
    const sheet = document.createElement("style");
    sheet.textContent = ".easy-watermark-visible { display: none !important; }";
    document.head.appendChild(sheet);
    try {
      await tick(2);
      expect(getComputedStyle(node).display).not.toBe("none");
    } finally {
      sheet.remove();
    }
  });

  it("去掉 !important(值不变)同样写回", async () => {
    view = await mount(tree());
    const node = layer();
    node.style.setProperty("opacity", "1");
    await tick();
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(node.style.getPropertyPriority("opacity")).toBe("important");
  });

  it("观察不到的改动靠 30 秒兜底写回;页面在后台时兜底暂停", async () => {
    vi.stubGlobal("MutationObserver", undefined);
    try {
      view = await mount(tree());
      const node = layer();
      node.style.removeProperty("visibility");
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
      await act(async () => void vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS * 2));
      expect(onTamper).not.toHaveBeenCalled();
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      await act(async () => void vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS));
      expect(onTamper).not.toHaveBeenCalled();
      await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
      expect(onTamper).toHaveBeenCalledTimes(1);
      node.style.removeProperty("visibility");
      await act(async () => void vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS));
      expect(onTamper).toHaveBeenCalledTimes(2);
      expect(node.style.getPropertyPriority("visibility")).toBe("important");
    } finally {
      Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
      vi.unstubAllGlobals();
    }
  });
});
