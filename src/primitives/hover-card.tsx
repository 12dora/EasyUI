"use client";

import {
  cloneElement,
  isValidElement,
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";

import type { MotionProp } from "../motion-policy";
import { isActivationKey } from "./activation-key";
import { AnchoredPopover } from "./anchored-popover";
import type { PopoverPlacement } from "./anchored-position";
import { nodeText } from "./help-popover";
import {
  cloneTrigger,
  focusMoved,
  isNativeControl,
  leavesPanel,
  nextTabbableAfter,
  tabbablesIn,
  useFocusableTrigger,
  useTriggerRef,
  type TriggerChildProps,
} from "./hover-card-trigger";
import { HOVER_CARD_CLASS, POPOVER_TOOLTIP_OFFSET, TOOLTIP_CLASS } from "./popover-timing";
import type { PortalContainer } from "./portal";
import { useHoverFocusOpen, type HoverFocusOpen, type HoverFocusTriggerHandlers } from "./use-hover-focus-open";

export interface HoverCardProps {
  /**
   * 触发元素(按钮、链接、单元格文字、组件):须把 ref 落到 DOM 上;本身不可聚焦的元素(span / div、
   * 渲染成 span 的组件、没有 href 的 a)挂载后补 `tabindex="0"`;可交互浮层的非原生触发点(含宿主自己写了 `tabIndex={0}` 的)没有角色时补 `role="button"`。
   */
  readonly children: ReactElement;
  /**
   * 浮层内容;纯文字或富内容(列表、链接)。超过 20rem 高时浮层内部滚动。
   * 为空(`null` / `undefined` / `false` / `""`)时只渲染触发元素本身:不补 tabIndex、不接开合、不出浮层
   * (`withEllipsis` 的富单元格没被截断时就这样)。
   */
  readonly content: ReactNode;
  /** 浮层标题(可选);`interactive` 浮层缺省以它为读屏名。 */
  readonly title?: ReactNode;
  /** 首选位置,放不下时纵向翻转、横向夹进视口。默认 `bottom-start`。 */
  readonly placement?: PopoverPlacement;
  /** 鼠标悬停多久才打开(ms),默认 0;键盘聚焦与触屏点按立即打开。密集表格里可给 300 防扫过时闪烁。 */
  readonly openDelay?: number;
  /**
   * 浮层里有可操作内容(链接、按钮)时传 `true`:触发点挂 `aria-haspopup` / `aria-expanded` / `aria-controls`,
   * 浮层为 `role="dialog"`。聚焦触发点只显示浮层,Tab 照常去下一个元素;按 ↓(补了 role="button" 的触发点也可按
   * Enter / 空格)进入浮层第一项,内容里没有可 Tab 的项(静态名单)时进入正文、方向键滚动;浮层里 Tab 出最后一项去触发点之后的下一个元素,Shift+Tab 出第一项 / Esc 回到触发点。
   * 缺省 `false`:`role="tooltip"`,触发点经 `aria-describedby` 读出内容的纯文字(与触发元素自己的读屏名 / 文字重复时不挂)。
   * 浮层里不支持再套悬停浮层 / 菜单(各自 portal,外层会把指针移进内层当作离开)。
   */
  readonly interactive?: boolean;
  /**
   * antd / 原生禁用按钮的原因:给了就把(禁用的)触发元素包进一个可聚焦的 `role="button"` + `aria-disabled` span,
   * 悬停 / 聚焦 / 点按都显示这段原因(代替 `content`)。触发元素可用时不要传;库的 `Button` 用它自己的 `blockedReason`。
   */
  readonly disabledReason?: ReactNode;
  /** 浮层的读屏名(`interactive` 时生效);缺省取 `title` 的文字,没有标题时取触发元素的读屏名 / 文字。 */
  readonly "aria-label"?: string;
  /** 浮层进出场动效,缺省跟随最近的 `<MotionPolicy>`;`"none"` 关闭。 */
  readonly motion?: MotionProp;
  /** 浮层挂载目标,默认 PortalContainerProvider → body。 */
  readonly container?: PortalContainer;
  /** 浮层为 `${testId}-content`;`disabledReason` 的包裹 span 为 `testId`。触发元素保留它自己的 data-test-id。 */
  readonly testId?: string;
}

const BODY_CLASS = "max-h-80 overflow-y-auto overscroll-contain";
/** 交互浮层的正文可程序聚焦(tabIndex=-1):内容里没有可 Tab 的项时 ↓ / Enter 落到这里,方向键 / 翻页键滚动长名单。 */
const BODY_FOCUS_CLASS = "rounded-[var(--radius-control)] outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";
const TITLE_CLASS = "mb-1 text-caption font-medium text-ink";
const DISABLED_WRAP_CLASS =
  "inline-flex cursor-not-allowed rounded-[var(--radius-control)] outline-none *:pointer-events-none " +
  "focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45";

interface TriggerPlan {
  readonly element: ReactElement<TriggerChildProps & { children?: ReactNode }>;
  readonly content: ReactNode;
  readonly interactive: boolean;
}

/**
 * 禁用原因:包一层可聚焦的 `role="button"` + `aria-disabled` span(禁用元素本身既不能聚焦、多数浏览器也不派发指针事件),
 * 读屏读出「按钮,不可用」与原因。
 */
function planTrigger(props: HoverCardProps, testId: string | undefined): TriggerPlan {
  const { children, content, disabledReason, interactive = false } = props;
  if (disabledReason === undefined || disabledReason === null || disabledReason === false) {
    return { element: children as TriggerPlan["element"], content, interactive };
  }
  const wrapper = (
    <span role="button" tabIndex={0} aria-disabled="true" className={DISABLED_WRAP_CLASS} data-part="hover-card-disabled" data-test-id={testId}>
      {children}
    </span>
  );
  return { element: wrapper as TriggerPlan["element"], content: disabledReason, interactive: false };
}

function hasContent(node: ReactNode): boolean {
  return node !== null && node !== undefined && node !== false && node !== "";
}

/** 节点读出来的一句话(兄弟节点之间补空格、空白归一)。 */
function speak(node: ReactNode): string {
  return nodeText(node, " ").replace(/\s+/g, " ").trim();
}

function triggerLabel(plan: TriggerPlan): string {
  const name = (plan.element.props as { "aria-label"?: unknown })["aria-label"];
  return typeof name === "string" ? name.trim() : "";
}

/** 浮层文字就是触发元素的 aria-label(图标按钮的名称提示)。 */
function repeatsLabel(plan: TriggerPlan): boolean {
  const label = triggerLabel(plan);
  return label !== "" && label === speak(plan.content);
}

/** 触发元素自己在点按时报出同一句原因(库 `Button` 的 `blockedReason`):触屏点按不再开浮层,同一句不说两遍。 */
function repeatsBlockedReason(plan: TriggerPlan): boolean {
  const reason = (plan.element.props as { blockedReason?: unknown }).blockedReason;
  return typeof reason === "string" && reason.trim() !== "" && reason.trim() === speak(plan.content);
}

/**
 * 非交互浮层的读屏说明:
 * - `text`:挂内容的纯文字(不复制节点 —— 富内容里的 test id、id、有状态组件不会多一份);
 * - `panel`:内容只有组件、读不出文字:开着时指向浮层本身;
 * - `null`:不挂 —— 交互浮层 / 与触发元素的读屏名或它自己的文字重复(截断单元格的全文就是它自己)。
 */
type Description = { kind: "text"; text: string } | { kind: "panel" } | null;

function describe(plan: TriggerPlan): Description {
  if (plan.interactive) return null;
  const text = speak(plan.content);
  if (!text) return { kind: "panel" };
  if (repeatsLabel(plan) || text === speak(plan.element.props.children)) return null;
  return { kind: "text", text };
}

function describedById(description: Description, open: boolean, ids: { panel: string; text: string }): string | null {
  if (description === null) return null;
  if (description.kind === "text") return ids.text;
  return open ? ids.panel : null;
}

interface PanelKeysArgs {
  readonly card: HoverFocusOpen;
  readonly anchorRef: RefObject<HTMLElement | null>;
  readonly panelRef: RefObject<HTMLDivElement | null>;
}

/** ↓ 进浮层;补了 role="button" 的触发点(非原生控件)Enter / 空格也进。原生按钮 / 链接的 Enter 留给它自己。 */
function entersPanel(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key === "ArrowDown") return true;
  return isActivationKey(event.key) && !isNativeControl(event.currentTarget);
}

