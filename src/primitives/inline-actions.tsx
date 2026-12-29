"use client";

import { useEffect, type MouseEvent, type ReactNode } from "react";

import { BUTTON_LABEL_CAP_CLASS, buttonClasses } from "./button-classes";
import { ButtonSpinnerBox, buttonLabelChildren, inlineActionButtonVariant } from "./button-label";
import { OverflowTrigger } from "./inline-action-parts";
import { lazyPart } from "./lazy-part";

export { InlineActionButton, OverflowTrigger } from "./inline-action-parts";

/**
 * 行内结构化动作（`CardHeader` / `Section` 标题带、`ListRow` 右侧操作列与表格操作列共用）：
 * 同一规格（`xs`）、单行不换行、超长标签按容器 12em 省略；超过可见上限或剩余宽度不足时收进「⋯」溢出菜单。
 * 强调由位置决定:行动作(`RowAction`)一律文字链接;只有标题带可选描边(`CardHeaderAction`)。
 */
/**
 * 行内动作 `onSelect` 收到的事件:触发它的点击(可见按钮 / 链接,与「⋯」菜单项同一类型;键盘 Enter / 空格同样是 click)。
 * 宿主可据此看修饰键,露出与收进「⋯」时行为一致。
 */
export type RowActionSelectEvent = MouseEvent<HTMLElement>;

export interface InlineAction {
  key: string;
  label: ReactNode;
  /** 选中回调;收到触发的点击事件(露出的按钮与「⋯」菜单项同一类型)。 */
  onSelect?: (event: RowActionSelectEvent) => void;
  /** 读屏名(覆盖可见标签):同一列表里有多个同名动作(一排「跟进」)时写「跟进 <客户名>」;收进「⋯」后作为菜单项的读屏名。 */
  ariaLabel?: string;
  href?: string;
  /** 链接的打开方式(同 `Button`):外部链接写 `target: "_blank"` 与 `rel: "noopener noreferrer"`;收进「⋯」后照样生效。 */
  target?: string;
  rel?: string;
  /** 只有标题带用:缺省 `"link"`（文字链接）；`"outline"` = 描边按钮。`danger` 优先。收进「⋯」后均为菜单项。 */
  variant?: "link" | "outline";
  /** 破坏性动作:`ghost-danger` 文字按钮。 */
  danger?: boolean;
  disabled?: boolean;
  /**
   * 不可用原因(同 `Button blockedReason`):有值即置灰但仍可聚焦,点了 toast 说明原因、不触发 `onSelect`;
   * 收进「⋯」后为带原因的置灰菜单项(悬停提示、选中 toast)。
   */
  blockedReason?: string;
  /** 进行中态：可见按钮显示转圈并防连点（保留焦点），溢出菜单内按禁用处理。 */
  loading?: boolean;
  testId?: string;
}

/**
 * 列表行与表格行的动作项:一律 xs 文字链接(`danger` → `ghost-danger`),排第一个的就是主动作;
 * 没有 `variant` —— 行动作的强调由位置决定,宿主不能选填充 / 描边(写了就编译不过)。
 */
export interface RowAction extends Omit<InlineAction, "variant"> {
  /** 行动作没有变体:删掉这个键(强调由位置决定)。 */
  variant?: never;
}

/**
 * 菜单分包到达前,占位 / 失败入口上的操作与焦点记在这里,真实触发器挂上后接过:
 * `open` = 加载期间点过(或按了 ↑↓),到达后直接展开;`focus` = 占位持有焦点,到达后焦点交给真实触发器。
 */
export interface OverflowHandoff {
  open: boolean;
  focus: boolean;
}

export interface OverflowMenuProps {
  items: readonly InlineAction[];
  testId?: string;
  handoff: OverflowHandoff;
}

/** 单行最多同时露出的文字按钮数。 */
export const MAX_VISIBLE_INLINE_ACTIONS = 2;
/** 标题带动作按钮之间的间距（同 `gap-2`）。 */
export const INLINE_ACTIONS_GAP_PX = 8;
/** 行动作条（`ROW_ACTIONS_SPACING_CLASS`）按钮盒之间的间距:相邻排列,文字间距全由按钮内边距给。 */
export const ROW_ACTIONS_GAP_PX = 0;
/** xs 图标按钮（`w-6`），「⋯」放不下文字按钮时仍占这一位。 */
export const INLINE_ACTIONS_MENU_PX = 24;

export function splitInlineActions<T extends InlineAction>(
  items: readonly T[],
  visibleCount: number,
  maxVisible = MAX_VISIBLE_INLINE_ACTIONS,
): { visible: readonly T[]; overflow: readonly T[] } {
  const cap = Math.max(0, Math.min(visibleCount, maxVisible, items.length));
  if (cap >= items.length) return { visible: items, overflow: [] };
  return { visible: items.slice(0, cap), overflow: items.slice(cap) };
}

function sumWidths(widths: readonly number[], count: number): number {
  let sum = 0;
  for (let index = 0; index < count; index++) sum += widths[index] ?? 0;
  return sum;
}

