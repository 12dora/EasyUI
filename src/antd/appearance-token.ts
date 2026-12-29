/**
 * 外观 → antd token:把 `appearanceTokens(theme, scheme, accent)` 的解析后 hex 映射成 antd 主题 token,
 * `EasyAntdConfig` 按当前外观(`useAppearance()`)现算,预设 / 强调色 / 明暗切换时 antd 跟着变。
 *
 * 深色下 `EasyAntdConfig` 用 antd 的 `darkAlgorithm`(`isDarkAppearance()` 判断),再把文字 / 底面 / 分隔线 /
 * 状态色的 token 全部显式盖上:算法只负责推导我们没给的派生色(`colorPrimaryBorder`、`*BgHover`、`colorFill*` …),
 * 默认算法在深色下会把这些推成近白色。
 *
 * 状态色分「填充」与「文字」:`colorError` / `colorWarning` / `colorSuccess` 是填充(徽标点、实心按钮),
 * 文字一律走 `*Text` 别名(= `-ink` 文字色,过 AA);antd 直接拿基础色当文字的组件(Form 校验提示、Tag)
 * 在组件级 token 里换成文字色。
 *
 * 颜色规则(「深色统一」):主操作 / 选中 / 开关 / 分页当前页 = 操作色(action 家族);链接 / 焦点 / 信息 = 强调色
 * `--amber`。本模块不 import antd,宿主可以直接把结果展开进自己的 `ConfigProvider`。
 */

import { mixHex, relativeLuminance } from "../appearance/color-math";
import type { AppearanceTokens } from "../tokens";
import { withAlpha } from "../tokens-base";

/** Arbitrary antd token map (same shape as `EasyAntdToken` in `./theme`). */
type AntdToken = Record<string, string | number | boolean>;

/** 操作色家族(解析后 hex):主按钮底 / 悬停 / 按下、选中浅底、浅底上的文字、操作色底上的文字。 */
export interface AntdActionFamily {
  base: string;
  hover: string;
  active: string;
  soft: string;
  ink: string;
  on: string;
}

/** 外观默认圆角(px):控件 6、卡片 / 浮层 8。`EasyAntdConfig` 未传 `radius` 时用它。 */
export const EASY_APPEARANCE_RADIUS = { control: 6, surface: 8 } as const;

/** 从外观 token 取操作色家族(全部来自 `appearanceTokens()` 的类型化字段;按下色 = `navyAction.active`)。 */
export function actionFamilyOf(tokens: AppearanceTokens): AntdActionFamily {
  const c = tokens.color;
  return {
    base: c.action,
    hover: c.actionHover,
    active: tokens.navyAction.active,
    soft: c.actionSoft,
    ink: c.actionInk,
    on: c.onAction,
  };
}

/** 底面是否为深色(按 `--paper` 亮度判断,不依赖调用方传明暗);为真时 `EasyAntdConfig` 叠 antd `darkAlgorithm`。 */
export function isDarkAppearance(tokens: AppearanceTokens): boolean {
  return relativeLuminance(tokens.color.paper) < 0.4;
}

function textAndSurfaceToken(tokens: AppearanceTokens): AntdToken {
  const c = tokens.color;
  return {
    colorTextBase: c.ink,
    colorBgBase: c.paper,
    colorText: c.ink,
    colorTextHeading: c.ink,
    colorTextSecondary: c.inkSoft,
    colorTextTertiary: c.inkFaint,
    colorBgContainer: c.paper,
    colorBgElevated: c.paper,
    colorBgLayout: c.paperDeep,
    colorBorder: c.hairlineStrong,
    colorBorderSecondary: c.hairline,
    colorSplit: c.hairline,
    colorBgMask: withAlpha(tokens.overlayScrim, "0.40"),
  };
}

