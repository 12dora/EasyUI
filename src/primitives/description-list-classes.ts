/**
 * DescriptionList 的类名与排版计算(纯函数,无 React)。见 description-list.tsx 顶部说明。
 */
import type { ReactNode } from "react";

export type DescriptionListLayout = "stack" | "grid" | "inline" | "pairs" | "horizontal";

/**
 * 横排名列宽(Ant Descriptions 式)的缺省值;只作 `var(--description-label-width,8rem)` 的兜底,
 * 宿主在清单或任意祖先上写 `--description-label-width` 即可覆盖(库不在根上再赋值,免得挡住祖先的设置)。
 */
export const DESCRIPTION_LABEL_WIDTH = "8rem";
export type DescriptionListSize = "md" | "sm";
export type DescriptionListColumns = 1 | 2;
export type DescriptionListVariant = "plain" | "bordered";
export type DescriptionListSurface = "none" | "inset";

export interface DescriptionItem {
  key: string;
  label: ReactNode;
  value: ReactNode;
  /** 仅 2 列(`grid` / `bordered`)时生效;2 = 占满一行。 */
  span?: 1 | 2;
  /** 合计 / 关键数:值用 `text-section-title font-semibold tabular-nums`。 */
  emphasize?: boolean;
  /** 手机(视口 < 48rem,与 `PHONE_MEDIA_QUERY` 同一断点)上不显示;纯 CSS,SSR 首屏不跳。 */
  hideOnPhone?: boolean;
}

/** 排版输入:组件把 props 收成一份,类名函数只读它。 */
export interface ListShape {
  layout: DescriptionListLayout;
  size: DescriptionListSize;
  columns: DescriptionListColumns;
  variant: DescriptionListVariant;
  /** 项之间画发丝线(只对 plain 的 `horizontal` / `grid` / `stack` 生效)。 */
  divided?: boolean;
  /** 在页头关键事实行里:plain 清单的名与值同用 13px 常规字重(见 `FACTS_TYPE`)。 */
  facts?: boolean;
}

