/** 控件尺寸的纯数据(无 "use client"),服务端组件也能读取。 */

/**
 * 控件几何(px)—— 表单控件 / 按钮 / 查找触发器同一行等高同圆角的契约,
 * 详见 control-tokens.ts 头注释。定义在这里(不在 tokens-base):勾选 / 开关这类只要尺寸档的控件不必把色板一并带进首屏;`tokens-base` / `@easy-enterprise/ui/tokens` 原样再导出。antd 主题、内联样式、测试都可直接用。
 */
export const CONTROL = {
  /** Primary form-control height (px);= antd 缺省 32。 */
  height: 32,
  /** Extra-compact inline/table action height (px);与 sm 同高。 */
  heightXS: 24,
  /** 半高档(px)= md 的一半:表格单元格里上下叠放两个设置(`ControlSize "2xs"`、`FieldStack`),仅桌面细指针。 */
  height2XS: 16,
  /** Compact / toolbar height (px). */
  heightSM: 24,
  /** Large control height (px). */
  heightLG: 40,
  /** Shared corner radius for form controls and buttons (px). */
  radius: 6,
  /** Radius for cards, popovers and other surfaces (px). */
  surfaceRadius: 8,
  /** Radius for dialogs and drawers (px). */
  dialogRadius: 12,
} as const;

/**
 * 紧凑行高(px)= `CONTROL.heightXS`:紧凑版式里一行文字、徽标(`Badge`,盒高 20px 居中)与 xs 行内链接按钮(24px)共用的行盒高度,
 * 同一基线、不随内容错位。theme.css 的 `--ui-compact-row-h`(1.5rem,与 24px 同值、随根字号缩放,与密度档无关)是同一个值的 CSS 变量;xs 行内按钮(`CONTROL_CLASS.heightXS`)、`RowActionText` 与 `TileGrid` 的三个槽都按它取高。
 * 数值与 `CONTROL.heightXS` 由测试锁定,不会各改各的。
 */
export const COMPACT_ROW_PX = CONTROL.heightXS;

/** 紧凑行高的 CSS 变量名(theme.css 定义,值 = `COMPACT_ROW_PX`)。 */
export const COMPACT_ROW_VAR = "--ui-compact-row-h";

/** 标准三档:sm 24 / md 32 / lg 40(DESIGN-SPEC §2.1)。不认识半高档的组件按这三档取几何。 */
export type StandardControlSize = "sm" | "md" | "lg";

/**
 * 控件尺寸档。`2xs` = 半高(16px,md 的一半):只给表格单元格里上下叠放的两个设置(`FieldStack`),
 * 仅桌面细指针;粗指针(触屏)下按 sm 渲染。原生字段(`Input` / `Select`)、`Field` 控件槽、
 * antd 的 `FieldInput` / `FieldInputNumber` 原生支持;其余组件经 `standardControlSize` 按 sm 渲染。
 */
export type ControlSize = "2xs" | StandardControlSize;

/** 半高档 → sm,其余原样:不原生支持 `2xs` 的组件(分段切换、筛选栏、工具栏、按钮、勾选 / 开关、页签、选择器…)统一经这里取几何。 */
export function standardControlSize(size: ControlSize): StandardControlSize {
  return size === "2xs" ? "sm" : size;
}

/** 各尺寸的控件高度(px),antd 主题、内联样式与测试共用。 */
export const CONTROL_SIZE_PX: Readonly<Record<ControlSize, number>> = {
  "2xs": CONTROL.height2XS,
  sm: CONTROL.heightSM,
  md: CONTROL.height,
  lg: CONTROL.heightLG,
};

/** 各尺寸的高度类名,与 `CONTROL_CLASS.height2XS / heightSM / height / heightLG` 一致;`2xs` 在粗指针下回到 sm 的 24px。 */
export const CONTROL_SIZE_HEIGHT_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "h-4 pointer-coarse:h-6",
  sm: "h-6",
  md: "h-8",
  lg: "h-10",
};

/**
 * 各尺寸的最小高度类名:Field 控件槽、带文字的勾选 / 开关行与同尺寸输入框同高(内容可以更高,如折行文字)。
 * `2xs` 在粗指针下回到 sm(与 theme.css 的触屏回退一致)。类名必须是完整字面量,Tailwind 才扫得到。
 */
export const CONTROL_SIZE_MIN_HEIGHT_CLASS: Readonly<Record<ControlSize, string>> = {
  "2xs": "min-h-4 pointer-coarse:min-h-6",
  sm: "min-h-6",
  md: "min-h-8",
  lg: "min-h-10",
};

/**
 * `ControlSize` → antd `size` / `ConfigProvider componentSize`(高度分别对应 controlHeightSM / controlHeight / controlHeightLG)。
 * antd 没有 16px 档:2xs 取最近的 small 作底,再由适配件加 `easy-size-2xs` 根类、theme.css 压成 16px(粗指针下保持 small 的 24px)。
 */
export const ANTD_CONTROL_SIZE = {
  "2xs": "small",
  sm: "small",
  md: "middle",
  lg: "large",
} as const satisfies Record<ControlSize, "small" | "middle" | "large">;
