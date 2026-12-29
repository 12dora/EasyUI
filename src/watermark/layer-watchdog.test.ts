// @vitest-environment happy-dom
/**
 * 用户风险:明水印 / 隐水印两个看门狗各写一份周期、藏起判定与「只报一次」状态机,改一处漏一处;
 * 共用模块要保证:同一原因只报一次、恢复完好后才再报、藏起的三种写法都认;
 * 由 DOM 变动 / 回到前台触发(不轮询),恢复自身的 DOM 写入不自激,兜底周期与撤销正确。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LAYER_WATCHDOG_FALLBACK_MS, createTamperReporter, hiddenByComputedStyle, removedNode, startLayerWatchdog } from "./layer-watchdog";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("createTamperReporter", () => {
  it("同一原因连续出现只回调一次;换原因再报;完好(null)清零后再出现再报", () => {
    const onTamper = vi.fn();
    const report = createTamperReporter(onTamper);
    expect(report(null)).toBe(false);
    expect(report("hidden")).toBe(true);
    expect(report("hidden")).toBe(true);
    expect(onTamper).toHaveBeenCalledTimes(1);
    report("removed");
    expect(onTamper).toHaveBeenLastCalledWith("removed");
    report(null);
    report("removed");
    expect(onTamper).toHaveBeenCalledTimes(3);
  });

  it("没有 onTamper 也照常返回是否篡改", () => {
    const report = createTamperReporter(undefined);
    expect(report("hidden")).toBe(true);
    expect(report(null)).toBe(false);
  });
});

describe("hiddenByComputedStyle", () => {
  it.each([
    ["display", "none"],
    ["visibility", "hidden"],
    ["opacity", "0"],
  ])("%s:%s 算藏起;完好不算", (property, value) => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    expect(hiddenByComputedStyle(element)).toBe(false);
    element.style.setProperty(property, value);
    expect(hiddenByComputedStyle(element)).toBe(true);
  });
});

/** 只冲刷微任务(观察回调)。 */
async function microtasks() {
  await Promise.resolve();
  await Promise.resolve();
}

/** 一个可被「藏起」的层:inspect 按行内 display 判定,restore 清掉行内 display。 */
function fixture(fallbackMs?: number) {
  const layer = document.createElement("div");
  document.body.appendChild(layer);
  const inspect = vi.fn(() => (layer.style.display === "none" ? ("hidden" as const) : null));
  const restore = vi.fn(() => layer.style.removeProperty("display"));
  const onTamper = vi.fn();
  const stop = startLayerWatchdog({ inspect, restore, onTamper, fallbackMs, targets: () => [[layer, { attributes: true, attributeFilter: ["style"] }]] });
  return { layer, inspect, restore, onTamper, stop };
}

