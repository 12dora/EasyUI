import { CONTROL_CLASS } from "../control-class-tokens";

/** 纯 class 构建(无 "use client"):服务端组件也能直接调用 buttonClasses()。只放类名字符串,不放 React 结构(本模块会被复制进多个分包)。 */

export type ButtonVariant = "primary" | "ghost" | "ghost-danger" | "danger" | "secondary" | "outline" | "link";
/**
 * `xs` — inline / table-row actions (24px, caption text, 14px icons).
 * `sm` — independent toolbar actions (24px, same height as `xs`, roomier padding).
 * `md` — default / form-control peer (32px); same box as antd `controlHeight`.
 * `lg` — large emphasis actions (40px).
 */
export type ButtonSize = "xs" | "sm" | "md" | "lg";

/** 加载中:紧跟 spinner 的前置图标隐藏,spinner 占用图标位,宽度不跳。 */
const LOADING_SLOT = "[&>[data-part=spinner]+svg]:hidden";

/** 动作进行中(`aria-busy`)与禁用同款外观:busy 不用原生 disabled,按钮保留焦点。 */
const ACTION_FILL =
  "bg-action text-on-action border border-action hover:bg-action-hover hover:border-action-hover active:translate-y-px disabled:bg-action/40 disabled:border-transparent disabled:cursor-not-allowed aria-busy:bg-action/40 aria-busy:border-transparent aria-busy:cursor-not-allowed";

const VARIANTS: Record<ButtonVariant, string> = {
  // 层级:primary > secondary > outline > ghost。同一区域最多一个 primary、一个 secondary。
  // 「深色统一」:主按钮用主色的深色版(`--action`,默认蓝即海军蓝)填充。
  primary: ACTION_FILL,
  // 次级按钮:链接档浅底 + 链接色字,无可见描边(透明描边保证与其他变体同高);禁用同 outline 降透明度。
  secondary:
    "bg-secondary-fill text-secondary-ink border border-transparent hover:bg-secondary-fill-hover active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-secondary-fill aria-busy:opacity-40 aria-busy:cursor-not-allowed aria-busy:hover:bg-secondary-fill",
  // 普通按钮(默认):白底 + hairline-strong 描边 + 墨色字;悬停描边与文字换链接色 `--amber`。
  outline:
    "bg-paper text-ink border border-hairline-strong hover:border-amber hover:text-amber active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-hairline-strong disabled:hover:text-ink aria-busy:opacity-40 aria-busy:cursor-not-allowed aria-busy:hover:border-hairline-strong aria-busy:hover:text-ink",
  ghost:
    "bg-transparent text-ink-soft hover:text-ink hover:bg-ink/[0.04] border border-transparent active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed aria-busy:opacity-40 aria-busy:cursor-not-allowed",
  // Ant type=link: no box, chromatic action text, underline on hover. Table row actions and "open / details".
  link:
    "bg-transparent text-amber border border-transparent hover:underline hover:bg-ink/[0.04] active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed aria-busy:opacity-40 aria-busy:cursor-not-allowed",
  // Ghost danger has no fill to carry the meaning — the red *is* the label, so it goes
  // `--signal-ink`; the hover tint stays `--signal` like every other destructive surface.
  "ghost-danger":
    "bg-transparent text-[rgb(var(--signal-ink))] hover:bg-[rgb(var(--signal))]/[0.08] border border-transparent active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed aria-busy:opacity-40 aria-busy:cursor-not-allowed",
  danger:
    "bg-[rgb(var(--signal-ink))] text-paper border border-[rgb(var(--signal-ink))] hover:bg-[rgb(var(--signal-ink))]/90 active:translate-y-px disabled:opacity-50 disabled:cursor-not-allowed aria-busy:opacity-50 aria-busy:cursor-not-allowed",
};

