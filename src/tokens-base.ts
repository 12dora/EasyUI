/**
 * 默认外观(navy 浅色)的静态设计 token:控件几何、基础色板、状态色、圆角、阴影、字体、字号、行距、缓动。
 *
 * 只依赖叶子模块(motion、control-size-tokens、appearance/color-math),不加载主题预设:按钮、控件令牌这类轻量模块直接从这里引入,
 * 不必为一个 `CONTROL` 把整套主题预设 / 深色 / 主色解析一并加载。公共入口 `@easy-enterprise/ui/tokens`
 * 是 tokens.ts(本文件全部再导出,另加按外观解析的 `appearanceTokens`)。
 * 依赖方向只能是 control-tokens → tokens-base:本文件不得 import control-tokens,否则循环依赖下
 * 先求值的一方会读到未初始化的常量(TDZ)。控件几何 `CONTROL` 定义在 `control-size-tokens.ts`(无依赖的叶子模块),这里再导出。
 */

import { hexChannels } from "./appearance/color-math";
import { CONTROL } from "./control-size-tokens";
import { EASE_OUT_PAPER, EASE_POP, EASE_PRESS, type CubicBezier } from "./motion";

/** 控件几何(px):定义在 `control-size-tokens.ts`(只要类名 / 尺寸档的轻量控件不必带上整份色板),这里原样再导出。 */
export { CONTROL };

/** 基础色板(默认预设 navy 浅色)。键名对应 `theme.css` 的同名变量(驼峰 ↔ 连字符)。 */
export const COLOR = {
  paper: "#FFFFFF",
  paperDeep: "#F4F5F7",
  paperSoft: "#FFFFFF",
  /** 表头 / 悬停 / 内嵌面板的弱底面。 */
  paperSubtle: "#F7F8FA",
  ink: "#1F2329",
  inkSoft: "#4E5969",
  inkFaint: "#646A73",
  hairline: "#E3E6EB",
  hairlineStrong: "#CDD2D9",
  hairlineSoft: "#EEF0F3",
  /** `--amber` = 链接 / 焦点色(主色压深 25%),antd `colorLink`。 */
  amber: "#1B4CCA",
  /** 信息提示浅底。 */
  amberSoft: "#EBF1FF",
  /** 链接按下态(`--amber-active`)。 */
  amberActive: "#1740AA",
  /** 操作色(主色的深色版):主按钮、开关、选中态。antd `colorPrimary`。 */
  action: "#0F172A",
  actionHover: "#1C2639",
  /** 选中浅底(导航当前项、选中筛选、分页当前)。 */
  actionSoft: "#EEEFF0",
  /** 选中浅底上的文字。 */
  actionInk: "#0F172A",
  /** 操作色填充上的文字。antd `colorTextLightSolid`。 */
  onAction: "#FFFFFF",
  /** 表格选中行 / 选中卡片的浅底(比 actionSoft 更淡,行内弱文字仍过 AA)。antd `controlItemBgActive`。 */
  rowSelected: "#F5F6F6",
  /** 导航当前项的指示条 / 文字 / 图标(`--nav-active` = 链接档,同 `amber`)。 */
  navActive: "#1B4CCA",
  /** 导航当前项浅底(`--nav-active-soft`,链接档 8% 叠在卡片底上的实色)。 */
  navActiveSoft: "#EDF1FB",
  /** 次级按钮浅底(`--secondary-fill`,链接档 10% 叠在卡片底上;悬停 16%)。 */
  secondaryFill: "#E8EDFA",
  secondaryFillHover: "#DBE2F7",
  /** 次级按钮文字(`--secondary-ink`,浅色 = 链接档)。 */
  secondaryInk: "#1B4CCA",
  signal: "#E5484D",
  signalInk: "#CB2634",
  /** 危险实色浅底。 */
  signalSoft: "#FDECEE",
  bond: "#4F46E5",
  evergreen: "#16A34A",
  evergreenInk: "#0B7A45",
  /** 成功实色浅底。 */
  evergreenSoft: "#E7F6EE",
  plum: "#C026D3",
  plumInk: "#A21CAF",
} as const;

/** 状态色(`--status-*`)。 */
export const STATUS_COLOR = {
  /** 草稿:只做圆点 / 轨道(非文字,对 paper / paper-deep ≥ 3:1),不承载文字。 */
  draft: "#838B97",
  pending: "#E8920C",
  pendingInk: "#A35C00",
  /** 警告实色浅底。 */
  pendingSoft: "#FFF3E0",
  active: "#16A34A",
  stop: "#E5484D",
  archive: "#4E5969",
} as const;

/** 主操作按钮的基色 / 悬停 / 按下色 —— `--action` / `--action-hover`(= `--ink-hover`)/ `--ink-active`。 */
export const NAVY_ACTION = {
  base: COLOR.action,
  hover: COLOR.actionHover,
  active: "#0B101D",
} as const;

