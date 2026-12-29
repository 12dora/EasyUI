/**
 * Shared form-control geometry contract.
 *
 * Both the enterprise kit and the host antd theme must agree on these numbers so
 * that a form control, a form-control button, and a lookup trigger in one row
 * share identical rendered box height and corner radius.
 *
 * Chosen values (compact form density):
 * | Role              | px  | Tailwind / antd key                          |
 * |-------------------|-----|----------------------------------------------|
 * | Form control      | 32  | `h-8` / antd `controlHeight`                 |
 * | Toolbar compact   | 24  | `h-6` / antd `controlHeightSM`               |
 * | Half height (2xs) | 16  | `h-4` / antd small + theme.css `.easy-size-2xs` |
 * | Large             | 40  | `h-10` / antd `controlHeightLG`              |
 * | Control radius    | 6   | `rounded-[var(--radius-control)]` / antd `borderRadius` (+SM)  |
 * | Surface radius    | 8   | cards — `--radius-surface` / antd `borderRadiusLG` |
 * | Dialog radius     | 12  | dialogs / drawers — `--radius-dialog`        |
 *
 * App code must import these tokens (or the Tailwind classes below) instead of
 * inventing one-off `h-[34px]` / `min-h-10` overrides.
 */

import { COLOR, CONTROL, NAVY_ACTION, withAlpha } from "./tokens-base";

/**
 * Numeric geometry — safe for antd theme, inline styles, and tests.
 * 定义在 `tokens-base.ts`(JS 侧唯一取值来源,`tokens.ts` 原名再导出);这里原名转出,既有 import 路径不变。
 */
export { CONTROL };

/**
 * Default resolved colours for hosts whose CSS theme uses the values from
 * `theme.css`. Native enterprise fields continue to consume the host's
 * `--paper-soft`, `--ink`, and `--amber` variables through Tailwind classes;
 * this resolved palette is only the default adapter for antd's JS theme API.
 */
export const CONTROL_STATE = {
  background: COLOR.paper,
  border: withAlpha(COLOR.ink, "0.15"),
  borderSecondary: withAlpha(COLOR.ink, "0.10"),
  hoverBorder: withAlpha(COLOR.ink, "0.30"),
  focusBorder: COLOR.amber,
  /** antd Input/Select `activeBorderColor` derives from `colorPrimary`. */
  activeBorder: COLOR.amber,
  /** Pressed primary actions, distinct from a focused/active field border. */
  primaryActionActive: COLOR.amberActive,
} as const;

/** Host-themed CSS values retained for opt-in native-control adapters. */
export const CONTROL_STATE_STYLE = {
  "--control-border-hover": "rgb(var(--ink) / 0.30)",
  "--control-border-focus": "rgb(var(--amber))",
  "--control-border-active": "rgb(var(--amber))",
} as const;

// 纯类名片段(CONTROL_STATE_CLASS / CONTROL_CLASS / CONTROL_SURFACE_CLASS / CONTROL_SIZE_CLASS / CONTROL_TEXT_INSET_* / CONTROL_INVALID_CLASS)
// 定义在叶子模块 `control-class-tokens.ts`:按钮、字段这类轻量控件直接从那里取,不把这里的色板 / antd 主题常量(tokens-base)带进分包。
export {
  CONTROL_CLASS,
  CONTROL_INVALID_CLASS,
  CONTROL_SIZE_CLASS,
  CONTROL_STATE_CLASS,
  CONTROL_SURFACE_CLASS,
  CONTROL_TEXT_INSET_CLASS,
  CONTROL_TEXT_INSET_PX,
} from "./control-class-tokens";

// `ANTD_CONTROL_SIZE`(尺寸档 → antd size 的纯数据)定义在叶子模块 `control-size-tokens.ts`,这里原名再导出。
export { ANTD_CONTROL_SIZE } from "./control-size-tokens";

/**
 * antd `ConfigProvider` theme.token fragment. Host apps spread this into their
 * antd theme so control height/radius match the enterprise kit.
 *
 * Example:
 * ```ts
 * token: { ...ANTD_CONTROL_TOKEN, colorPrimary: COLOR.amber, ... }
 * ```
 */
export const ANTD_CONTROL_TOKEN = {
  controlHeight: CONTROL.height,
  controlHeightSM: CONTROL.heightSM,
  controlHeightLG: CONTROL.heightLG,
  borderRadius: CONTROL.radius,
  borderRadiusSM: CONTROL.radius,
  borderRadiusLG: CONTROL.surfaceRadius,
  borderRadiusXS: CONTROL.radius,
} as const;

/**
 * antd `components.Button` fragment — navy action buttons.
 *
 * Buttons follow the enterprise kit's primary action colour (`bg-ink` navy,
 * see `primitives/button.tsx`), NOT the blue control accent. Blue (#2563EB)
 * remains the selection/focus accent for fields, checkboxes and focus rings;
 * filled action buttons are navy so antd surfaces match native EasyUI pages.
 */
export const ANTD_NAVY_BUTTON_TOKEN = {
  colorPrimary: NAVY_ACTION.base,
  colorPrimaryHover: NAVY_ACTION.hover,
  colorPrimaryActive: NAVY_ACTION.active,
  primaryShadow: "none",
} as const;

export interface ControlStatePalette {
  background: string;
  border: string;
  borderSecondary: string;
  hoverBorder: string;
  focusBorder: string;
  primaryActionActive: string;
}

/**
 * Adapt one host's resolved enterprise palette to antd. Hosts that override
 * the CSS theme variables pass their matching resolved colours here.
 */
export function createAntdControlStateToken(palette: ControlStatePalette) {
  return {
    colorBgContainer: palette.background,
    colorBorder: palette.border,
    colorBorderSecondary: palette.borderSecondary,
    colorPrimaryHover: palette.hoverBorder,
    colorPrimary: palette.focusBorder,
    colorPrimaryActive: palette.primaryActionActive,
  } as const;
}

/** antd adapter matching the default enterprise `theme.css` palette. */
export const ANTD_CONTROL_STATE_TOKEN = createAntdControlStateToken(CONTROL_STATE);
