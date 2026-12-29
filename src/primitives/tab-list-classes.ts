/**
 * TabList 的类名(纯函数):条 / 外框 / 页签。结构类(方向、等分、溢出、贴边、压线、触控命中区)所有变体都给;
 * 皮肤类(底线、默认字色与字号、pill 圆角)只有 `underline` / `pill` 给,自带 `className` 的页签不加皮肤。
 */
import type { ControlSize } from "../control-size";
import type { TabListOrientation } from "./tab-keys";
import type { TabDefinition, TabListAnchor, TabListBleed, TabListOverflow, TabListVariant } from "./tabs";

/** 页签条只有两档:sm(工具栏 / 卡片内)与 md(页面级);同一行只用一种尺寸。 */
export type TabListSize = Extract<ControlSize, "sm" | "md">;

/** 解析后的条形态(方向已按 `verticalAt` 算好;只对横向生效的项在竖向时为空)。 */
export interface StripShape {
  readonly orientation: TabListOrientation;
  readonly variant: TabListVariant;
  readonly size: TabListSize;
  readonly fill: boolean;
  readonly overflow: TabListOverflow | undefined;
  readonly bleed: TabListBleed | undefined;
  readonly anchor: TabListAnchor | undefined;
}

function joinClasses(...parts: readonly (string | undefined | false)[]): string | undefined {
  const joined = parts.filter(Boolean).join(" ");
  return joined === "" ? undefined : joined;
}

/** 与 PageHeader `bleed="phone"` 同一令牌;不在外壳里时为 0,陈列站不出现幽灵边距。 */
const BLEED_SHELL = "max-md:-mx-[var(--app-shell-main-px,0px)] max-md:px-[var(--app-shell-main-px,0px)]";
// 滚动条缺省隐藏(与 SegmentedToggle 一致):触屏 / 触控板照常滑动,宿主不再手加 scrollbar-hide。
const OVERFLOW_LIST: Record<TabListOverflow, string> = {
  scroll: "overflow-x-auto scrollbar-hide",
  // 「+N」在 tablist 外;条本身不滚动,量宽前多出的页签先裁掉。
  menu: "min-w-0 flex-1 overflow-hidden",
};

const HAIRLINE_BOTTOM = "border-b border-hairline";

/** 起始边 / 底边的 hairline:只有 underline 画;压在页头线上时不画。 */
function hairline(shape: StripShape): string | undefined {
  if (shape.variant !== "underline") return undefined;
  if (shape.orientation === "vertical") return "border-s border-hairline";
  return shape.anchor === "header-line" ? undefined : HAIRLINE_BOTTOM;
}

/** pill 页签之间留缝(底色块不相接)。 */
const PILL_GAP: Record<TabListOrientation, string> = { horizontal: "gap-1", vertical: "gap-0.5" };

/** 布局底子:指示条以条为定位容器(`relative`);plain 横向不加 flex(宿主自管布局)。 */
function layoutBase(shape: StripShape): string {
  const gap = shape.variant === "pill" ? ` ${PILL_GAP[shape.orientation]}` : "";
  if (shape.orientation === "vertical") return `relative flex flex-col${gap}`;
  if (shape.fill) return `relative flex w-full${gap}`;
  return shape.variant === "plain" ? "relative" : `relative flex${gap}`;
}

export interface StripClasses {
  /** `overflow="menu"` 或带 `trailing` 时的外框(包住 tablist、「+N」与 `tab-list-trailing`);其它情况与 `list` 相同。 */
  readonly outer: string | undefined;
  readonly list: string | undefined;
  /** `tab-list-trailing` 容器类;没有 trailing 时为 undefined。 */
  readonly trailing: string | undefined;
}

const TRAILING_BASE = "ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-2 py-1";

interface StripParts {
  readonly anchor: string | undefined;
  readonly bleed: string | undefined;
  readonly overflow: string | undefined;
  readonly className: string | undefined;
}

/** 只带 trailing(非 menu):外框可换行;底线在页签条上,条 `flex-auto`,trailing 同行时补同样的底线,条与 trailing 底对齐。 */
function wrappingTrailingClasses(shape: StripShape, parts: StripParts): StripClasses {
  const line = hairline(shape);
  return {
    outer: joinClasses("flex min-w-0 flex-wrap items-end gap-x-0 gap-y-1.5", parts.anchor, parts.bleed, parts.className),
    list: joinClasses(layoutBase(shape), "min-w-0 max-w-full flex-auto", parts.overflow, line),
    trailing: joinClasses(TRAILING_BASE, "self-stretch ps-3", line === HAIRLINE_BOTTOM && "border-b border-hairline"),
  };
}

/** `menu`(含 trailing):单行不换行,底线在外框上(盖住 tablist、「+N」与 trailing),trailing 不折行。 */
function menuClasses(shape: StripShape, parts: StripParts, hasTrailing: boolean): StripClasses {
  const gap = shape.variant === "pill" ? PILL_GAP.horizontal : undefined;
  return {
    outer: joinClasses("flex min-w-0", hasTrailing && "items-center gap-x-3", hairline(shape), parts.anchor, parts.bleed, parts.className),
    list: joinClasses("relative flex", gap, parts.overflow),
    trailing: hasTrailing ? joinClasses(TRAILING_BASE, "flex-nowrap") : undefined,
  };
}