/** 进浮层时的焦点落点:第一个可 Tab 项;没有(静态富内容)时落到可滚动的正文。 */
function entryTarget(panel: HTMLElement | null): HTMLElement | null {
  return tabbablesIn(panel)[0] ?? panel?.querySelector<HTMLElement>("[data-part='hover-card-body']") ?? null;
}

/**
 * 可交互浮层的键盘进出(披露模式):聚焦触发点只显示浮层,Tab 照常前进;↓ / Enter 进浮层第一项(没开就先开;
 * 内容里没有可 Tab 的项时进正文,键盘可滚动);
 * 浮层里 Tab 出最后一项去触发点之后的下一个元素,Shift+Tab 出第一项回到触发点,随即关闭。
 */
function usePanelKeys({ card, anchorRef, panelRef }: PanelKeysArgs) {
  const { open, show, hide, refocusTrigger } = card;
  // 浮层还没开时按 ↓:开了之后(浮层已挂载)再把焦点移进去。
  const enterPending = useRef(false);
  useLayoutEffect(() => {
    if (!open || !enterPending.current) return;
    enterPending.current = false;
    entryTarget(panelRef.current)?.focus();
  }, [open, panelRef]);
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!entersPanel(event)) return;
    const target = entryTarget(panelRef.current);
    event.preventDefault();
    if (target) target.focus();
    else {
      enterPending.current = true;
      show();
    }
  };
  const onPanelKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || !leavesPanel(panelRef.current, event.shiftKey)) return;
    event.preventDefault();
    const trigger = anchorRef.current;
    const next = !event.shiftKey && trigger ? nextTabbableAfter(trigger, panelRef.current) : null;
    // 下一个元素聚焦失败(CSS 隐藏)也回到触发点:浮层随即卸载,焦点不能掉到 body。
    if (!focusMoved(next)) refocusTrigger(trigger);
    hide();
  };
  // Esc / 点外面:焦点还在浮层里时交还触发点(不重新打开),再关。
  const onDismiss = useCallback(() => {
    const active = document.activeElement;
    if (active && panelRef.current?.contains(active)) refocusTrigger(anchorRef.current);
    hide();
  }, [anchorRef, panelRef, refocusTrigger, hide]);
  return { onTriggerKeyDown, onPanelKeyDown, onDismiss };
}

