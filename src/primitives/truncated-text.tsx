"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode, type RefObject } from "react";

import { AnchoredPopover } from "./anchored-popover";
import { chainTriggerHandlers, type TriggerChildProps } from "./hover-card-trigger";
import { POPOVER_TOOLTIP_OFFSET, TOOLTIP_CLASS } from "./popover-timing";
import type { PortalContainer } from "./portal";
import { useElementSize } from "./use-element-size";
import { useHoverFocusOpen, type HoverFocusTriggerHandlers } from "./use-hover-focus-open";

export interface TruncatedTextProps extends Omit<ComponentPropsWithoutRef<"span">, "children" | "tabIndex"> {
  children: ReactNode;
  /** 最多显示几行,缺省 1(单行省略);2 / 3 为多行截断。 */
  lines?: 1 | 2 | 3;
  /** 全文浮层挂载目标,默认 PortalContainerProvider → body。 */
  container?: PortalContainer;
  /** 文本节点的 data-test-id;浮层为 `${testId}-tooltip`。 */
  testId?: string;
  /**
   * 缺省 `true`:真被截断时文本自己可聚焦(`tabIndex=0`)。放在按钮 / 链接 / 胶囊这类可交互父元素里时传 `false`:
   * 文本不进 Tab 序列(不会嵌套交互、不多一个 Tab 停顿),全文浮层改由最近的可交互祖先的悬停 / 聚焦开合;
   * 浮层锚在这个祖先上(点祖先的内边距 / 图标不算点外面)。
   */
  focusable?: boolean;
}

const LINE_CLASS: Record<1 | 2 | 3, string> = {
  1: "block min-w-0 truncate",
  2: "min-w-0 line-clamp-2",
  3: "min-w-0 line-clamp-3",
};

function isOverflowing(node: HTMLElement): boolean {
  return node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1;
}

/**
 * 是否真被截断:尺寸由 useElementSize 跟踪(变了会触发重渲染),每次提交在 layout 阶段按 scroll / client 尺寸判断一次。
 * 库内唯一的截断判断:`withEllipsis` 的富单元格也用它决定要不要全文浮层(内部导出,不进公开入口)。
 */
export function useTruncated(node: HTMLElement | null, content: ReactNode): boolean {
  const [truncated, setTruncated] = useState(false);
  const size = useElementSize(node, { box: "border", shared: true });
  // 内容变了或尺寸变了都重判;值不变时 setState 直接跳过。
  useLayoutEffect(() => {
    if (node) setTruncated(isOverflowing(node));
  }, [node, size, content]);
  return truncated;
}

const FOCUS_CLASS = "outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45 rounded-xs";

/** 宿主自己的 `role` 优先,缺省 `group`(见 `triggerProps`)。 */
type OwnTriggerProps = TriggerChildProps & { role?: string };

/**
 * 只有真被截断时才可聚焦、接悬停 / 聚焦 / 触屏点按开合(全库同一套 `useHoverFocusOpen`);没截断时一个属性都不给。
 * 保留 tab 停靠点:全文浮层的内容只在 hover / focus 时出现,键盘用户没有它就看不到被省略的字(WCAG 2.1.1 / 1.4.13);
 * 但无 role 的可聚焦 `<span>` 没有语义,所以截断且可聚焦时写 `role="group"`(APG:可聚焦元素要有角色;文本本身不变,读屏照常读到全文)。
 * 浮层是 hover / focus 专用的 tooltip(无 `aria-expanded`,不可点开),与 HelpPopover 的披露模式分开。
 * 不挂 aria-describedby:截断只是视觉,读屏从文本节点本身就读到全文(与 HoverCard「说明与触发元素文字重复时不挂」同一口径),
 * 宿主自己的 aria-describedby 原样保留。
 */
