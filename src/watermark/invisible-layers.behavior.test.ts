// @vitest-environment happy-dom
/**
 * 用户风险:隐水印被 DevTools 删掉 / 藏起来后不再回来(之后的截图追溯不到人);撤掉时残留节点挡在页面上;
 * 砖没按设备像素 1:1 平铺;缩放浏览器 / 换屏后仍用旧 DPR 的砖;挂不上时宿主不知情(类型化错误)。
 * 编码器换成按参数出尺寸的桩,canvas 换成记录尺寸的桩(happy-dom 没有 2D 上下文)。
 */
import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const renders: { digits: string; scheme: string; scale: number; style: unknown }[] = [];
const failRender = { next: false };

// 编码器换成按真实几何(24 格 × 合并后的格边长 × DPR)出尺寸的桩;参数合并用真实的 resolveCodecStyle。
vi.mock("./codec/field", async () => {
  const { resolveCodecStyle } = await vi.importActual<typeof import("./codec/style")>("./codec/style");
  return {
    renderOverlayTile: (digits: string, options: { scheme: string; scale: number; style?: { cellPx?: number; amplitude?: number } }) => {
      if (failRender.next) {
        failRender.next = false;
        throw new Error("render failed");
      }
      const style = resolveCodecStyle(options.style);
      renders.push({ digits, scheme: options.scheme, scale: options.scale, style });
      const size = Math.round(24 * style.cellPx * options.scale);
      return { width: size, height: size, data: new Uint8ClampedArray(size * size * 4) };
    },
  };
});

import { CODEC_TILE_PX, DEFAULT_CODEC_STYLE, resolveCodecStyle } from "./codec/style";
import { INVISIBLE_HOST_ATTRIBUTE, InvisibleLayerFailure, mountInvisibleLayer } from "./invisible-layers";
import { LAYER_WATCHDOG_FALLBACK_MS } from "./layer-watchdog";

const TILE = CODEC_TILE_PX;

const DIGITS = "001234567890123456789012";
/** 真实编码器要求版本 1 的合法载荷。 */
const DIGITS_V1 = "049719822736093658100731";

interface FakeMedia {
  query: string;
  listeners: Set<() => void>;
}
let medias: FakeMedia[] = [];
let canvasOk = true;

function hosts(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>(`[${INVISIBLE_HOST_ATTRIBUTE}]`));
}

function setRatio(ratio: number) {
  Object.defineProperty(window, "devicePixelRatio", { value: ratio, configurable: true });
}

/** 触发当前所有 resolution 查询的 change(模拟缩放 / 换屏)。 */
function fireRatioChange(ratio: number) {
  setRatio(ratio);
  for (const media of [...medias]) for (const listener of [...media.listeners]) listener();
}

/** 冲刷微任务(观察回调)与已到期的零延时任务;不推进兜底周期。 */
async function flush() {
  await vi.advanceTimersByTimeAsync(0);
}

function activeQueries(): string[] {
  return medias.filter((media) => media.listeners.size > 0).map((media) => media.query);
}