/** `visible` 个可见按钮（+ 需要时的「⋯」）占用的总宽（px）。 */
export function inlineActionsSlotWidth(visible: number, widths: readonly number[], menuWidth: number, gap: number): number {
  const total = widths.length;
  if (visible >= total) {
    if (total === 0) return 0;
    return sumWidths(widths, total) + gap * (total - 1);
  }
  if (visible <= 0) return menuWidth;
  return sumWidths(widths, visible) + menuWidth + gap * visible;
}

/** 在 `budget` 可用宽度内最多能露出几个可见按钮（0 = 全部收进「⋯」）。量不到宽度时不要调用，由调用方回退到上限。 */
export function visibleInlineActionCount(
  widths: readonly number[],
  menuWidth: number,
  gap: number,
  budget: number,
  maxVisible = MAX_VISIBLE_INLINE_ACTIONS,
): number {
  const total = widths.length;
  if (total === 0 || budget <= 0) return 0;
  const menu = menuWidth > 0 ? menuWidth : INLINE_ACTIONS_MENU_PX;
  for (let visible = Math.min(maxVisible, total); visible >= 0; visible--) {
    if (inlineActionsSlotWidth(visible, widths, menu, gap) <= budget) return visible;
  }
  return 0;
}

export function remPx(rem: number): number {
  const root = typeof getComputedStyle === "function" ? Number.parseFloat(getComputedStyle(document.documentElement).fontSize) : 16;
  return rem * (Number.isFinite(root) && root > 0 ? root : 16);
}

export function measuredElementWidth(element: Element | null, fallback: number): number {
  if (!(element instanceof HTMLElement)) return fallback;
  const width = element.getBoundingClientRect().width;
  return width > 0 ? width : fallback;
}


export function inlineActionsSignature(items: readonly InlineAction[]): string {
  return items
    .map((item) => `${item.key}:${item.variant ?? ""}:${item.danger ? "1" : "0"}:${item.loading ? "1" : "0"}:${item.blockedReason ? "1" : "0"}:${typeof item.label === "string" ? item.label : ""}`)
    .join("\0");
}


/**
 * 测宽副本：同款外观、同一套标签结构（`data-part="button-label"`，容器的 12em 封顶同样生效），
 * 进行中时带同尺寸的转圈占位；不带 testId / href，避免命中隐藏节点。
 */
function MeasureInlineAction({ item }: { item: InlineAction }) {
  return (
    <span className={buttonClasses({ variant: inlineActionButtonVariant(item), size: "xs" })}>
      {item.loading ? <ButtonSpinnerBox /> : null}
      {buttonLabelChildren(item.label)}
    </span>
  );
}

export type InlineActionsMeasureKind = "header" | "listRow";

export function InlineActionsMeasure({
  items,
  kind,
  capLabel = false,
}: {
  items: readonly InlineAction[];
  kind: InlineActionsMeasureKind;
  capLabel?: boolean;
}) {
  const isHeader = kind === "header";
  // 副本多包一层,内边距写在孙节点上;取值同 `ROW_ACTIONS_SPACING_CLASS`。
  const spacingClass = isHeader ? "gap-2" : "gap-0 [&>*>*]:px-1.5";
  return (
    <div
      className="pointer-events-none invisible absolute end-0 top-0 w-0 overflow-hidden"
      aria-hidden="true"
      inert
      data-part={isHeader ? "header-actions-measure" : "list-row-actions-measure"}
    >
      <div className={`flex w-max flex-nowrap items-center ${spacingClass} ${capLabel ? BUTTON_LABEL_CAP_CLASS : ""}`.trim()}>
        {items.map((item) => (
          <span key={item.key} className="inline-flex" data-part={isHeader ? "header-actions-measure-item" : "list-row-actions-measure-item"}>
            <MeasureInlineAction item={item} />
          </span>
        ))}
        <span className="inline-flex size-6 shrink-0" data-part={isHeader ? "header-actions-measure-menu" : "list-row-actions-measure-menu"} />
      </div>
    </div>
  );
}

/** 共享按需溢出菜单分包（沿用 `card-header-actions-menu` 模块路径，不增加首屏体积）。 */
export const LazyInlineOverflowMenu = /* @__PURE__ */ lazyPart(
  () => import("./card-header-actions-menu").then((module) => module.HeaderOverflowMenu),
  {
    fallback: (props) => <OverflowTrigger testId={props.testId} handoff={props.handoff} />,
    failure: (props, retry) => <OverflowTrigger testId={props.testId} handoff={props.handoff} onRetry={retry} />,
  },
);

/** 懒加载菜单卸载(溢出消失 / 整体卸载)时清掉未兑现的交接:之后再挂上的菜单不会无故展开或抢焦点。Suspense 换占位不会触发。 */
export function useClearHandoffWhenIdle(handoff: OverflowHandoff, hasOverflow: boolean): void {
  useEffect(() => {
    const clear = () => {
      handoff.open = false;
      handoff.focus = false;
    };
    if (!hasOverflow) clear();
    return clear;
  }, [handoff, hasOverflow]);
}