function triggerProps(truncated: boolean, own: OwnTriggerProps, handlers: HoverFocusTriggerHandlers, selfId: string) {
  if (!truncated) return {};
  // group 的名称不从内容计算:用 aria-labelledby 指向自身,读屏聚焦时读出全文。
  const named = own.role === undefined ? { "aria-labelledby": selfId } : {};
  return { tabIndex: 0, role: own.role ?? "group", ...named, "data-truncated": true, ...chainTriggerHandlers(own, handlers) };
}

function truncatedClass(lines: 1 | 2 | 3, truncated: boolean, focusable: boolean, className: string | undefined) {
  const ring = truncated && focusable ? FOCUS_CLASS : "";
  return `${LINE_CLASS[lines]} ${ring} ${className ?? ""}`.trim();
}

function truncatedTrigger(focusable: boolean, truncated: boolean, own: OwnTriggerProps, handlers: HoverFocusTriggerHandlers, selfId: string) {
  if (focusable) return triggerProps(truncated, own, handlers, selfId);
  return { "data-truncated": truncated || undefined };
}

function useDismissWhenNotTruncated(truncated: boolean, open: boolean, hide: () => void) {
  useEffect(() => {
    if (!truncated && open) hide();
  }, [truncated, open, hide]);
}

function useTextAnchor(node: HTMLElement | null, focusable: boolean, truncated: boolean, anchorRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (focusable || !truncated) anchorRef.current = node;
  });
}

/** 可交互祖先:浮层的触发点(`focusable={false}` 时)。 */
const INTERACTIVE_SELECTOR =
  'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="link"], [role="menuitem"], [role="tab"], [role="option"]';

/** 原生监听 ↔ 接线处理函数(处理函数只读 pointerType / relatedTarget,原生事件可直接传入)。 */
function nativeListeners(current: () => HoverFocusTriggerHandlers): ReadonlyArray<[string, (event: Event) => void]> {
  return [
    ["pointerenter", (event) => current().onPointerEnter(event as PointerEvent)],
    ["pointerleave", (event) => current().onPointerLeave(event as PointerEvent)],
    ["pointerdown", (event) => current().onPointerDown(event as PointerEvent)],
    ["pointercancel", () => current().onPointerCancel()],
    ["click", () => current().onClick()],
    ["focusin", (event) => current().onFocus(event)],
    ["focusout", (event) => current().onBlur(event as FocusEvent)],
  ];
}

/**
 * `focusable={false}`:在最近的可交互祖先(没有就用文本自己)上接同一套开合接线;只在真被截断时挂监听。
 * 浮层锚点同时改成这个祖先:触屏点祖先的内边距 / 图标时,点外面判断不会先关、click 再把它打开。
 * 处理函数每次渲染都是新的,经 ref 取最新一份,监听只随节点 / 开关增删。
 */
function useAncestorTrigger(node: HTMLElement | null, enabled: boolean, handlers: HoverFocusTriggerHandlers, anchorRef: RefObject<HTMLElement | null>): void {
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => {
    if (!node || !enabled) return undefined;
    const trigger = node.parentElement?.closest<HTMLElement>(INTERACTIVE_SELECTOR) ?? node;
    const listeners = nativeListeners(() => latest.current);
    anchorRef.current = trigger;
    for (const [type, listener] of listeners) trigger.addEventListener(type, listener);
    return () => {
      anchorRef.current = node;
      for (const [type, listener] of listeners) trigger.removeEventListener(type, listener);
    };
  }, [node, enabled, anchorRef]);
}

function tooltipTestId(testId: string | undefined): string | undefined {
  return testId ? `${testId}-tooltip` : undefined;
}

function ancestorTriggerEnabled(truncated: boolean, focusable: boolean): boolean {
  return truncated && !focusable;
}

/** 全文浮层的开合接线(内部导出,不进公开入口):`node` 是触发 / 锚定的元素,`truncated` 由调用方判定。 */
export interface TruncationTooltip {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  hide: () => void;
  trigger: HoverFocusTriggerHandlers;
  panel: Pick<ComponentPropsWithoutRef<"div">, "onPointerEnter" | "onPointerLeave">;
}

