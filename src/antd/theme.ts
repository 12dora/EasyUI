/**
 * The shared antd 6 theme token.
 *
 * Geometry comes from `control-tokens`, so antd's Input / Select / DatePicker /
 * InputNumber end up the same height (32px) and the same radius (6px) as the
 * kit's own Field / Button; the colours are the resolved values of the default
 * appearance (antd's JS theme API cannot read CSS variables — `EasyAntdConfig`
 * recomputes them for the live appearance via `./appearance-token`), so an antd
 * table and a native EasyUI page look like one set of controls.
 *
 * This module imports no antd code — a host can spread it into its own
 * `ConfigProvider` without going through `EasyAntdProvider`, and can reach it
 * without loading antd at all via `@easy-enterprise/ui/antd/theme`.
 */

import { ANTD_SCREEN_TOKEN } from "../breakpoints";
import { ANTD_CONTROL_STATE_TOKEN, ANTD_CONTROL_TOKEN, CONTROL } from "../control-tokens";
import { DURATION, EASE_OUT_PAPER, EASE_POP, EASE_PRESS } from "../motion";
import { DEFAULT_SITE_APPEARANCE } from "../appearance/types";
import { LAYER_Z } from "../primitives/layer-tiers";
import { DENSITY_SCALE, FONT, SHADOW, TYPE_SCALE, appearanceTokens, toCubicBezier } from "../tokens";
import { createEasyAntdAppearanceToken } from "./appearance-token";

/** Arbitrary antd theme token overrides; kept loose so hosts are not gated on antd's type exports. */
export type EasyAntdToken = Record<string, string | number | boolean>;

export {
  EASY_ANTD_TOKEN_HOST,
  EASY_APPEARANCE_RADIUS,
  actionFamilyOf,
  createEasyAntdAppearanceComponents,
  createEasyAntdAppearanceToken,
  type AntdActionFamily,
} from "./appearance-token";

/**
 * Resolved elevation strings — equal `--shadow-card` / `--shadow-raised` /
 * `--shadow-overlay` in `theme.css` (antd cannot read CSS vars). 取值来自
 * `tokens.ts` 的 `SHADOW`;这里保留旧导出名,`tokens.test.ts` 比对样式表文本防漂移。
 */
export const EASY_SHADOW_CARD = SHADOW.card;
export const EASY_SHADOW_RAISED = SHADOW.raised;
export const EASY_SHADOW_OVERLAY = SHADOW.overlay;

/** antd shadow aliases mapped onto the kit's three elevation steps. */
const ANTD_SHADOW_TOKEN = {
  boxShadowTertiary: EASY_SHADOW_CARD,
  boxShadowCard: EASY_SHADOW_CARD,
  boxShadow: EASY_SHADOW_RAISED,
  boxShadowSecondary: EASY_SHADOW_RAISED,
  boxShadowDrawerRight: EASY_SHADOW_OVERLAY,
  boxShadowDrawerLeft: EASY_SHADOW_OVERLAY,
  boxShadowDrawerUp: EASY_SHADOW_OVERLAY,
  boxShadowDrawerDown: EASY_SHADOW_OVERLAY,
} as const;

export const EASY_ANTD_THEME_TOKEN = {
  ...ANTD_CONTROL_TOKEN,
  ...ANTD_CONTROL_STATE_TOKEN,
  // antd 的 xs…xxxl 屏幕名(Table `responsive` 列、Grid.useBreakpoint)与 Tailwind 同档,取自 breakpoints.ts。
  ...ANTD_SCREEN_TOKEN,
  ...ANTD_SHADOW_TOKEN,
  // 颜色取缺省外观(navy 预设、浅色、预设强调色):主操作 = 操作色,链接 / 焦点 / 信息 = 强调色。
  // `EasyAntdConfig` 运行时按当前外观重算这一层;直接展开本常量的宿主拿到的是缺省外观。
  ...createEasyAntdAppearanceToken(appearanceTokens(DEFAULT_SITE_APPEARANCE.theme, "light", null)),
  fontFamily: FONT.sans,
  // 与原生 EasyUI 文本一致:正文 14px / 行高 22px,小字 = 说明 12px;fontSizeLG 由 antd 派生为 16(= 区块 / 对话框标题)。
  fontSize: TYPE_SCALE.body.size,
  fontSizeSM: TYPE_SCALE.caption.size,
  lineHeight: TYPE_SCALE.body.lineHeight / TYPE_SCALE.body.size,
  // 动效时长 / 曲线取自 motion.ts,antd 过渡与原生 EasyUI 动效同节奏。
  motionDurationFast: `${DURATION.fast}s`,
  motionDurationMid: `${DURATION.base}s`,
  motionDurationSlow: `${DURATION.slow}s`,
  motionEaseOut: toCubicBezier(EASE_OUT_PAPER),
  motionEaseInOut: toCubicBezier(EASE_PRESS),
  // 缩放 / 滑入的下拉、气泡、提示用 antd 的 circ / quint 曲线:统一到原生弹层的 pop 曲线。
  motionEaseOutCirc: toCubicBezier(EASE_POP),
  motionEaseOutQuint: toCubicBezier(EASE_POP),
  motionEaseInOutCirc: toCubicBezier(EASE_PRESS),
} as const;

