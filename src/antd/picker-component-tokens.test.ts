/**
 * 用户风险:树 / 级联 / 滑块 / 分页 / 穿梭框 / 引导等暴露件的选中底、轨道色、行高与弹层层级还是 antd 默认(蓝色选中、
 * 控件高度与输入框不齐),和同一表单里的输入框、下拉对不上。钉住这些组件键都有映射,取值取自外观 / 控件高度 token。
 */
import { describe, expect, it } from "vitest";

import { CONTROL } from "../control-tokens";
import { LAYER_Z } from "../primitives/layer-tiers";
import { appearanceTokens } from "../tokens";
import { EASY_ANTD_TOKEN_HOST, actionFamilyOf, createEasyAntdAppearanceComponents } from "./appearance-token";
import { EASY_ANTD_COMPONENTS } from "./theme";

const light = appearanceTokens("navy", "light", null);

describe("暴露件的 antd 组件 token", () => {
  it("几何:分页页码 / 穿梭框行与表头 / 树节点取 CONTROL 高度,引导气泡取 LAYER_Z.tour", () => {
    expect(EASY_ANTD_COMPONENTS.Pagination).toEqual({ itemSize: CONTROL.height, itemSizeSM: CONTROL.heightSM, itemSizeLG: CONTROL.heightLG });
    expect(EASY_ANTD_COMPONENTS.Transfer).toMatchObject({ itemHeight: CONTROL.height, headerHeight: CONTROL.heightLG });
    expect(EASY_ANTD_COMPONENTS.Tree).toEqual({ titleHeight: CONTROL.heightSM });
    expect(EASY_ANTD_COMPONENTS.TreeSelect).toEqual({ titleHeight: CONTROL.heightSM });
    expect(EASY_ANTD_COMPONENTS.Tour).toEqual({ zIndexPopup: LAYER_Z.tour });
  });

  it("颜色:树 / 级联选中 = 操作色浅底,滑块轨道与手柄 = 操作色,分页当前页 = 操作色", () => {
    const components = createEasyAntdAppearanceComponents(light);
    const action = actionFamilyOf(light);
    expect(components.Tree).toMatchObject({ nodeSelectedBg: action.soft });
    expect(components.TreeSelect).toMatchObject({ nodeSelectedBg: action.soft });
    expect(components.Cascader).toMatchObject({ optionSelectedBg: action.soft });
    expect(components.Slider).toMatchObject({ trackBg: action.base, handleColor: action.base, railBg: light.color.hairline });
    expect(components.Pagination).toMatchObject({ itemActiveColor: action.base });
  });

  it("输入框焦点环:TimePicker 跟 DatePicker,AutoComplete / TreeSelect / Cascader 跟 Select(antd 不读它们自己的键)", () => {
    expect(EASY_ANTD_TOKEN_HOST).toEqual({ TimePicker: "DatePicker", AutoComplete: "Select", TreeSelect: "Select", Cascader: "Select" });
    const components = createEasyAntdAppearanceComponents(light);
    expect(components.DatePicker).toMatchObject({ activeBorderColor: light.color.amber });
    expect(components.Select).toMatchObject({ activeBorderColor: light.color.amber });
  });

  it("ColorPicker 聚焦描边 = 输入框同一焦点色(antd 读 colorPrimary,只在 ColorPicker 键下覆盖),不改全局操作色", () => {
    const components = createEasyAntdAppearanceComponents(light);
    expect(components.ColorPicker).toMatchObject({ colorPrimary: light.color.amber, colorPrimaryHover: components.Select?.hoverBorderColor });
    expect(components.Button).not.toHaveProperty("colorPrimary");
  });
});