function actionToken(tokens: AppearanceTokens): AntdToken {
  const action = actionFamilyOf(tokens);
  const c = tokens.color;
  return {
    colorPrimary: action.base,
    colorPrimaryHover: action.hover,
    colorPrimaryActive: action.active,
    colorPrimaryBg: action.soft,
    colorPrimaryBgHover: action.soft,
    colorPrimaryText: action.ink,
    controlItemBgActive: action.soft,
    controlItemBgActiveHover: action.soft,
    colorTextLightSolid: action.on,
    colorLink: c.amber,
    colorLinkHover: c.amberActive,
    colorLinkActive: c.amberActive,
    controlOutline: withAlpha(c.amber, "0.20"),
  };
}

/** 状态色:填充 / 文字 / 浅底 / 描边。浅底与描边按当前底面混出(深色下混得更重,保持可辨)。 */
function statusToken(tokens: AppearanceTokens): AntdToken {
  const c = tokens.color;
  const paper = c.paper;
  const wash = isDarkAppearance(tokens) ? 0.16 : 0.1;
  const family = (name: string, fill: string, text: string): AntdToken => ({
    [`color${name}`]: fill,
    [`color${name}Text`]: text,
    [`color${name}TextHover`]: text,
    [`color${name}TextActive`]: text,
    [`color${name}Bg`]: mixHex(fill, paper, wash),
    [`color${name}Border`]: mixHex(fill, paper, 0.3),
  });
  return {
    ...family("Error", c.signal, c.signalInk),
    ...family("Success", c.evergreen, c.evergreenInk),
    ...family("Warning", tokens.status.pending, tokens.status.pendingInk),
    ...family("Info", c.amber, c.amber),
  };
}

function shadowToken(tokens: AppearanceTokens): AntdToken {
  const { card, raised, overlay } = tokens.shadow;
  return {
    boxShadowTertiary: card,
    boxShadowCard: card,
    boxShadow: raised,
    boxShadowSecondary: raised,
    boxShadowDrawerRight: overlay,
    boxShadowDrawerLeft: overlay,
    boxShadowDrawerUp: overlay,
    boxShadowDrawerDown: overlay,
  };
}

/** 外观对应的 antd 全局 token(颜色 + 阴影;圆角 / 高度 / 字号不在这里)。 */
export function createEasyAntdAppearanceToken(tokens: AppearanceTokens): AntdToken {
  return { ...textAndSurfaceToken(tokens), ...actionToken(tokens), ...statusToken(tokens), ...shadowToken(tokens) };
}

/** 状态文字色(`-ink`):antd 拿基础状态色当文字的组件用它覆盖。 */
function statusInks(tokens: AppearanceTokens): { colorError: string; colorWarning: string; colorSuccess: string } {
  return { colorError: tokens.color.signalInk, colorWarning: tokens.status.pendingInk, colorSuccess: tokens.color.evergreenInk };
}

/** 危险按钮:实心底与描边 / 文字按钮的字都用 `--signal-ink`(`--signal` 上白字只有 3.9:1),悬停叠 10% 纸色。 */
function dangerButton(tokens: AppearanceTokens): AntdToken {
  const ink = tokens.color.signalInk;
  return { colorError: ink, colorErrorHover: mixHex(ink, tokens.color.paper, 0.9), colorErrorActive: ink };
}

/** 输入类组件:聚焦描边走强调色(焦点色),悬停描边走墨色透明叠加 —— 不跟主操作色。 */
const FIELD_COMPONENTS = ["Input", "InputNumber", "Select", "DatePicker", "Mentions"] as const;

/**
 * 与别的 antd 组件共用样式钩子的暴露件 → 承载它们 token 的组件键:TimePicker 用 `DatePicker` 的样式,
 * AutoComplete / TreeSelect / Cascader 的输入框用 `Select` 的样式,所以焦点环 / 悬停描边写在宿主键上就对它们生效,
 * 不另设组件键(antd 不读 `TimePicker` / `AutoComplete` 键)。ColorPicker 没有自己的组件 token:颜色与圆角走全局 token;但它的触发器聚焦描边读 `colorPrimary`(全局是操作色),所以在 `ColorPicker` 键下单独覆盖成焦点色,同输入框。
 */