/** `--ui-gap-md` 默认值(px,缺省「行距」档);表单项间距与原生 FormGrid 行距一致。 */
export const EASY_FORM_ITEM_GAP = DENSITY_SCALE.compact.gapMd;

/** `--ui-field-gap` 默认值(px):antd 顶部标签与控件之间,与原生 Field 同一距离。 */
export const EASY_FORM_LABEL_GAP = DENSITY_SCALE.compact.fieldGap;

/** 「行距」档(`RowSpacing`,与 row-spacing.tsx 同名同值;本模块不依赖 React,不从那里导入)。 */
export type EasyFormDensity = keyof typeof DENSITY_SCALE;

/**
 * antd Form 的间距 token 跟随「行距」偏好:项间 = `--ui-gap-md`,顶部标签下距 = `--ui-field-gap`;
 * 紧凑(缺省)4 / 4,适中 8 / 4,宽松 16 / 8 —— 与原生 FormGrid / Field 同一张 `DENSITY_SCALE`。
 * antd 的 JS 主题读不到 CSS 变量,所以由 `EasyAntdConfig` 按当前档位重算一次。
 */
export function easyAntdFormToken(density: EasyFormDensity) {
  const scale = DENSITY_SCALE[density];
  return {
    itemMarginBottom: scale.gapMd,
    labelFontSize: TYPE_SCALE.label.size,
    verticalLabelPadding: `0 0 ${scale.fieldGap}px`,
  };
}

/**
 * antd 组件级默认:Form 项间距 / 标签字号 / 标签下距对齐原生 Field(标签 13px medium;紧凑档下距 4px、项间 4px)。
 * antd 没有标签字重 token:字重 500 由 theme.css(`.ant-form-item-label > label`,components 层)补上,与原生 `text-label` 一致。
 * 宿主 `components` 按组件浅合并覆盖。表格默认尺寸不是主题 token:由 `TableDensityProvider` 缺省档(`comfortable` = antd `middle`)给出。
 * 表头不画列分隔竖线(`headerSplitColor` 透明):表身没有竖线(DESIGN-SPEC 1.3),表头与表身同一口径。
 * 表格单元格纵向内边距:紧凑(`small`)4px → 正文 22px 行约 32px 高;宽松(`middle`)8px → 约 40px;横向 8px 不变。
 * 表格「紧凑 / 宽松」是账号的表格密度偏好(`TableDensityProvider` → antd `size`),与「行距」偏好各管各的。
 * 其余暴露件的几何取自 `CONTROL`(与 Input / Select 同一档高度),不再靠 antd 自己派生:分页页码、穿梭框行与表头、树节点;引导气泡的层级取 `LAYER_Z.tour`。
 * 颜色类 token(焦点环、选中底、滑块轨道…)随外观变,在 `createEasyAntdAppearanceComponents`。
 * TimePicker 与 DatePicker、AutoComplete / TreeSelect / Cascader 的输入框与 Select 在 antd 里共用同一个样式钩子,
 * 它们的高度 / 圆角 / 焦点环由全局 token 与 `DatePicker` / `Select` 的组件 token 一并覆盖(见 `EASY_ANTD_TOKEN_HOST`)。
 * FloatButton / Splitter 在 antd 里没有可映射的颜色 / 高度组件 token,走全局 token(操作色、发丝线、圆角);Splitter 的分隔线与手柄由适配件的 `!` 工具类盖色。
 * ColorPicker 的聚焦描边在 `createEasyAntdAppearanceComponents` 的 `ColorPicker` 键下单独覆盖(它读 `colorPrimary`,全局是操作色)。
 */