export function cn(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function isEmpty(value: ReactNode): boolean {
  return value === null || value === undefined || value === "";
}

/**
 * 行缝 / 列缝都随「行距」偏好(theme.css `--ui-desc-row-gap` 紧凑 4 / 适中 6 / 宽松 10,`--ui-desc-col-gap` 紧凑 12 / 适中 16 / 宽松 24)。
 * md 直接取变量;sm 取同一变量再封顶(行缝 ≤ 6px、列缝 ≤ 16px,横向换行的列缝 ≤ 20px):行距调紧它跟着紧,
 * 调松也不超过原来的紧凑档,任何档位都不比 md 松。完整字面量,保证 Tailwind 扫描得到。
 */
const MD_ROW_GAP = "gap-y-[var(--ui-desc-row-gap,10px)]";
const MD_COL_GAP = "gap-x-[var(--ui-desc-col-gap,24px)]";
const SM_ROW_GAP = "gap-y-[min(var(--ui-desc-row-gap,4px),6px)]";
const SM_COL_GAP = "gap-x-[min(var(--ui-desc-col-gap,12px),16px)]";
const SM_INLINE_COL_GAP = "gap-x-[min(var(--ui-desc-col-gap,12px),20px)]";

const PLAIN_ROOT: Record<DescriptionListLayout, Record<DescriptionListSize, string>> = {
  grid: { md: `grid grid-cols-1 ${MD_COL_GAP} ${MD_ROW_GAP}`, sm: `grid grid-cols-1 ${SM_COL_GAP} ${SM_ROW_GAP}` },
  horizontal: { md: `grid grid-cols-1 ${MD_COL_GAP} ${MD_ROW_GAP}`, sm: `grid grid-cols-1 ${SM_COL_GAP} ${SM_ROW_GAP}` },
  stack: { md: `flex flex-col ${MD_ROW_GAP}`, sm: `flex flex-col ${SM_ROW_GAP}` },
  // 横向换行:折行后的行缝是同一段文字的行间距(md 封顶 6px,sm 固定 4px = 4px 网格下限)。
  inline: { md: `flex flex-wrap ${MD_COL_GAP} ${SM_ROW_GAP}`, sm: `flex flex-wrap ${SM_INLINE_COL_GAP} gap-y-1` },
  pairs: {
    md: `grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 ${MD_ROW_GAP}`,
    sm: `grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 ${SM_ROW_GAP}`,
  },
};

/**
 * `divided`:行缝归零,线与间距都由项自己带(上边线 + 上下内边距);列缝不变。
 * 第一行的上边线与首末行的内边距由 `DIVIDED_ROOT_TRIM` 切掉 / 抵消,清单外沿与未分隔时一致。
 */
const DIVIDED_ROOT: Partial<Record<DescriptionListLayout, Record<DescriptionListSize, string>>> = {
  grid: { md: `grid grid-cols-1 ${MD_COL_GAP}`, sm: `grid grid-cols-1 ${SM_COL_GAP}` },
  horizontal: { md: `grid grid-cols-1 ${MD_COL_GAP}`, sm: `grid grid-cols-1 ${SM_COL_GAP}` },
  stack: { md: "flex flex-col", sm: "flex flex-col" },
};

/** 项内边距 md 8px / sm 6px;顶部多切 1px 线。上移 / 下移量与裁切量同值,第一行线(及其上内边距)落在被裁掉的区域。完整字面量供 Tailwind 扫描。 */
const DIVIDED_ROOT_TRIM: Record<DescriptionListSize, string> = {
  md: "-mt-[calc(0.5rem_+_1px)] -mb-2 [clip-path:inset(calc(0.5rem_+_1px)_-100vmax_-100vmax_-100vmax)]",
  sm: "-mt-[calc(0.375rem_+_1px)] -mb-1.5 [clip-path:inset(calc(0.375rem_+_1px)_-100vmax_-100vmax_-100vmax)]",
};

const DIVIDED_ITEM: Record<DescriptionListSize, string> = { md: "border-t border-hairline py-2", sm: "border-t border-hairline py-1.5" };

/** 是否真的分隔:只有 plain 的 horizontal / grid / stack 画线(规格表自带网格线,inline / pairs 没有逐行盒子)。 */
export function isDivided(shape: ListShape): boolean {
  return Boolean(shape.divided) && shape.variant !== "bordered" && DIVIDED_ROOT[shape.layout] !== undefined;
}

/** 规格表:1px 间隙露出 hairline 底色当分隔线,外框圆角裁切。 */
const BORDERED_ROOT = "grid grid-cols-1 gap-px overflow-hidden rounded-surface border border-hairline bg-hairline";

/** 是否两列:`grid` / `horizontal` 或 `bordered` 且 `columns=2`;`stack` / `pairs` 始终 1 列。 */
export function isTwoColumn({ layout, columns, variant }: ListShape): boolean {
  if (columns !== 2) return false;
  if (variant === "bordered") return layout !== "stack" && layout !== "pairs";
  return layout === "grid" || layout === "horizontal";
}

/**
 * 是否要包一层自身尺寸容器(theme.css 的 `.easy-dl` 与 `dl-row` / `dl-2col` 变体):两列清单按自己的宽切列(≥ 32rem),
 * 规格表按自己的宽切「名上值下 / 名值左右」(≥ 18rem)。容器查询不能作用于容器本身,所以外包一层。
 */
export function needsSizeContainer(shape: ListShape): boolean {
  return isTwoColumn(shape) || shape.variant === "bordered" || shape.layout === "horizontal";
}

/** 外包容器:`w-full` 让它在 flex 行里也撑满(尺寸容器不按内容取宽,不给宽会塌成 0)。 */
export const SIZE_CONTAINER_CLASS = "easy-dl w-full min-w-0";

/** 横排(非规格表)用自己的两列档 `dl-h2col`(44rem):两列各放得下完整的名左值右项;其余用 `dl-2col`(32rem)。 */
function isHorizontalPlain(shape: ListShape): boolean {
  return shape.layout === "horizontal" && shape.variant !== "bordered";
}

export function listClass(shape: ListShape): string {
  const columns = isHorizontalPlain(shape) ? "dl-h2col:grid-cols-2" : "dl-2col:grid-cols-2";
  return cn("min-w-0", isFactsPlain(shape) ? FACTS_TYPE : "text-body", rootClass(shape), isTwoColumn(shape) && columns, isDivided(shape) && DIVIDED_ROOT_TRIM[shape.size]);
}

function rootClass(shape: ListShape): string {
  if (shape.variant === "bordered") return BORDERED_ROOT;
  if (isDivided(shape)) return DIVIDED_ROOT[shape.layout]?.[shape.size] ?? "";
  return PLAIN_ROOT[shape.layout][shape.size];
}

/**
 * 两列时(清单自身 ≥ `dl-2col`)某项在哪些视口占满一行:`always` 始终;`desktop` 只在视口 ≥ md(手机上前面有
 * `hideOnPhone` 项被隐藏,列序不同);`phone` 只在视口 < md;`none` 不占满。完整字面量,Tailwind 才扫得到。
 */
export type WideMode = "always" | "desktop" | "phone" | "none";

const WIDE_CLASS: Record<WideMode, string> = {
  always: "dl-2col:col-span-2",
  desktop: "md:dl-2col:col-span-2",
  phone: "max-md:dl-2col:col-span-2",
  none: "",
};

const WIDE_CLASS_HORIZONTAL: Record<WideMode, string> = {
  always: "dl-h2col:col-span-2",
  desktop: "md:dl-h2col:col-span-2",
  phone: "max-md:dl-h2col:col-span-2",
  none: "",
};

function wideClass(shape: ListShape, wide: WideMode): string {
  return (isHorizontalPlain(shape) ? WIDE_CLASS_HORIZONTAL : WIDE_CLASS)[wide];
}

function layoutItemClass(shape: ListShape, wide: WideMode): string {
  if (shape.variant === "bordered") return cn("flex min-w-0 flex-col bg-paper dl-row:flex-row", wideClass(shape, wide));
  if (shape.layout === "pairs") return "contents";
  if (shape.layout === "inline") return "flex min-w-0 max-w-full items-baseline gap-x-3";
  if (shape.layout === "horizontal") {
    return cn("flex min-w-0 flex-col gap-0.5 dl-hrow:flex-row dl-hrow:items-baseline dl-hrow:gap-x-4", wideClass(shape, wide));
  }
  return cn("flex min-w-0 flex-col gap-0.5", wideClass(shape, wide));
}

/** `wide`:两列时占满一行(`span=2`,或规格表最后一格补满,免得露出 hairline 底色),见 `wideModes`。 */
export function itemClass(shape: ListShape, item: DescriptionItem, wide: WideMode): string {
  return cn(layoutItemClass(shape, wide), isDivided(shape) && DIVIDED_ITEM[shape.size], item.hideOnPhone && "max-md:hidden");
}

const BORDERED_CELL: Record<DescriptionListSize, string> = { md: "px-3 py-2", sm: "px-2.5 py-1.5" };

/**
 * 页头事实行的字号:名与值同一档(`text-label` 13px / 20px),字重压回 400(`text-label` 自带 500)。
 * 名 `ink-soft`、值 `ink` 由各自的颜色类给;合计强调(`emphasize`)的值保留自己的字号与字重。
 */
const FACTS_TYPE = "text-label font-normal";

/** 页头事实行里的 plain 清单:规格表(`bordered`)自带格子样式,不改。 */
function isFactsPlain(shape: ListShape): boolean {
  return shape.facts === true && shape.variant !== "bordered";
}

export function labelClass(shape: ListShape): string {
  if (shape.variant === "bordered") {
    return cn("bg-paper-subtle text-caption text-ink-soft dl-row:w-32 dl-row:shrink-0", BORDERED_CELL[shape.size]);
  }
  return cn(
    "shrink-0 text-ink-soft",
    isFactsPlain(shape) ? FACTS_TYPE : "text-caption",
    shape.layout === "pairs" && "max-w-40 break-words",
    shape.layout === "horizontal" && "dl-hrow:w-[var(--description-label-width,8rem)]",
  );
}

export function valueClass(shape: ListShape, emphasize: boolean | undefined): string {
  return cn(
    // 值里的链接跟 caption,不超过值的字号(「查看审批」这类次要链接不再比正文大)。
    "min-w-0 break-words text-ink [&_a]:text-caption",
    isFactsPlain(shape) && !emphasize && FACTS_TYPE,
    shape.variant === "bordered" && cn("flex-1", BORDERED_CELL[shape.size]),
    // 名左值右时值占满本列余宽:值里的原地编辑(选择框、输入框)不按占位文字收窄。
    isHorizontalPlain(shape) && "dl-hrow:flex-1",
    emphasize && "text-section-title font-semibold tabular-nums",
  );
}

/** 两列时哪些项占满一行:`span=2`;规格表里落单在左列的最后一项也补满。只看传入的(可见)项。 */
export function wideKeys(shape: ListShape, items: readonly DescriptionItem[]): Set<string> {
  const wide = new Set<string>();
  if (!isTwoColumn(shape)) return wide;
  let column = 0;
  for (const item of items) {
    if (item.span === 2) {
      wide.add(item.key);
      column = 0;
    } else {
      column = column === 0 ? 1 : 0;
    }
  }
  const last = items[items.length - 1];
  if (shape.variant === "bordered" && last && column === 1) wide.add(last.key);
  return wide;
}

const INSET: Record<DescriptionListSize, string> = { md: "rounded-surface bg-paper-subtle p-3", sm: "rounded-surface bg-paper-subtle p-2" };

export function surfaceClass(surface: DescriptionListSurface, size: DescriptionListSize): string | false {
  return surface === "inset" && INSET[size];
}

/**
 * 每项的占满口径:宽视口按全部项排,手机(视口 < md)按去掉 `hideOnPhone` 后的项排 ——
 * 横屏手机 / 小平板上工作区已够两列,隐藏项不能再参与「最后一格补满」的奇偶计算。
 */
export function wideModes(shape: ListShape, items: readonly DescriptionItem[]): Map<string, WideMode> {
  const desktop = wideKeys(shape, items);
  const phone = wideKeys(shape, items.filter((item) => !item.hideOnPhone));
  return new Map(items.map(({ key }) => [key, wideMode(desktop.has(key), phone.has(key))]));
}

function wideMode(desktop: boolean, phone: boolean): WideMode {
  if (desktop && phone) return "always";
  if (desktop) return "desktop";
  return phone ? "phone" : "none";
}