describe("startLayerWatchdog", () => {
  it("启动时查一次;之后不轮询,只在被观察的 DOM 变动时查", () => {
    const { inspect, stop } = fixture();
    expect(inspect).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS * 3);
    expect(inspect).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });

  it("篡改 → 恢复并报一次;恢复自身的写入不再触发回调", async () => {
    const { layer, restore, onTamper, stop } = fixture();
    layer.style.display = "none";
    await microtasks();
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(restore).toHaveBeenCalledTimes(1);
    expect(layer.style.display).toBe("");
    await microtasks();
    expect(restore).toHaveBeenCalledTimes(1);
    layer.style.display = "none";
    await microtasks();
    expect(onTamper).toHaveBeenCalledTimes(2);
    stop();
  });

  it("页面回到前台时再查", () => {
    const { layer, inspect, stop } = fixture();
    layer.style.display = "none";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(inspect.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(layer.style.display).toBe("");
    stop();
  });

  it("给了兜底周期才定时查;撤销后观察、监听、定时器都撤掉", async () => {
    const { layer, inspect, restore, stop } = fixture(LAYER_WATCHDOG_FALLBACK_MS);
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS);
    expect(inspect).toHaveBeenCalledTimes(2);
    stop();
    expect(vi.getTimerCount()).toBe(0);
    layer.style.display = "none";
    await microtasks();
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS * 2);
    expect(inspect).toHaveBeenCalledTimes(2);
    expect(restore).not.toHaveBeenCalled();
  });

  it("兜底周期不短于 30 秒", () => {
    expect(LAYER_WATCHDOG_FALLBACK_MS).toBeGreaterThanOrEqual(30_000);
  });
});

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("startLayerWatchdog:恢复无效、无关变动、撤销与后台", () => {
  afterEach(() => {
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("恢复后同一原因仍在(页面样式一直藏着):只恢复、只报一次,之后的变动不再重建;兜底周期再试一次", async () => {
    const layer = document.createElement("div");
    document.body.appendChild(layer);
    const inspect = vi.fn(() => "hidden" as const);
    const restore = vi.fn(() => layer.setAttribute("data-restored", String(restore.mock.calls.length)));
    const onTamper = vi.fn();
    const stop = startLayerWatchdog({ inspect, restore, onTamper, fallbackMs: LAYER_WATCHDOG_FALLBACK_MS, targets: () => [[layer, { attributes: true }]] });
    expect(restore).toHaveBeenCalledTimes(1);
    for (let round = 0; round < 5; round += 1) {
      layer.setAttribute("data-noise", String(round));
      await microtasks();
    }
    expect(restore).toHaveBeenCalledTimes(1);
    expect(onTamper).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS);
    expect(restore).toHaveBeenCalledTimes(2);
    expect(onTamper).toHaveBeenCalledTimes(1);
    stop();
  });

  it("relevant 筛掉的变动不触发检查;有关的才查", async () => {
    const parent = document.createElement("div");
    const layer = document.createElement("div");
    const other = document.createElement("div");
    parent.append(layer, other);
    document.body.appendChild(parent);
    const inspect = vi.fn(() => (layer.isConnected ? null : ("removed" as const)));
    const restore = vi.fn(() => parent.appendChild(layer));
    const stop = startLayerWatchdog({ inspect, restore, targets: () => [[parent, { childList: true }]], relevant: (record) => removedNode(record, layer) });
    other.remove();
    parent.appendChild(document.createElement("span"));
    await microtasks();
    expect(inspect).toHaveBeenCalledTimes(1);
    layer.remove();
    await microtasks();
    expect(restore).toHaveBeenCalledTimes(1);
    expect(layer.parentNode).toBe(parent);
    stop();
  });

});

describe("startLayerWatchdog:撤销与后台", () => {
  afterEach(() => {
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });

  it("onTamper 里同步撤销:不再恢复、不再重新观察", async () => {
    const layer = document.createElement("div");
    document.body.appendChild(layer);
    const inspect = vi.fn(() => (layer.style.display === "none" ? ("hidden" as const) : null));
    const restore = vi.fn(() => layer.style.removeProperty("display"));
    let stop: () => void = () => undefined;
    const onTamper = vi.fn(() => stop());
    stop = startLayerWatchdog({ inspect, restore, onTamper, targets: () => [[layer, { attributes: true, attributeFilter: ["style"] }]] });
    layer.style.display = "none";
    await microtasks();
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(restore).not.toHaveBeenCalled();
    const calls = inspect.mock.calls.length;
    layer.style.opacity = "0.5";
    await microtasks();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(inspect).toHaveBeenCalledTimes(calls);
  });

  it("回到前台的复查里 onTamper 同步撤销:不再开兜底定时器", () => {
    const layer = document.createElement("div");
    document.body.appendChild(layer);
    let stop: () => void = () => undefined;
    const onTamper = vi.fn(() => stop());
    stop = startLayerWatchdog({
      inspect: () => (layer.style.display === "none" ? "hidden" : null),
      restore: () => layer.style.removeProperty("display"),
      onTamper,
      fallbackMs: LAYER_WATCHDOG_FALLBACK_MS,
      targets: () => [[layer, { attributes: true, attributeFilter: ["style"] }]],
    });
    setVisibility("hidden");
    expect(vi.getTimerCount()).toBe(0);
    layer.style.display = "none";
    setVisibility("visible");
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS * 2);
    expect(onTamper).toHaveBeenCalledTimes(1);
  });

  it("兜底定时器在页面转入后台时停、回到前台时查一次并重开", () => {
    const { inspect, stop } = fixture(LAYER_WATCHDOG_FALLBACK_MS);
    expect(vi.getTimerCount()).toBe(1);
    setVisibility("hidden");
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS * 3);
    expect(inspect).toHaveBeenCalledTimes(1);
    setVisibility("visible");
    expect(inspect).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(LAYER_WATCHDOG_FALLBACK_MS);
    expect(inspect).toHaveBeenCalledTimes(3);
    stop();
  });
});

describe("两层共用一份实现", () => {
  it("明水印 / 隐水印看门狗都引 layer-watchdog,不再各自写周期与藏起判定", async () => {
    const { readFileSync } = await import("node:fs");
    for (const file of ["./visible-watchdog.ts", "./invisible-layers.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).toContain('from "./layer-watchdog"');
      expect(source, file).not.toMatch(/setInterval|5_000|style\.opacity/);
    }
  });
});