/**
 * 行内链接(`inline`,只配 `variant="link"`):表格 / 卡片里可点的名称。文字贴着盒的左右边(无内边距、无描边),
 * 与列头、次行文字天然左对齐,不需要负外边距;悬停只加下划线、不铺底色。焦点环在 theme.css `.easy-inline-link`
 * 上改为内缩:常放在单行省略(overflow hidden)的格子里,外扩的环会被裁掉。
 */
const INLINE_LINK =
  "easy-inline-link bg-transparent text-amber border-0 hover:underline focus-visible:underline active:translate-y-px disabled:opacity-40 disabled:cursor-not-allowed aria-busy:opacity-40 aria-busy:cursor-not-allowed";

/** 行内链接的盒:高度与字号同尺寸档(表格行高不变),水平无内边距;`max-w-full` 让文字在窄格里省略。 */
const INLINE_SIZES: Record<ButtonSize, string> = {
  xs: `${CONTROL_CLASS.heightXS} text-caption`,
  sm: `${CONTROL_CLASS.heightSM} text-caption tracking-wide`,
  md: `${CONTROL_CLASS.height} text-body tracking-wide`,
  lg: `${CONTROL_CLASS.heightLG} text-body-plus tracking-wide`,
};

/**
 * 图标尺寸按盒高:24px 的 xs / sm 14,32px 的 md 16,40px 的 lg 20。用 `:where(&)` 把特异性压到最低,
 * 宿主在 className 或 svg 自身上写的尺寸总能覆盖。
 */
const ICON_SIZES: Record<ButtonSize, string> = {
  xs: "[:where(&)_svg]:size-3.5",
  sm: "[:where(&)_svg]:size-3.5",
  md: "[:where(&)_svg]:size-4",
  lg: "[:where(&)_svg]:size-5",
};

/** xs 档的水平几何(内边距 + 字号);可换行文字(`RowActionText wrap`)只取它,高度另算。 */
export const BUTTON_XS_INLINE_CLASS = "px-2 text-caption";

/** xs 档的盒:高 24px、水平内边距 8px(再加 1px 描边)、说明字。表格里与按钮同列的非交互文字(`RowActionText`)共用它,文字才与按钮标签对齐。 */
export const BUTTON_XS_BOX_CLASS = `${CONTROL_CLASS.heightXS} ${BUTTON_XS_INLINE_CLASS}`;

const SIZES: Record<ButtonSize, string> = {
  xs: `easy-hit ${BUTTON_XS_BOX_CLASS}`,
  sm: `easy-hit ${CONTROL_CLASS.heightSM} px-2.5 text-caption tracking-wide`,
  md: `easy-hit ${CONTROL_CLASS.buttonControl}`,
  lg: `easy-hit ${CONTROL_CLASS.heightLG} px-6 text-body-plus tracking-wide`,
};

/** Square icon-only boxes: same height as the size, no horizontal padding. */
const ICON_ONLY_SIZES: Record<ButtonSize, string> = {
  xs: `${CONTROL_CLASS.heightXS} w-6 px-0 text-caption`,
  sm: `${CONTROL_CLASS.heightSM} w-6 px-0 text-caption`,
  md: `${CONTROL_CLASS.height} w-8 px-0 text-body`,
  lg: `${CONTROL_CLASS.heightLG} w-10 px-0 text-body-plus`,
};

/**
 * Button 文字节点:flex 子项上的单行省略(按钮是 inline-flex,匿名文字节点上 `truncate` 不生效,必须有自己的盒)。
 * 宿主自建 `<a className={buttonClasses()}>` 时文字也包一层带它的 `<span>`。
 */
export const BUTTON_LABEL_CLASS = "min-w-0 truncate";

/**
 * 容器级封顶:工具栏、表格操作列这类一排按钮的容器给自己加它,里面每个 Button 的文字最长 12em(≈ 12 个汉字 / 约 20 个拉丁字母)再省略。
 * 只限文字节点,按钮盒不设 max-width —— 单独的整宽按钮不受影响。
 */
