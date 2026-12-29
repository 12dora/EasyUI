// @vitest-environment happy-dom
/**
 * 「重量换算显示」设置行:会话带了 `weightScale` 才画、紧跟万/亿换算、各写各的偏好、英文界面不画。
 * (与 `appearance-settings.behavior.test.tsx` 分文件,免得单文件过长。)
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { AmountScaleProvider } from "../amount-scale";
import { WeightScaleProvider } from "../weight-scale";
import { EnterpriseAppearanceSettingsSurface, type EnterpriseAppearanceSettingsLabels } from "./appearance-settings-surface";
import { byTestId, click, mount, type MountedView } from "./behavior-test-utils";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CATALOG = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).appearanceSettings;
/** 宿主自带文案没给重量换算两项:走 `WEIGHT_SCALE_LABEL_CATALOG` 缺省。 */
const LABELS = Object.fromEntries(Object.entries(CATALOG).filter(([key]) => !key.startsWith("weightScale"))) as unknown as EnterpriseAppearanceSettingsLabels;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("EnterpriseAppearanceSettingsSurface 重量换算显示", () => {
  const WEIGHT_SWITCH = "appearance-settings-page-weight-scale-switch";

  it("会话不带这项偏好(没挂 WeightScaleProvider):不画开关", async () => {
    view = await mount(<EnterpriseAppearanceSettingsSurface labels={LABELS} />);
    expect(view.host.querySelector(`[data-test-id='${WEIGHT_SWITCH}']`)).toBeNull();
  });

  it("带了:紧跟万/亿换算一行,画开关与说明(缺省取文案目录),点了只写回这一项", async () => {
    const onWeight = vi.fn();
    const onAmount = vi.fn();
    view = await mount(
      <AmountScaleProvider value onChange={onAmount}>
        <WeightScaleProvider value onChange={onWeight}>
          <EnterpriseAppearanceSettingsSurface labels={CATALOG} />
        </WeightScaleProvider>
      </AmountScaleProvider>,
    );
    const toggle = byTestId(view.host, "appearance-settings-page-weight-scale-switch");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe("重量换算显示");
    expect(byTestId(view.host, "appearance-settings-page-weight-scale-hint").textContent).toBe("重量较大时附注按吨 / 万吨换算的近似值");
    const switches = Array.from(view.host.querySelectorAll("[data-test-id$='-scale-switch']")).map((el) => el.getAttribute("data-test-id"));
    expect(switches).toEqual(["appearance-settings-page-amount-scale-switch", WEIGHT_SWITCH]);
    await click(toggle);
    expect(onWeight).toHaveBeenCalledWith(false);
    expect(onAmount).not.toHaveBeenCalled();
  });

  it("宿主自带文案没给这两项:取 WEIGHT_SCALE_LABEL_CATALOG;英文界面不画开关", async () => {
    view = await mount(
      <WeightScaleProvider value={false} onChange={() => undefined}>
        <EnterpriseAppearanceSettingsSurface labels={LABELS} locale="zh-CN" />
      </WeightScaleProvider>,
    );
    expect(byTestId(view.host, WEIGHT_SWITCH).getAttribute("aria-label")).toBe("重量换算显示");
    expect(byTestId(view.host, WEIGHT_SWITCH).getAttribute("aria-checked")).toBe("false");
    await view.unmount();
    view = await mount(
      <WeightScaleProvider value onChange={() => undefined}>
        <EnterpriseAppearanceSettingsSurface labels={LABELS} locale="en" />
      </WeightScaleProvider>,
    );
    expect(view.host.querySelector(`[data-test-id='${WEIGHT_SWITCH}']`)).toBeNull();
  });
});