beforeEach(() => {
  renders.length = 0;
  failRender.next = false;
  canvasOk = true;
  medias = [];
  setRatio(1);
  vi.useFakeTimers();
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
    const media: FakeMedia = { query, listeners: new Set() };
    medias.push(media);
    return {
      matches: true,
      media: query,
      addEventListener: (_: string, listener: () => void) => media.listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => media.listeners.delete(listener),
    } as unknown as MediaQueryList;
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function getContext() {
    if (!canvasOk) return null;
    return {
      createImageData: (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
      putImageData: () => undefined,
    } as unknown as CanvasRenderingContext2D;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function toDataURL(this: HTMLCanvasElement) {
    return `data:image/png;base64,W${this.width}`;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const host of hosts()) host.remove();
});

describe("mountInvisibleLayer 覆盖层", () => {
  it("只挂一层:固定铺满视口、不吃指针、最上层、浅色 multiply 混合、不透明度 1;背景是编码砖;destroy 撤掉", async () => {
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light" });
    expect(hosts()).toHaveLength(1);
    const host = hosts()[0]!;
    expect(host.classList.contains("easy-watermark-invisible")).toBe(true);
    expect(host.getAttribute("aria-hidden")).toBe("true");
    expect(host.childElementCount).toBe(0);
    expect(host.style.position).toBe("fixed");
    expect(host.style.pointerEvents).toBe("none");
    expect(host.style.zIndex).toBe("2147483647");
    expect(host.style.mixBlendMode).toBe("multiply");
    expect(host.style.opacity).toBe("1");
    expect(host.style.backgroundImage).toContain(`data:image/png;base64,W${TILE}`);
    expect(host.style.backgroundSize).toBe(`${TILE}px ${TILE}px`);
    expect(renders).toEqual([{ digits: DIGITS, scheme: "light", scale: 1, style: resolveCodecStyle() }]);
    layer.destroy();
    expect(hosts()).toHaveLength(0);
  });

  it("按设备像素渲染:DPR 2 砖宽 = 2 × 砖边长、平铺 = 砖边长;小数 DPR 平铺 = 砖宽 / DPR(1 砖像素 = 1 设备像素)", async () => {
    setRatio(2);
    const sharp = await mountInvisibleLayer({ digits: DIGITS, scheme: "light" });
    expect(hosts()[0]!.style.backgroundImage).toContain(`W${TILE * 2}`);
    expect(hosts()[0]!.style.backgroundSize).toBe(`${TILE}px ${TILE}px`);
    sharp.destroy();
    setRatio(1.1);
    const fractional = await mountInvisibleLayer({ digits: DIGITS, scheme: "light" });
    expect(renders.at(-1)!.scale).toBe(1.1);
    const [width] = hosts()[0]!.style.backgroundSize.split(" ").map((part) => Number.parseFloat(part));
    const device = Math.round(TILE * 1.1);
    expect(hosts()[0]!.style.backgroundImage).toContain(`W${device}`);
    expect(width! * 1.1).toBeCloseTo(device, 3);
    fractional.destroy();
  });

  it("深色用 screen 混合;编码参数覆盖交给编码器;平铺尺寸随单元边长变", async () => {
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "dark", codecStyle: { cellPx: 8 } });
    expect(renders[0]).toMatchObject({ scheme: "dark", style: { cellPx: 8, amplitude: DEFAULT_CODEC_STYLE.amplitude } });
    expect(hosts()[0]!.style.backgroundSize).toBe("192px 192px");
    expect(hosts()[0]!.style.mixBlendMode).toBe("screen");
    layer.destroy();
  });

  it("部分覆盖(只给幅度,另一项为 undefined):只并入有值的键,层照常挂上", async () => {
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", codecStyle: { amplitude: 3, cellPx: undefined } });
    expect(renders[0]!.style).toStrictEqual(resolveCodecStyle({ amplitude: 3 }));
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0]!.style.backgroundSize).toBe(`${TILE}px ${TILE}px`);
    layer.destroy();
  });

  it("部分覆盖交给真实编码器不抛错(编码器自己并入缺省值,不会因 undefined 静默丢层)", async () => {
    const actual = await vi.importActual<typeof import("./codec/field")>("./codec/field");
    const { resolveCodecStyle } = await vi.importActual<typeof import("./codec/style")>("./codec/style");
    for (const style of [{ amplitude: 3, cellPx: undefined }, { cellPx: 8, amplitude: undefined }, undefined]) {
      const tile = actual.renderOverlayTile(DIGITS_V1, { scheme: "light", scale: 1, style });
      expect(tile.width).toBe(Math.round(24 * resolveCodecStyle(style).cellPx));
      expect(tile.data.length).toBe(tile.width * tile.height * 4);
    }
  });

});

describe("mountInvisibleLayer 失败与 DPR", () => {
  it("不支持 mix-blend-mode:不挂(不透明层会盖住页面),挂载以错误结束", async () => {
    vi.stubGlobal("CSS", { supports: () => false });
    await expect(mountInvisibleLayer({ digits: DIGITS, scheme: "light" })).rejects.toMatchObject({ name: "InvisibleLayerFailure", code: "unsupported" });
    expect(hosts()).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it("载荷不合法(编码器抛错):不挂、不留节点,抛 render 类型化错误并带原因", async () => {
    failRender.next = true;
    const error = await mountInvisibleLayer({ digits: DIGITS, scheme: "light" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(InvisibleLayerFailure);
    expect(error).toMatchObject({ code: "render", cause: expect.objectContaining({ message: "render failed" }) });
    expect(hosts()).toHaveLength(0);
  });

  it("DPR 变化:按新 DPR 重画砖、平铺尺寸不变,并按新值重新挂查询;destroy 撤掉监听", async () => {
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light" });
    expect(activeQueries()).toEqual(["(resolution: 1dppx)"]);
    fireRatioChange(2);
    expect(renders.at(-1)!.scale).toBe(2);
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0]!.style.backgroundImage).toContain(`W${TILE * 2}`);
    expect(hosts()[0]!.style.backgroundSize).toBe(`${TILE}px ${TILE}px`);
    expect(activeQueries()).toEqual(["(resolution: 2dppx)"]);
    layer.destroy();
    expect(activeQueries()).toEqual([]);
  });

  it("DPR 变化后重画失败:保留旧砖,经 onLayerError 报 render(不当篡改)", async () => {
    const onLayerError = vi.fn();
    const onTamper = vi.fn();
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onLayerError, onTamper });
    failRender.next = true;
    fireRatioChange(2);
    expect(hosts()[0]!.style.backgroundImage).toContain(`W${TILE}`);
    expect(onLayerError).toHaveBeenCalledTimes(1);
    expect(onLayerError).toHaveBeenCalledWith(expect.objectContaining({ code: "render" }));
    expect(onTamper).not.toHaveBeenCalled();
    layer.destroy();
  });
});