export const BUTTON_LABEL_CAP_CLASS = "[&_[data-part=button-label]]:max-w-[12em]";

/**
 * 行动作条的间距(表格操作列与 `ListRow` 操作条共用):按钮盒相邻,文字按钮的水平内边距收成 6px(另有 1px 描边),
 * 相邻两个动作的文字间距 14px;盒高与点击区不变(24px,粗指针下由 `.easy-hit` 补足)。「⋯」是方形图标盒,不改。
 */
export const ROW_ACTIONS_SPACING_CLASS = "gap-0 [&>:not([data-icon-only])]:px-1.5";

export interface ButtonClassArgs {
  variant?: ButtonVariant;
  size?: ButtonSize;
  iconOnly?: boolean;
  /** 行内链接(无内边距、悬停不铺底、焦点环内缩);只在 `variant="link"` 时生效。 */
  inline?: boolean;
  blocked?: boolean;
  className?: string;
}

/**
 * Button 外观的完整 class(变体 + 尺寸/方形盒 + 图标尺寸 + 受阻态)。
 * 逃生口:宿主自建 `<a>` / 路由 Link 时用它取得与 Button 完全一致的样式。
 * 未传 `variant` 时:图标按钮默认 ghost(无描边方块),其余默认 outline。
 * 按钮本身不限宽(`w-full` 的登录 / 提交按钮照常拉满);长标签的省略在 Button 的文字节点
 * (`data-part="button-label"`,`BUTTON_LABEL_CLASS`)上做,只有整个容器比文字窄时才单行省略、图标不被挤掉;同一行的其他控件压不窄它。
 * 需要封顶的场合(工具栏、表格操作列)由容器给 `BUTTON_LABEL_CAP_CLASS`。
 */
export function buttonClasses({ variant, size = "md", iconOnly = false, inline = false, blocked = false, className = "" }: ButtonClassArgs): string {
  const resolved = variant ?? (iconOnly ? "ghost" : "outline");
  const inlineLink = isInlineLink(inline, resolved, iconOnly);
  const blockedClass = blocked ? "cursor-not-allowed opacity-50 active:translate-y-0" : "";
  return `relative inline-flex items-center ${skinOf(resolved, inlineLink)} gap-1.5 font-medium ${CONTROL_CLASS.radius} transition-[color,background-color,border-color,opacity,box-shadow,transform,translate] duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] select-none ${boxClass(size, iconOnly, inlineLink)} ${ICON_SIZES[size]} ${LOADING_SLOT} ${blockedClass} ${className}`;
}

/** `inline` 只在文字链接(`variant="link"`、非图标按钮)上生效。 */
function isInlineLink(inline: boolean, variant: ButtonVariant, iconOnly: boolean): boolean {
  return inline && variant === "link" && !iconOnly;
}

/** 对齐 + 外观:行内链接左起、用行内链接外观;其余居中、按变体。 */
function skinOf(variant: ButtonVariant, inlineLink: boolean): string {
  return inlineLink ? `justify-start ${INLINE_LINK}` : `justify-center ${VARIANTS[variant]}`;
}

/** 盒几何:方形图标盒 / 行内链接(无内边距)/ 常规按钮。常规按钮不被同行的整宽输入框等挤到比文字窄(`min-w-fit`),只有容器本身放不下时才省略。手机粗指针下命中区补到 44px(theme.css .easy-hit),各档都不足 44px,一律补。 */
function boxClass(size: ButtonSize, iconOnly: boolean, inlineLink: boolean): string {
  if (iconOnly) return `easy-hit shrink-0 whitespace-nowrap ${ICON_ONLY_SIZES[size]}`;
  if (inlineLink) return `easy-hit min-w-0 max-w-full whitespace-nowrap ${INLINE_SIZES[size]}`;
  return `min-w-fit whitespace-nowrap ${SIZES[size]}`;
}