export type ColorToken = keyof typeof COLOR;
export type StatusColorToken = keyof typeof STATUS_COLOR;

/** COLOR 键 → `theme.css` 变量名;`null` 表示只存在于 JS 侧(目前没有)。 */
export const COLOR_CSS_VAR: Record<ColorToken, string | null> = {
  paper: "--paper",
  paperDeep: "--paper-deep",
  paperSoft: "--paper-soft",
  paperSubtle: "--paper-subtle",
  ink: "--ink",
  inkSoft: "--ink-soft",
  inkFaint: "--ink-faint",
  hairline: "--hairline",
  hairlineStrong: "--hairline-strong",
  hairlineSoft: "--hairline-soft",
  amber: "--amber",
  amberSoft: "--amber-soft",
  amberActive: "--amber-active",
  action: "--action",
  actionHover: "--action-hover",
  actionSoft: "--action-soft",
  actionInk: "--action-ink",
  onAction: "--on-action",
  rowSelected: "--row-selected",
  navActive: "--nav-active",
  navActiveSoft: "--nav-active-soft",
  secondaryFill: "--secondary-fill",
  secondaryFillHover: "--secondary-fill-hover",
  secondaryInk: "--secondary-ink",
  signal: "--signal",
  signalInk: "--signal-ink",
  signalSoft: "--signal-soft",
  bond: "--bond",
  evergreen: "--evergreen",
  evergreenInk: "--evergreen-ink",
  evergreenSoft: "--evergreen-soft",
  plum: "--plum",
  plumInk: "--plum-ink",
};

/** STATUS_COLOR 键 → `theme.css` 变量名。 */
export const STATUS_CSS_VAR: Record<StatusColorToken, string> = {
  draft: "--status-draft",
  pending: "--status-pending",
  pendingInk: "--status-pending-ink",
  pendingSoft: "--status-pending-soft",
  active: "--status-active",
  stop: "--status-stop",
  archive: "--status-archive",
};

/** `#0F172A` → `[15, 23, 42]`。只接受 6 位 hex;实现归 `appearance/color-math.ts` 的 `hexChannels`(唯一属主)。 */
export function hexToRgb(hex: string): [number, number, number] {
  return hexChannels(hex);
}

/** `#0F172A` → `"15 23 42"`:`theme.css` 里 `rgb(var(--x) / a)` 用的通道写法。 */
export function toCssChannels(hex: string): string {
  return hexToRgb(hex).join(" ");
}

/**
 * `#0F172A` + `"0.15"` → `"rgba(15, 23, 42, 0.15)"`。透明度用字符串传入,
 * 保留调用方写的位数(`0.10` 不会被格式化成 `0.1`)。
 */
export function withAlpha(hex: string, alpha: string): string {
  return `rgba(${hexToRgb(hex).join(", ")}, ${alpha})`;
}

/** 圆角(CSS 字符串;数值形态见 `CONTROL.radius` / `CONTROL.surfaceRadius`)。 */
export const RADIUS = {
  control: `${CONTROL.radius}px`,
  surface: `${CONTROL.surfaceRadius}px`,
  dialog: `${CONTROL.dialogRadius}px`,
} as const;

/**
 * 三档阴影 —— `--shadow-card` / `--shadow-raised` / `--shadow-overlay` 把 `var(--shadow-ink)` 代入
 * 默认值(`31 35 41`)后的解析形态,逐字一致(测试核对)。
 */
export const SHADOW = {
  card: "0 1px 2px rgb(31 35 41 / 0.05)",
  raised: "0 6px 16px -4px rgb(31 35 41 / 0.10), 0 2px 4px -2px rgb(31 35 41 / 0.06)",
  overlay: "0 18px 40px -12px rgb(31 35 41 / 0.22)",
} as const;

/** 字体只引用 CSS 变量:字体栈留在 `theme.css`,宿主可覆盖 `--font-geist-*`。 */
export const FONT = {
  sans: "var(--font-sans)",
  mono: "var(--font-mono)",
} as const;

/**
 * 字号档(px):`--text-size-*` 与 `--text-size-*-lh`(正文 14/22,说明 12/18,新增字段标签 13/20 medium,
 * 卡片标题 / 对话框与抽屉标题与区块标题同为 16/24)。`label` 另有字重 `--text-size-label-weight`(见 `LABEL_FONT_WEIGHT`)。
 */
export const TYPE_SCALE = {
  pageTitle: { size: 22, lineHeight: 28 },
  sectionTitle: { size: 16, lineHeight: 24 },
  cardTitle: { size: 16, lineHeight: 24 },
  body: { size: 14, lineHeight: 22 },
  bodyPlus: { size: 16, lineHeight: 24 },
  label: { size: 13, lineHeight: 20 },
  caption: { size: 12, lineHeight: 18 },
  /** 半高控件(16px,`ControlSize "2xs"`)与 `FieldStack` 行的文字:12px、行高 14(16 减上下边框)。 */
  micro: { size: 12, lineHeight: 14 },
  stat: { size: 26, lineHeight: 32 },
  prose: { size: 15, lineHeight: 28 },
} as const;