type LeaveHandler = HoverFocusTriggerHandlers["onPointerLeave"];

/** 焦点在浮层里(键盘进去了)时指针离开不关:否则浮层卸载、焦点掉到 body。 */
function keepWhileFocused(panelRef: RefObject<HTMLElement | null>, leave: LeaveHandler): LeaveHandler {
  return (event) => {
    if (!panelRef.current?.contains(document.activeElement)) leave(event);
  };
}

function triggerAria(interactive: boolean, open: boolean, panelId: string, description: string | null) {
  if (!interactive) return { "aria-describedby": description ?? undefined };
  return { "aria-haspopup": "dialog", "aria-expanded": open, "aria-controls": open ? panelId : undefined };
}

type PanelKeys = ReturnType<typeof usePanelKeys>;

/** 有标题或可交互:卡片外观(更宽、正文色);否则是说明浮层。 */
function surfaceClass(title: ReactNode, interactive: boolean): string {
  return Boolean(title) || interactive ? HOVER_CARD_CLASS : TOOLTIP_CLASS;
}

/** 浮层的角色、读屏名与键盘 / 焦点接线:交互浮层是 dialog(读屏名缺省取标题,再取触发元素),否则是 tooltip。 */
function panelRoleProps(props: HoverCardProps, plan: TriggerPlan, card: HoverFocusOpen, keys: PanelKeys) {
  if (!plan.interactive) return { role: "tooltip" };
  const name = props["aria-label"] ?? (speak(props.title) || triggerLabel(plan) || speak(plan.element.props.children));
  return { role: "dialog", "aria-label": name || undefined, onBlur: card.panel.onBlur, onKeyDown: keys.onPanelKeyDown };
}

