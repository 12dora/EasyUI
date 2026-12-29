// @vitest-environment happy-dom
/**
 * 用户风险:antd 控件点击有水波纹、原生按钮没有,同一页面出现两套按压语言;
 * 缩放 / 滑入的下拉与气泡曲线和原生弹层不一致。
 */
import { ConfigProvider } from "antd";
import { useContext } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EASE_POP, EASE_PRESS } from "../motion";
import { toCubicBezier } from "../tokens";
import { EASY_ANTD_THEME_TOKEN, EASY_ANTD_WAVE, EasyAntdProvider } from ".";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function WaveProbe() {
  const { wave } = useContext(ConfigProvider.ConfigContext);
  return <span data-test-id="wave" data-disabled={String(wave?.disabled)} />;
}

describe("antd 按压与弹层曲线", () => {
  it("EasyAntdProvider 全局关闭点击水波纹", async () => {
    installReducedMotion(false);
    view = await mount(
      <EasyAntdProvider locale="en">
        <WaveProbe />
      </EasyAntdProvider>,
    );
    expect(view.host.querySelector("[data-test-id='wave']")?.getAttribute("data-disabled")).toBe("true");
    expect(EASY_ANTD_WAVE).toEqual({ disabled: true });
  });

  it("缩放 / 滑入曲线对齐原生弹层", () => {
    expect(EASY_ANTD_THEME_TOKEN.motionEaseOutCirc).toBe(toCubicBezier(EASE_POP));
    expect(EASY_ANTD_THEME_TOKEN.motionEaseOutQuint).toBe(toCubicBezier(EASE_POP));
    expect(EASY_ANTD_THEME_TOKEN.motionEaseInOutCirc).toBe(toCubicBezier(EASE_PRESS));
  });
});