/**
 * 一个全文浮层的全部接线:只在 `truncated` 时可开;`focusable={false}` 时触发点与锚点换成最近的可交互祖先。
 * TruncatedText 自己用;一行里有多段截断文本、只该出**一个**浮层的宿主(StatCard 标题行)也用它当唯一的浮层持有者。
 */
export function useTruncationTooltip(node: HTMLElement | null, truncated: boolean, focusable: boolean): TruncationTooltip {
  const anchorRef = useRef<HTMLElement | null>(null);
  const card = useHoverFocusOpen();
  // 内容变短、不再截断时浮层随之消失,并真正关上(否则之后再被截断时会自己弹出来)。
  useDismissWhenNotTruncated(truncated, card.open, card.hide);
  useAncestorTrigger(node, ancestorTriggerEnabled(truncated, focusable), card.trigger, anchorRef);
  // 浮层锚点:节点自己;`focusable={false}` 且截断时由 useAncestorTrigger 换成可交互祖先。
  useTextAnchor(node, focusable, truncated, anchorRef);
  return { anchorRef, open: truncated && card.open, hide: card.hide, trigger: card.trigger, panel: card.panel };
}

/** 节点上的触发属性:可聚焦时(且真被截断)给 `tabIndex=0` + 开合处理函数;否则只标 `data-truncated`。 */
export function truncationTriggerProps(focusable: boolean, truncated: boolean, own: OwnTriggerProps, tooltip: TruncationTooltip, selfId: string) {
  return truncatedTrigger(focusable, truncated, own, tooltip.trigger, selfId);
}

/** 截断文本可聚焦时的焦点环 class(内部导出)。 */
export const TRUNCATION_FOCUS_CLASS = FOCUS_CLASS;

/** 全文浮层本体(说明浮层样式,可折行)。 */
export function TruncationPopover({ tooltip, container, testId, children }: { tooltip: TruncationTooltip; container?: PortalContainer; testId?: string; children: ReactNode }) {
  return (
    <AnchoredPopover
      open={tooltip.open}
      anchorRef={tooltip.anchorRef}
      placement="bottom-start"
      offset={POPOVER_TOOLTIP_OFFSET}
      returnFocus={false}
      onDismiss={tooltip.hide}
      container={container}
      role="tooltip"
      onPointerEnter={tooltip.panel.onPointerEnter}
      onPointerLeave={tooltip.panel.onPointerLeave}
      className={`${TOOLTIP_CLASS} whitespace-normal break-words`}
      testId={testId}
    >
      {children}
    </AnchoredPopover>
  );
}

/**
 * 截断文本:单行省略(或 `lines` 多行截断)。只有真被截断时才可聚焦(`tabIndex=0`),
 * 悬停 / 键盘聚焦 / 触屏点按在库的说明浮层里显示全文;没截断时就是普通文本,不出浮层、不进 Tab 序列。
 * 在可交互父元素里用 `focusable={false}`:文本永不可聚焦,浮层跟随父元素的悬停 / 聚焦。
 */
export function TruncatedText({ children, lines = 1, container, testId, className, focusable = true, ...rest }: TruncatedTextProps) {
  const [node, setNode] = useState<HTMLSpanElement | null>(null);
  const truncated = useTruncated(node, children);
  const tooltip = useTruncationTooltip(node, truncated, focusable);
  const generatedId = useId();
  const selfId = rest.id ?? generatedId;
  return (
    <>
      <span
        {...rest}
        id={selfId}
        ref={setNode}
        className={truncatedClass(lines, truncated, focusable, className)}
        data-test-id={testId}
        {...truncatedTrigger(focusable, truncated, rest, tooltip.trigger, selfId)}
      >
        {children}
      </span>
      <TruncationPopover tooltip={tooltip} container={container} testId={tooltipTestId(testId)}>
        {children}
      </TruncationPopover>
    </>
  );
}