/** 开合状态 + 键盘接线(只在有内容时挂载,见 `HoverCardActive`);触发元素由外层持有。 */
function useCard(plan: TriggerPlan, openDelay: number | undefined, anchorRef: RefObject<HTMLElement | null>) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const card = useHoverFocusOpen({ openDelay, insideRefs: [anchorRef, panelRef], tapToggles: !repeatsLabel(plan) && !repeatsBlockedReason(plan) });
  const keys = usePanelKeys({ card, anchorRef, panelRef });
  useFocusableTrigger({ anchorRef, enabled: true, interactive: plan.interactive });
  return { panelRef, card, keys, open: card.open };
}

/** 浮层正文(限高内部滚动);交互浮层的正文是键盘进入的兜底落点。 */
function PanelBody({ interactive, children }: { interactive: boolean; children: ReactNode }) {
  if (!interactive) return <div className={BODY_CLASS}>{children}</div>;
  return (
    <div className={`${BODY_CLASS} ${BODY_FOCUS_CLASS}`} tabIndex={-1} data-part="hover-card-body">
      {children}
    </div>
  );
}

/** 活动部分(有内容时才挂载)交给外层触发元素的接线:外层的处理函数身份稳定,事件时读这里的最新值。 */
interface TriggerBridge {
  readonly trigger: HoverFocusTriggerHandlers;
  readonly onKeyDown: ((event: KeyboardEvent<HTMLElement>) => void) | undefined;
}

type BridgeRef = RefObject<TriggerBridge | null>;

function delegatesOf(bridge: BridgeRef) {
  const trigger: HoverFocusTriggerHandlers = {
    onPointerEnter: (event) => bridge.current?.trigger.onPointerEnter(event),
    onPointerLeave: (event) => bridge.current?.trigger.onPointerLeave(event),
    onPointerDown: (event) => bridge.current?.trigger.onPointerDown(event),
    onPointerCancel: () => bridge.current?.trigger.onPointerCancel(),
    onClick: () => bridge.current?.trigger.onClick(),
    onFocus: (event) => bridge.current?.trigger.onFocus(event),
    onBlur: (event) => bridge.current?.trigger.onBlur(event),
  };
  return { trigger, onKeyDown: (event: KeyboardEvent<HTMLElement>) => bridge.current?.onKeyDown?.(event) };
}

interface ActiveProps {
  readonly props: HoverCardProps;
  readonly plan: TriggerPlan;
  readonly anchorRef: RefObject<HTMLElement | null>;
  readonly bridge: BridgeRef;
  readonly panelId: string;
  readonly onOpenChange: (open: boolean) => void;
}

/**
 * 有内容时才挂载:开合状态、键盘接线与浮层。它不包触发元素(触发元素由外层渲染,内容出现 / 消失时不重挂),
 * 只把接线交给 `bridge`、把开合状态报给外层(读屏属性要用)。
 */