export const EASY_ANTD_COMPONENTS = {
  Form: easyAntdFormToken("compact"),
  Table: { headerSplitColor: "transparent", cellPaddingBlockSM: 4, cellPaddingBlockMD: 8 },
  Pagination: { itemSize: CONTROL.height, itemSizeSM: CONTROL.heightSM, itemSizeLG: CONTROL.heightLG },
  Transfer: { itemHeight: CONTROL.height, headerHeight: CONTROL.heightLG },
  Tree: { titleHeight: CONTROL.heightSM },
  TreeSelect: { titleHeight: CONTROL.heightSM },
  Tour: { zIndexPopup: LAYER_Z.tour },
} as const;

/**
 * antd `ConfigProvider wave`:关闭点击水波纹。原生 Button 只有颜色 / 按下位移反馈,
 * 全局关掉后 antd 控件与原生按钮共用同一种按压语言。自建 `ConfigProvider` 的宿主传同名常量。
 */
export const EASY_ANTD_WAVE = { disabled: true } as const;

/** subtle 级别下 antd 动效时长的缩放系数,与 motion-levels.css 的 `--duration-*` 缩放一致。 */
const EASY_SUBTLE_MOTION_SCALE = 0.6;

/** 关闭 antd 动效:motion:false 加三档时长归零(固定时长会从 CSS 变量漏出来)。 */
export const MOTION_OFF = { motion: false, motionDurationFast: "0s", motionDurationMid: "0s", motionDurationSlow: "0s" } as const;

/** 按 MotionPolicy 级别给出 antd 动效 token:none → 关闭;subtle → 时长 ×0.6;其余用默认。 */
export function easyAntdMotionToken(level: string): EasyAntdToken {
  // 主题里固定了 motionDuration*,只写 motion:false 时 CSS 变量仍是原时长,一并归零。
  if (level === "none") return MOTION_OFF;
  if (level !== "subtle") return {};
  const scale = (seconds: number) => `${Math.round(seconds * EASY_SUBTLE_MOTION_SCALE * 1000) / 1000}s`;
  return {
    motionDurationFast: scale(DURATION.fast),
    motionDurationMid: scale(DURATION.base),
    motionDurationSlow: scale(DURATION.slow),
  };
}

/**
 * The kit token with host overrides merged on top — the object a host hands to
 * `EasyAntdProvider`'s `token` prop (or to its own `ConfigProvider`).
 *
 * Use it for a deliberate, documented divergence, e.g. a rounded
 * look: `createEasyAntdTheme({ borderRadius: 10, borderRadiusSM: 10 })`. Keep the
 * control *heights* shared; diverge on radius only.
 */
export function createEasyAntdTheme(overrides: EasyAntdToken = {}): EasyAntdToken {
  return { ...EASY_ANTD_THEME_TOKEN, ...overrides };
}

/** Opt-in corner radii (px) for hosts with a friendlier look; omitted keys keep the kit defaults. */
export interface EasyAntdRadius {
  /** Form controls — antd `borderRadius` / `borderRadiusSM` / `borderRadiusXS`. Default `CONTROL.radius` (2). */
  control?: number;
  /** Cards, dialogs, popovers — antd `borderRadiusLG`. Default `CONTROL.surfaceRadius` (8). */
  surface?: number;
}

/** 圆角写成 CSS 变量,挂在 display:contents 包裹层上,让原生 EasyUI 控件与 antd 取同一值。 */
export function easyRadiusCssVars(radius: EasyAntdRadius): Record<string, string> {
  const vars: Record<string, string> = {};
  if (radius.control !== undefined) vars["--radius-control"] = `${radius.control}px`;
  if (radius.surface !== undefined) vars["--radius-surface"] = `${radius.surface}px`;
  return vars;
}

export interface EasyAntdThemeOptions {
  colorPrimary?: string;
  radius?: EasyAntdRadius;
  /** Extra raw token overrides, applied last. */
  overrides?: EasyAntdToken;
}

/**
 * Structured sibling of `createEasyAntdTheme`: pair it with the CSS vars
 * `--radius-control` / `--radius-surface` so antd and native controls agree.
 */
export function createEasyAntdThemeWith(options: EasyAntdThemeOptions = {}): EasyAntdToken {
  const { colorPrimary, radius = {}, overrides = {} } = options;
  const token: EasyAntdToken = {};
  if (colorPrimary !== undefined) token.colorPrimary = colorPrimary;
  if (radius.control !== undefined) {
    token.borderRadius = radius.control;
    token.borderRadiusSM = radius.control;
    token.borderRadiusXS = radius.control;
  }
  if (radius.surface !== undefined) token.borderRadiusLG = radius.surface;
  return createEasyAntdTheme({ ...token, ...overrides });
}