/** 最外层拿皮肤 / 贴边 / 压线 / 宿主类;menu 或带 trailing 时 tablist 只拿结构类。 */
export function stripClasses(shape: StripShape, className: string | undefined, hasTrailing = false): StripClasses {
  const parts: StripParts = {
    anchor: shape.anchor === "header-line" ? "-mb-px" : undefined,
    bleed: shape.bleed === "shell" ? BLEED_SHELL : undefined,
    overflow: shape.overflow ? OVERFLOW_LIST[shape.overflow] : undefined,
    className,
  };
  if (shape.overflow === "menu") return menuClasses(shape, parts, hasTrailing);
  if (hasTrailing) return wrappingTrailingClasses(shape, parts);
  const list = joinClasses(layoutBase(shape), parts.overflow, hairline(shape), parts.anchor, parts.bleed, parts.className);
  return { outer: list, list, trailing: undefined };
}

// Inset focus ring: the `overflow-x-auto` strip would clip an outside outline.
const TAB_SKIN = "whitespace-nowrap transition-colors focus-visible:outline-offset-[-2px]";
type SkinVariant = Exclude<TabListVariant, "plain">;
const TAB_SIZE: Record<SkinVariant, Record<TabListOrientation, Record<TabListSize, string>>> = {
  underline: {
    horizontal: { sm: "px-2 pb-1.5 pt-1 text-caption", md: "px-3 pb-2.5 pt-2 text-body" },
    vertical: { sm: "px-2.5 py-1.5 text-caption", md: "px-3 py-2 text-body" },
  },
  pill: {
    horizontal: { sm: "px-2.5 py-1 text-caption", md: "px-3 py-1.5 text-body" },
    vertical: { sm: "px-2.5 py-1.5 text-caption", md: "px-3 py-2 text-body" },
  },
};
/** pill:页签叠在底色块之上(relative z-[1]),圆角与块一致;选中文字用 action-ink(选中浅底上的文字)。 */
const TAB_PILL = "relative z-[1] rounded-[var(--radius-control)]";
const TAB_STATE: Record<SkinVariant, { active: string; inactive: string }> = {
  underline: { active: "text-ink font-medium", inactive: "text-ink-soft hover:text-ink" },
  pill: { active: "text-action-ink font-medium", inactive: "text-ink-soft hover:bg-ink/[0.04] hover:text-ink" },
};
const TAB_DISABLED = "cursor-not-allowed text-ink-faint opacity-60";
/** 等分:每格 flex-1、内容居中;手机 / 触屏至少 44px 高。 */
const TAB_FILL = "inline-flex min-w-0 flex-1 items-center justify-center max-md:min-h-11";
const TAB_VERTICAL = "w-full text-start";
/** 收进菜单靠量宽:页签不能被压缩或折行(无皮肤的页签也要)。 */
const TAB_NO_SHRINK = "shrink-0 whitespace-nowrap";

/**
 * 触控命中区(所有变体、宿主自带 className 的页签也给):`easy-hit` 粗指针下把透明 ::after 扩到 44×44,视觉不变。
 * 滚动 / 收菜单的条会裁掉纵向外扩的 ::after(`overflow-x-auto` 还会因此出现纵向滚动),
 * 这类条上的页签在粗指针下自身至少 44px 高,::after 只需横向外扩。
 */
const TAB_TOUCH = "easy-hit";
const TAB_TOUCH_CLIPPED = "easy-hit [@media(pointer:coarse)]:min-h-11";

/** 结构类:等分 / 竖排 / menu 对所有页签生效;横向起始排只给带皮肤的页签 `shrink-0`。 */
function tabLayoutClass(shape: StripShape, skinned: boolean): string | undefined {
  if (shape.fill) return TAB_FILL;
  if (shape.orientation === "vertical") return TAB_VERTICAL;
  if (shape.overflow === "menu") return TAB_NO_SHRINK;
  return skinned ? "shrink-0" : undefined;
}

function tabTouchClass(shape: StripShape): string {
  return shape.overflow === undefined ? TAB_TOUCH : TAB_TOUCH_CLIPPED;
}

function tabState(variant: SkinVariant, tab: TabDefinition, selected: boolean): string {
  if (tab.disabled) return TAB_DISABLED;
  return selected ? TAB_STATE[variant].active : TAB_STATE[variant].inactive;
}

export function tabClassName(tab: TabDefinition, selected: boolean, shape: StripShape): string | undefined {
  const variant = shape.variant;
  const touch = tabTouchClass(shape);
  if (tab.className !== undefined || variant === "plain") return joinClasses(touch, tabLayoutClass(shape, false), tab.className);
  const pill = variant === "pill" ? TAB_PILL : undefined;
  return joinClasses(touch, tabLayoutClass(shape, true), pill, TAB_SKIN, TAB_SIZE[variant][shape.orientation][shape.size], tabState(variant, tab, selected));
}