/** 字段标签字重(`text-label` 自带,= `--text-size-label-weight`)。 */
export const LABEL_FONT_WEIGHT = 500;

/**
 * 「行距」偏好三档的纵向 / 横向节奏(px),与 theme.css `:root[data-ui-density=…]` 逐项相等(测试核对)。
 * `fieldGap` 标签 → 控件;`gapMd` 字段行距 = FormGrid 列缝;`gapLg` 卡片列缝;`sectionGap` 分区之间。
 * 其余是跟随行距的表面:`cardPad` 卡片(md)内边距、`cardHeaderPb` 卡片头下距、`listRowPy` 列表行上下内边距、
 * `descRowGap` / `descColGap` 描述列表行缝 / 列缝、`pageHeaderPb` 页头下距、`pageHeaderFactsMt` 页头关键事实行上距、`shellPb` 主区底部留白(≥ md)、
 * `shellPx` / `shellPxXl` 主区左右内边距(md / xl)、`dialogPx` / `dialogPy` 对话框 / 抽屉正文内边距。
 * 缺省档是 `compact`(SSR 首屏即此档):`compact` 为紧凑档(字段行距 4、卡片内边距 8),`cozy` 为适中档,`comfortable` 为宽松档。
 * 没有读时别名:已存的 `compact` 直接取新紧凑值。
 */
export const DENSITY_SCALE = {
  compact: {
    gapSm: 4, gapMd: 4, gapLg: 8, fieldGap: 4, sectionGap: 12,
    cardPad: 8, cardHeaderPb: 4, listRowPy: 4, descRowGap: 4, descColGap: 12, pageHeaderPb: 4, pageHeaderFactsMt: 4,
    shellPb: 12, shellPx: 12, shellPxXl: 16, dialogPx: 16, dialogPy: 12,
  },
  cozy: {
    gapSm: 4, gapMd: 8, gapLg: 12, fieldGap: 4, sectionGap: 16,
    cardPad: 12, cardHeaderPb: 8, listRowPy: 6, descRowGap: 6, descColGap: 16, pageHeaderPb: 8, pageHeaderFactsMt: 8,
    shellPb: 16, shellPx: 16, shellPxXl: 24, dialogPx: 20, dialogPy: 16,
  },
  comfortable: {
    gapSm: 8, gapMd: 16, gapLg: 16, fieldGap: 8, sectionGap: 24,
    cardPad: 16, cardHeaderPb: 12, listRowPy: 10, descRowGap: 10, descColGap: 24, pageHeaderPb: 16, pageHeaderFactsMt: 12,
    shellPb: 24, shellPx: 24, shellPxXl: 32, dialogPx: 24, dialogPy: 20,
  },
} as const;

/** `DENSITY_SCALE` 键 → theme.css 变量名(两边逐项相等,测试与图库共用)。 */
export const DENSITY_CSS_VAR = {
  gapSm: "--ui-gap-sm",
  gapMd: "--ui-gap-md",
  gapLg: "--ui-gap-lg",
  fieldGap: "--ui-field-gap",
  sectionGap: "--ui-section-gap",
  cardPad: "--ui-card-pad",
  cardHeaderPb: "--ui-card-header-pb",
  listRowPy: "--ui-list-row-py",
  descRowGap: "--ui-desc-row-gap",
  descColGap: "--ui-desc-col-gap",
  pageHeaderPb: "--ui-page-header-pb",
  pageHeaderFactsMt: "--ui-page-header-facts-mt",
  shellPb: "--ui-shell-pb",
  shellPx: "--ui-shell-px",
  shellPxXl: "--ui-shell-px-xl",
  dialogPx: "--ui-dialog-px",
  dialogPy: "--ui-dialog-py",
} as const satisfies Record<keyof (typeof DENSITY_SCALE)["compact"], string>;

/** `[0.16, 1, 0.3, 1]` → `"cubic-bezier(0.16, 1, 0.3, 1)"`(`--ease-*` 的写法)。 */
export function toCubicBezier(curve: CubicBezier): string {
  return `cubic-bezier(${curve.join(", ")})`;
}

/** 动效曲线的 CSS 形态(值来自 motion.ts)。 */
export const EASING = {
  outPaper: toCubicBezier(EASE_OUT_PAPER),
  press: toCubicBezier(EASE_PRESS),
  pop: toCubicBezier(EASE_POP),
} as const;

/** 动效时长原样转出,调用方从一个入口拿全部 token。 */
export { DURATION } from "./motion";