function HoverCardActive({ props, plan, anchorRef, bridge, panelId, onOpenChange }: ActiveProps) {
  const { title, placement = "bottom-start", openDelay, motion, container, testId } = props;
  const { panelRef, card, keys, open } = useCard(plan, openDelay, anchorRef);
  const onPointerLeave = keepWhileFocused(panelRef, card.trigger.onPointerLeave);
  useLayoutEffect(() => {
    bridge.current = { trigger: { ...card.trigger, onPointerLeave }, onKeyDown: plan.interactive ? keys.onTriggerKeyDown : undefined };
  });
  useLayoutEffect(
    () => () => {
      bridge.current = null;
    },
    [bridge],
  );
  useLayoutEffect(() => onOpenChange(open), [open, onOpenChange]);
  useLayoutEffect(() => () => onOpenChange(false), [onOpenChange]);
  return (
    <AnchoredPopover
      ref={panelRef}
      open={open}
      anchorRef={anchorRef}
      placement={placement}
      offset={POPOVER_TOOLTIP_OFFSET}
      returnFocus={false}
      onDismiss={keys.onDismiss}
      container={container}
      motion={motion}
      id={panelId}
      {...panelRoleProps(props, plan, card, keys)}
      onPointerEnter={card.panel.onPointerEnter}
      onPointerLeave={keepWhileFocused(panelRef, card.panel.onPointerLeave)}
      className={surfaceClass(title, plan.interactive)}
      testId={testId && `${testId}-content`}
    >
      {title ? <div className={TITLE_CLASS}>{title}</div> : null}
      <PanelBody interactive={plan.interactive}>{plan.content}</PanelBody>
    </AnchoredPopover>
  );
}

/**
 * 悬停 / 聚焦浮层:挂在任意触发元素上(表格单元格里的富列表、禁用按钮的原因、文字链接的补充说明)。
 * 鼠标悬停开、移进浮层不关;键盘聚焦(:focus-visible)开;触屏点按切换;Esc / 点外面 / 失焦关闭。与 `InfoTooltip` / Field `help`
 * 同一套开合接线(`useHoverFocusOpen`)、定位与浮层外观(`AnchoredPopover` + `PopoverSurface`,动效跟随 MotionPolicy)。
 * 触发元素始终由这一层渲染(内容出现 / 消失时原位保留);开合接线与浮层只在有内容时挂载(`HoverCardActive`),
 * 内容为空的触发元素只多一个 ref。
 */
export function HoverCard(props: HoverCardProps) {
  const plan = planTrigger(props, props.testId);
  const baseId = useId();
  const anchorRef = useRef<HTMLElement | null>(null);
  const bridge = useRef<TriggerBridge | null>(null);
  const [open, setOpen] = useState(false);
  const delegates = useMemo(() => delegatesOf(bridge), []);
  const triggerRef = useTriggerRef(anchorRef, isValidElement(plan.element) ? plan.element.props.ref : undefined);
  if (!isValidElement(plan.element)) return null;
  // 外层始终是同一个 Fragment、触发点始终在第一位:内容变空 / 变有时触发元素不重挂。
  if (!hasContent(plan.content)) {
    return (
      <>
        {cloneElement(plan.element as ReactElement<Record<string, unknown>>, { ref: triggerRef })}
        {null}
        {null}
      </>
    );
  }
  const panelId = `${baseId}-card`;
  const descriptionId = `${baseId}-desc`;
  const description = describe(plan);
  const trigger = cloneTrigger({
    child: plan.element,
    triggerRef,
    handlers: delegates.trigger,
    aria: triggerAria(plan.interactive, open, panelId, describedById(description, open, { panel: panelId, text: descriptionId })),
    onKeyDown: plan.interactive ? delegates.onKeyDown : undefined,
  });
  return (
    <>
      {trigger}
      {description?.kind === "text" ? (
        <span id={descriptionId} hidden>
          {description.text}
        </span>
      ) : null}
      <HoverCardActive props={props} plan={plan} anchorRef={anchorRef} bridge={bridge} panelId={panelId} onOpenChange={setOpen} />
    </>
  );
}