describe("mountInvisibleLayer 看门狗", () => {
  it("节点被删 → 不等定时器即重挂并回调 removed", async () => {
    const onTamper = vi.fn();
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
    hosts()[0]!.remove();
    await flush();
    expect(onTamper).toHaveBeenCalledWith("removed");
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0]!.style.backgroundSize).toBe(`${TILE}px ${TILE}px`);
    layer.destroy();
  });

  it("层被 display:none 藏起 → 重挂并回调 hidden;完好时不动、不重画砖", async () => {
    const onTamper = vi.fn();
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
    await flush();
    expect(onTamper).not.toHaveBeenCalled();
    const first = hosts()[0]!;
    first.style.display = "none";
    await flush();
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(hosts()).toHaveLength(1);
    expect(hosts()[0]).not.toBe(first);
    expect(renders).toHaveLength(1);
    layer.destroy();
    await vi.advanceTimersByTimeAsync(LAYER_WATCHDOG_FALLBACK_MS * 2);
    expect(hosts()).toHaveLength(0);
  });

  it("背景被清掉 → 当作 removed 重挂", async () => {
    const onTamper = vi.fn();
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
    hosts()[0]!.style.removeProperty("background-image");
    await flush();
    expect(onTamper).toHaveBeenCalledWith("removed");
    expect(hosts()[0]!.style.backgroundImage).toContain(`W${TILE}`);
    layer.destroy();
  });

  it("混合模式被改(normal 会让不透明层盖住页面)→ 当作 hidden 重挂,新层恢复 multiply", async () => {
    const onTamper = vi.fn();
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
    hosts()[0]!.style.setProperty("mix-blend-mode", "normal", "important");
    await flush();
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(hosts()[0]!.style.mixBlendMode).toBe("multiply");
    layer.destroy();
  });

});

describe("mountInvisibleLayer 看门狗:持续篡改与样式变动", () => {
  it("持续隐藏状态下同一原因只上报一次", async () => {
    const onTamper = vi.fn();
    const sheet = document.createElement("style");
    sheet.textContent = `[${INVISIBLE_HOST_ATTRIBUTE}] { display: none !important; }`;
    document.head.appendChild(sheet);
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
    await vi.advanceTimersByTimeAsync(LAYER_WATCHDOG_FALLBACK_MS * 3);
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(hosts()).toHaveLength(1);
    layer.destroy();
    sheet.remove();
  });

  it("两层共处、页面样式把两层都藏起:各报一次、各重挂一次,不互相唤醒来回重建", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const a = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper: first });
    const b = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper: second });
    const appended = vi.spyOn(document.body, "appendChild");
    const sheet = document.createElement("style");
    sheet.textContent = `[${INVISIBLE_HOST_ATTRIBUTE}] { display: none !important; }`;
    document.head.appendChild(sheet);
    for (let round = 0; round < 5; round += 1) await flush();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
    expect(appended).toHaveBeenCalledTimes(2);
    expect(hosts()).toHaveLength(2);
    a.destroy();
    b.destroy();
    sheet.remove();
  });

  it("挂载后插入藏起它的页面样式 → 经 head 变动即发现并报 hidden", async () => {
    const onTamper = vi.fn();
    const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
    const sheet = document.createElement("style");
    sheet.textContent = `[${INVISIBLE_HOST_ATTRIBUTE}] { display: none !important; }`;
    document.head.appendChild(sheet);
    await flush();
    expect(onTamper).toHaveBeenCalledTimes(1);
    expect(onTamper).toHaveBeenCalledWith("hidden");
    expect(hosts()).toHaveLength(1);
    layer.destroy();
    sheet.remove();
  });

  it("无 DOM 变动观察器时通过兜底周期检测", async () => {
    vi.stubGlobal("MutationObserver", undefined);
    const onTamper = vi.fn();
    try {
      const layer = await mountInvisibleLayer({ digits: DIGITS, scheme: "light", onTamper });
      hosts()[0]!.style.display = "none";
      await vi.advanceTimersByTimeAsync(LAYER_WATCHDOG_FALLBACK_MS - 1);
      expect(onTamper).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(onTamper).toHaveBeenCalledWith("hidden");
      expect(hosts()).toHaveLength(1);
      layer.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("首次渲染失败(无 canvas):抛 unsupported 且不留任何节点", async () => {
    canvasOk = false;
    await expect(mountInvisibleLayer({ digits: DIGITS, scheme: "light" })).rejects.toMatchObject({ code: "unsupported", cause: expect.objectContaining({ message: "canvas unavailable" }) });
    expect(hosts()).toHaveLength(0);
  });
});

describe("依赖", () => {
  it("覆盖层与挂载代码不引入额外第三方水印依赖", () => {
    for (const file of ["./invisible-layers.ts", "./use-invisible-watermark.ts", "./easy-watermark.tsx", "./watermark-style.ts", "./index.ts", "./react.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).not.toMatch(/watermark-js-plus|pattern-tile|pattern-geometry/);
    }
  });

  it("覆盖层只引编码器(codec/field、codec/style),不经 codec 桶把解码核带进覆盖层分包", () => {
    const files = ["./invisible-layers.ts"].map((file) => readFileSync(new URL(file, import.meta.url), "utf8"));
    expect(files[0]).not.toMatch(/from "\.\/codec"/);
    expect(files[0]).not.toMatch(/decodeCapture|codec\/decode/);
  });
});