export const EASY_ANTD_TOKEN_HOST = {
  TimePicker: "DatePicker",
  AutoComplete: "Select",
  TreeSelect: "Select",
  Cascader: "Select",
} as const;

/** 树 / 级联 / 滑块 / 分页的选中、悬停与轨道颜色:选中 = 操作色浅底,悬停 = 墨色 4% 叠加,焦点环同输入框(强调色)。 */
function pickerSurfaceComponents(tokens: AppearanceTokens): Record<string, AntdToken> {
  const c = tokens.color;
  const action = actionFamilyOf(tokens);
  const tree: AntdToken = { nodeHoverBg: withAlpha(c.ink, "0.04"), nodeSelectedBg: action.soft, nodeSelectedColor: c.ink };
  return {
    Tree: { ...tree, directoryNodeSelectedBg: action.soft, directoryNodeSelectedColor: c.ink },
    TreeSelect: tree,
    Cascader: { optionSelectedBg: action.soft, optionSelectedColor: c.ink },
    Slider: {
      railBg: c.hairline,
      railHoverBg: c.hairlineStrong,
      trackBg: action.base,
      trackHoverBg: action.hover,
      handleColor: action.base,
      handleActiveColor: action.active,
      handleActiveOutlineColor: withAlpha(c.amber, "0.20"),
      dotBorderColor: c.hairlineStrong,
      dotActiveBorderColor: action.base,
    },
    Pagination: { itemActiveColor: action.base, itemActiveColorHover: action.hover },
  };
}

/**
 * 外观对应的 antd 组件级 token:输入框焦点 = 强调色(TimePicker / AutoComplete / TreeSelect / Cascader 经 `EASY_ANTD_TOKEN_HOST` 同色);
 * 树 / 级联 / 滑块 / 分页的选中与轨道颜色见 `pickerSurfaceComponents`;表格行线 = 浅发丝线、选中行 = `--row-selected`;进度条 = 操作色;
 * 按钮去掉 antd 的投影;Form 校验提示与 Tag 文字用状态文字色(实心 Tag 的底也随之变深,白字更清楚)。
 * 危险按钮的底与文字用 `--signal-ink`(白字过 AA),与原生 EasyUI 危险按钮一致。
 * `EasyAntdConfig` 先铺这一层,再按组件浅合并宿主的 `components`。
 */
export function createEasyAntdAppearanceComponents(tokens: AppearanceTokens): Record<string, AntdToken> {
  const c = tokens.color;
  const field: AntdToken = {
    activeBorderColor: c.amber,
    hoverBorderColor: withAlpha(c.ink, "0.30"),
    activeShadow: `0 0 0 2px ${withAlpha(c.amber, "0.15")}`,
  };
  const components: Record<string, AntdToken> = {
    Table: { borderColor: c.hairlineSoft, rowSelectedBg: c.rowSelected, rowSelectedHoverBg: c.rowSelected },
    Form: statusInks(tokens),
    Tag: statusInks(tokens),
    Progress: { defaultColor: actionFamilyOf(tokens).base },
    Button: { primaryShadow: "none", dangerShadow: "none", defaultShadow: "none", ...dangerButton(tokens) },
  };
  for (const name of FIELD_COMPONENTS) components[name] = { ...field };
  // ColorPicker 聚焦描边 / 悬停描边 / 焦点环读的是 `colorPrimary` / `colorPrimaryHover` / `controlOutline`:只在本组件键下换成输入框的同一套色。
  components.ColorPicker = { colorPrimary: c.amber, colorPrimaryHover: field.hoverBorderColor, controlOutline: withAlpha(c.amber, "0.15") };
  for (const [name, token] of Object.entries(pickerSurfaceComponents(tokens))) components[name] = { ...components[name], ...token };
  return components;
}
