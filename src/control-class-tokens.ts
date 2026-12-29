/**
 * 表单控件的纯类名片段(无 "use client"、无依赖的叶子模块):按钮、原生字段、筛选栏、分段切换等轻量控件直接从这里取,
 * 不经 `control-tokens.ts`(那里还有给 antd JS 主题用的解析色值,依赖 tokens-base 的色板)。
 * `control-tokens.ts` / 根入口原名再导出,公共 API 不变。几何数值见 `control-size-tokens.ts` 的 `CONTROL`。
 */

import type { ControlSize } from "./control-size-tokens";

/** Theme-aware class fragments preserving the enterprise field default. */
export const CONTROL_STATE_CLASS = {
  hoverBorder: "hover:border-ink/30",
  focusBorder: "focus:border-[rgb(var(--amber))]",
} as const;

/**
 * Tailwind class fragments that match `CONTROL`. Prefer these over raw pixel
 * strings so page lanes stay in lockstep with the kit.
 */
export const CONTROL_CLASS = {
  /** Form-control height — inputs, form-control buttons, lookup triggers. */
  height: "h-8",
  /** xs 行内按钮 / 行动作文字的盒高 = 紧凑行高变量(`--ui-compact-row-h`,1.5rem = 24px,与旧的 `h-6` 同值、随根字号同缩放;没引 theme.css 的宿主走 1.5rem 兜底)。 */
  heightXS: "h-[var(--ui-compact-row-h,1.5rem)]",
  /** 半高档(16px);粗指针下回到 sm 的 24px。 */
  height2XS: "h-4 pointer-coarse:h-6",
  heightSM: "h-6",
  heightLG: "h-10",
  /** Form-control corner radius. */
  radius: "rounded-[var(--radius-control)]",
  /**
   * Full native field box: height + radius + soft surface fill used by
   * enterprise Input/Select/Textarea. Pair with antd controls that use the
   * same height/radius via the host theme bridge.
   */
  fieldBox:
    "h-8 rounded-[var(--radius-control)] bg-paper-soft border border-ink/15 px-2.5 text-body",
  /** Button size class for buttons that sit beside antd form controls. */
  buttonControl: "h-8 px-4 text-body tracking-wide",
} as const;

/** 原生字段的表面(圆角 + 底色 + 描边),与尺寸档无关。 */
export const CONTROL_SURFACE_CLASS = "rounded-[var(--radius-control)] bg-paper-soft border border-ink/15";

/**
 * 控件尺寸(`ControlSize`:2xs 16 / sm 24 / md 32 / lg 40,DESIGN-SPEC §2.1)的类名片段。
 * `field` = 单行字段的高度 + 水平内边距 + 字号;`textarea` 不给高度(多行随内容长)。
 * 只要高度时用 control-size.tsx 的 `CONTROL_SIZE_HEIGHT_CLASS`。
 * md 与历史的 `CONTROL_CLASS.fieldBox` 同盒。类名必须是完整字面量,Tailwind 才扫得到。
 * 字号与 antd 同档:sm / md 正文 14/22(antd small / middle 都用 `fontSize`),sm 的 22px 行盒加上下边框正好 24px;
 * 粗指针下 theme.css 把原生与 antd 输入控件统一改成 16px(防 iOS 聚焦放大)。
 * 2xs(半高)文字 micro 12/14,无上下内边距:14px 行盒 + 上下边框正好 16px;粗指针下整体回到 sm(盒高 24、正文行高 22)。
 * 多行文本不做半高,2xs 的 textarea 与 sm 相同。
 */
export const CONTROL_SIZE_CLASS = {
  "2xs": {
    field: "h-4 px-1 py-0 text-micro pointer-coarse:h-6 pointer-coarse:px-2 pointer-coarse:text-body",
    textarea: "px-2 py-0.5 text-body",
  },
  sm: { field: "h-6 px-2 text-body", textarea: "px-2 py-0.5 text-body" },
  md: { field: "h-8 px-2.5 text-body", textarea: "px-2.5 py-1 text-body" },
  // lg 文字 16/24(text-body-plus 自带行高)= antd fontSizeLG / lineHeightLG,原生与 antd 大号输入同一行盒。
  lg: { field: "h-10 px-3 text-body-plus", textarea: "px-3 py-1.5 text-body-plus" },
} as const satisfies Record<ControlSize, { field: string; textarea: string }>;

/**
 * 控件内文字起点(px,含 1px 描边)= antd 适配件输入 / 下拉的文字起点:md / lg 为 controlPaddingHorizontal 12,sm 为 8;
 * 2xs 为 theme.css 半高规则的 4px 内边距 + 描边,粗指针下回到 sm。原生字段(`CONTROL_SIZE_CLASS.field`)比它少 1px,
 * 与控件并排的只读文字(`ControlText`)对齐 antd 的起点。
 */
export const CONTROL_TEXT_INSET_PX: Readonly<Record<ControlSize, number>> = { "2xs": 5, sm: 8, md: 12, lg: 12 };

/** `CONTROL_TEXT_INSET_PX` 的水平内边距类名(完整字面量,Tailwind 才扫得到);`2xs` 粗指针下回到 sm 的 8px。 */
export const CONTROL_TEXT_INSET_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "px-[5px] pointer-coarse:px-2",
  sm: "px-2",
  md: "px-3",
  lg: "px-3",
};

/**
 * 校验失败(`aria-invalid="true"`,Field 带 error 时自动写)的描边 / 外环:走 `--signal`,
 * 聚焦时仍保持红色描边,不被 amber 聚焦色盖掉。
 */
export const CONTROL_INVALID_CLASS =
  "aria-[invalid=true]:border-[rgb(var(--signal))] aria-[invalid=true]:focus:border-[rgb(var(--signal))] " +
  "aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-[rgb(var(--signal))]/30";
