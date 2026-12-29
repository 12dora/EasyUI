// @vitest-environment happy-dom
/**
 * 用户风险:隐水印挂不上(分包取不到 / 浏览器不支持 / 绘制失败)宿主毫不知情,或被当成篡改(`onTamper`)上报;
 * 反过来,正常挂载、被新输入顶掉的旧挂载不该有任何回调。覆盖层换成桩,只看钩子的回调与重建。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { InvisibleLayerOptions } from "./invisible-layers";
import type { InvisibleWatermarkInput } from "./use-invisible-watermark";
import type { WatermarkLayerError } from "./types";

const mounts: InvisibleLayerOptions[] = [];
const destroyed: number[] = [];
const control = { reject: null as unknown, hold: null as null | Promise<{ destroy(): void }> };

vi.mock("./invisible-layers", () => ({
  mountInvisibleLayer: (options: InvisibleLayerOptions) => {
    mounts.push(options);
    const index = mounts.length - 1;
    if (control.hold) return control.hold;
    if (control.reject !== null) return Promise.reject(control.reject);
    return Promise.resolve({ destroy: () => destroyed.push(index) });
  },
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DIGITS = "046116860212460836489249";
let view: MountedView | null = null;

import { useInvisibleWatermark } from "./use-invisible-watermark";

function Harness(props: InvisibleWatermarkInput) {
  useInvisibleWatermark(props);
  return null;
}

beforeEach(() => {
  mounts.length = 0;
  destroyed.length = 0;
  control.reject = null;
  control.hold = null;
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("useInvisibleWatermark 回调", () => {
  it("正常挂载:交出载荷 / 方案 / 编码参数(含 band),不回调 onLayerError / onTamper", async () => {
    const onLayerError = vi.fn();
    const onTamper = vi.fn();
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" codecStyle={{ amplitude: 1, band: 9 }} onLayerError={onLayerError} onTamper={onTamper} />);
    await settle();
    expect(mounts).toHaveLength(1);
    expect(mounts[0]).toMatchObject({ digits: DIGITS, scheme: "light", codecStyle: { cellPx: undefined, amplitude: 1, band: 9 } });
    expect(onLayerError).not.toHaveBeenCalled();
    expect(onTamper).not.toHaveBeenCalled();
  });

  it("挂载以 unsupported / render 类型化错误结束:原样转成 onLayerError,不碰 onTamper", async () => {
    for (const code of ["unsupported", "render"] as const) {
      const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
      const onTamper = vi.fn();
      const cause = new Error(`boom ${code}`);
      control.reject = Object.assign(new Error("failure"), { code, cause });
      view = await mount(<Harness enabled digits={DIGITS} scheme="dark" onLayerError={onLayerError} onTamper={onTamper} />);
      await settle();
      expect(onLayerError).toHaveBeenCalledTimes(1);
      expect(onLayerError).toHaveBeenCalledWith({ code, cause });
      expect(onTamper).not.toHaveBeenCalled();
      await view.unmount();
      view = null;
    }
  });

  it("不带 code 的未知异常按 render 报", async () => {
    const onLayerError = vi.fn();
    const cause = new TypeError("x");
    control.reject = cause;
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    await settle();
    expect(onLayerError).toHaveBeenCalledWith({ code: "render", cause });
  });

  it("DPR 重画失败(覆盖层经 options.onLayerError 上报)转给最新的 onLayerError;换回调不重建", async () => {
    const first = vi.fn();
    const second = vi.fn();
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" onLayerError={first} />);
    await settle();
    await view.rerender(<Harness enabled digits={DIGITS} scheme="light" onLayerError={second} />);
    await settle();
    expect(mounts).toHaveLength(1);
    mounts[0]!.onLayerError?.({ code: "render", cause: "redraw" });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith({ code: "render", cause: "redraw" });
  });

  it("被新输入顶掉的挂载(已取消)迟到的失败不报;关掉 / 无载荷时不挂、不报", async () => {
    const onLayerError = vi.fn();
    let fail: (reason: unknown) => void = () => undefined;
    control.hold = new Promise((_, reject) => (fail = reject));
    control.hold.catch(() => undefined);
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    await view.rerender(<Harness enabled={false} digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    fail(Object.assign(new Error("late"), { code: "render" }));
    await settle();
    expect(mounts).toHaveLength(1);
    expect(onLayerError).not.toHaveBeenCalled();
    control.hold = null;
    await view.rerender(<Harness enabled digits={null} scheme="light" onLayerError={onLayerError} />);
    await settle();
    expect(mounts).toHaveLength(1);
    expect(onLayerError).not.toHaveBeenCalled();
  });
});

describe("useInvisibleWatermark 持久失败只报一次", () => {
  const DIGITS_NEXT = "046116860212460836489250";

  it("载荷每分钟换一次触发重建:同一 code 的失败只报一次", async () => {
    const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
    control.reject = Object.assign(new Error("no blend"), { code: "unsupported" });
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    await settle();
    await view.rerender(<Harness enabled digits={DIGITS_NEXT} scheme="light" onLayerError={onLayerError} />);
    await settle();
    await view.rerender(<Harness enabled digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    await settle();
    expect(mounts).toHaveLength(3);
    expect(onLayerError).toHaveBeenCalledTimes(1);
  });

  it("不同 code 各报一次;某次挂载成功后清零,再失败再报", async () => {
    const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
    control.reject = Object.assign(new Error("a"), { code: "unsupported" });
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    await settle();
    control.reject = Object.assign(new Error("b"), { code: "render" });
    await view.rerender(<Harness enabled digits={DIGITS_NEXT} scheme="light" onLayerError={onLayerError} />);
    await settle();
    expect(onLayerError.mock.calls.map(([error]) => error.code)).toEqual(["unsupported", "render"]);
    control.reject = null;
    await view.rerender(<Harness enabled digits={DIGITS} scheme="dark" onLayerError={onLayerError} />);
    await settle();
    control.reject = Object.assign(new Error("c"), { code: "unsupported" });
    await view.rerender(<Harness enabled digits={DIGITS_NEXT} scheme="dark" onLayerError={onLayerError} />);
    await settle();
    expect(onLayerError.mock.calls.map(([error]) => error.code)).toEqual(["unsupported", "render", "unsupported"]);
  });

  it("DPR 重画失败的上报与挂载失败共用同一份「已报」记录", async () => {
    const onLayerError = vi.fn();
    view = await mount(<Harness enabled digits={DIGITS} scheme="light" onLayerError={onLayerError} />);
    await settle();
    mounts[0]!.onLayerError?.({ code: "render", cause: "one" });
    mounts[0]!.onLayerError?.({ code: "render", cause: "two" });
    expect(onLayerError).toHaveBeenCalledTimes(1);
  });
});

describe("useInvisibleWatermark 分包取不到", () => {
  it("覆盖层分包 import 失败 → onLayerError({ code: 'load' }),不报篡改", async () => {
    vi.resetModules();
    vi.doMock("./invisible-layers", () => {
      throw new Error("chunk load failed");
    });
    const { useInvisibleWatermark: hook } = await import("./use-invisible-watermark");
    const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
    const onTamper = vi.fn();
    function LoadHarness() {
      hook({ enabled: true, digits: DIGITS, scheme: "light", onLayerError, onTamper });
      return null;
    }
    view = await mount(<LoadHarness />);
    await settle();
    expect(onLayerError).toHaveBeenCalledTimes(1);
    expect(onLayerError.mock.calls[0]![0]).toMatchObject({ code: "load" });
    expect(onTamper).not.toHaveBeenCalled();
  });
});
