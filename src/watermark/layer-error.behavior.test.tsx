// @vitest-environment happy-dom
/**
 * 用户风险:隐水印挂不上(分包取不到 / 浏览器不支持 / 绘制失败)宿主毫不知情——`onLayerError` 没从 `EasyWatermark` /
 * `SiteWatermark` 传到挂载钩子,或被误当成篡改(`onTamper`)上报。钩子换成桩,只看两层组件的转发。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";

const hookInputs: Array<{ onLayerError?: unknown; onTamper?: unknown; enabled: boolean }> = [];

vi.mock("./visible-mark", () => ({ VisibleMark: () => <i /> }));
vi.mock("./use-invisible-watermark", () => ({
  useInvisibleWatermark: (input: { onLayerError?: unknown; onTamper?: unknown; enabled: boolean }) => {
    hookInputs.push(input);
  },
}));

import type { WatermarkAdapter } from "./adapter";
import { EasyWatermark } from "./easy-watermark";
import { SiteWatermark } from "./site-watermark";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkLayerError } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identity = { name: "王小明" };
let view: MountedView | null = null;

afterEach(async () => {
  hookInputs.length = 0;
  await view?.unmount();
  view = null;
});

describe("onLayerError 转发", () => {
  it("EasyWatermark 把 onLayerError 原样交给隐水印钩子,与 onTamper 分开", async () => {
    const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
    const onTamper = vi.fn();
    view = await mount(
      <EasyWatermark settings={{ ...DEFAULT_WATERMARK_SETTINGS, invisibleEnabled: true }} identity={identity} onLayerError={onLayerError} onTamper={onTamper}>
        <p>内容</p>
      </EasyWatermark>,
    );
    const input = hookInputs.at(-1)!;
    expect(input.onLayerError).toBe(onLayerError);
    expect(input.onTamper).toBe(onTamper);
    expect(onTamper).not.toHaveBeenCalled();
  });

  it("SiteWatermark 把 onLayerError 经 EasyWatermark 传到钩子", async () => {
    const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
    const adapter: WatermarkAdapter = {
      loadSettings: async () => ({ ...DEFAULT_WATERMARK_SETTINGS, invisibleEnabled: true }),
      saveSettings: async (next) => next,
      loadSession: async () => null,
      subscribe: () => () => undefined,
    };
    view = await mount(
      <SiteWatermark adapter={adapter} accountKey="a" identity={identity} onLayerError={onLayerError}>
        <p>内容</p>
      </SiteWatermark>,
    );
    await settle();
    expect(hookInputs.length).toBeGreaterThan(0);
    expect(hookInputs.every((input) => input.onLayerError === onLayerError)).toBe(true);
    expect(hookInputs.at(-1)!.enabled).toBe(true);
  });

  it("不给 onLayerError 时钩子拿到 undefined", async () => {
    view = await mount(
      <EasyWatermark settings={DEFAULT_WATERMARK_SETTINGS} identity={identity}>
        <p>内容</p>
      </EasyWatermark>,
    );
    expect(hookInputs.at(-1)!.onLayerError).toBeUndefined();
  });
});
