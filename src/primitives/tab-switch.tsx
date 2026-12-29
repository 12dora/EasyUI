"use client";

import { createContext, useContext, useMemo, useRef, useState, type AnimationEvent, type CSSProperties, type ReactNode } from "react";

import { motionStyle, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { CardInsetScope, useCardInset, type CardInsetAxes } from "./card-context";
import { pendingPanelAttributes, pendingPanelClass, TabPendingBar, usePanelPending, useRetainedContentInert, type PanelPending } from "./tab-pending";
import { tabPanelId, tabTriggerId } from "./tabs";
import { TrailingSlotBoundary } from "./trailing-slot";

/**
 * `forward` = the new tab sits after the previous one in `order` (content slides in from the
 * right edge), `backward` = before it (slides in from the left), `fade` = unknown order.
 */
export type TabSwitchDirection = "forward" | "backward" | "fade";

interface TabSwitchEnter {
  readonly key: string;
  readonly direction: TabSwitchDirection;
}

interface TabSwitchContextValue {
  readonly idBase: string;
  readonly activeKey: string;
  readonly enter: TabSwitchEnter | null;
  /** navigation 类动效;null = 不播(motion="none"、MotionPolicy none 或系统减少动态效果)。 */
  readonly spec: MotionSpec | null;
  /** 同名页签条上的待定选择(当前面板代表它、`aria-busy`)。 */
  readonly pending: PanelPending;
}

const TabSwitchContext = createContext<TabSwitchContextValue | null>(null);

export interface TabSwitchProps {
  /** Same `idBase` as the `TabList` — panels get `tabPanelId(idBase, tab)` and point back at the trigger. */
  readonly idBase: string;
  readonly activeKey: string;
  /** Tab keys in strip order (usually `tabs.map((tab) => tab.key)`); decides the slide direction. */
  readonly order: readonly string[];
  /**
   * 切换动效覆盖(navigation 类):"none" 关闭,"subtle" 减弱,或预设名 / 局部 spec。默认跟随 MotionPolicy。
   * 默认位移 0(只淡入);要方向滑入传 `motion={{ distance: 12 }}`。
   */
  readonly motion?: MotionProp;
  readonly children: ReactNode;
}

export interface TabSwitchPanelProps {
  readonly tab: string;
  /**
   * 默认 true:首次访问后常驻(未选中时 `hidden` + `inert`),切回不重挂、滚动与草稿保留;
   * 注意隐藏面板里的轮询 / 订阅等副作用会继续运行:面板内有轮询、定时刷新的宿主应传 keepMounted={false}。
   * 从未激活过的面板始终不挂载(懒加载)。
   */
  readonly keepMounted?: boolean;
  readonly className?: string;
  /** 同 `TabPanel inset`:贴边卡片里补回卡片内边距(`x` / `xy`),子孙按不贴边处理。 */
  readonly inset?: CardInsetAxes;
  readonly children: ReactNode;
  readonly testId?: string;
}

function travelDirection(order: readonly string[], from: string, to: string): TabSwitchDirection {
  const fromIndex = order.indexOf(from);
  const toIndex = order.indexOf(to);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return "fade";
  return toIndex > fromIndex ? "forward" : "backward";
}

/**
 * Keep-mounted tab bodies with switch motion (CSS only, navigation category of the MotionPolicy).
 * Renders no DOM box of its own (only context), so host flex/min-h-0 chains stay intact.
 * The first render plays nothing; each later `activeKey` change plays the directional enter
 * on a panel's first appearance (slide distance = navigation spec `distance`, read from
 * `--easy-motion-distance`; DESIGN-SPEC default 0 = fade only, `motion={{ distance: 12 }}` slides); re-shown kept-mounted panels only crossfade. Panel elements keep their identity
 * (no `key` remount), so scroll position and child state survive switching back and forth.
 */
export function TabSwitch({ idBase, activeKey, order, motion, children }: TabSwitchProps) {
  const spec = useMotion("navigation", motion);
  const [previousKey, setPreviousKey] = useState(activeKey);
  const [enter, setEnter] = useState<TabSwitchEnter | null>(null);
  if (previousKey !== activeKey) {
    // Render-phase sync (React "adjust state on prop change"): no effect, no extra frame.
    setPreviousKey(activeKey);
    setEnter({ key: activeKey, direction: travelDirection(order, previousKey, activeKey) });
  }
  const pending = usePanelPending(idBase, activeKey);
  const value = useMemo(() => ({ idBase, activeKey, enter, spec, pending }), [idBase, activeKey, enter, spec, pending]);
  return <TabSwitchContext.Provider value={value}>{children}</TabSwitchContext.Provider>;
}

function useTabSwitchContext(): TabSwitchContextValue {
  const context = useContext(TabSwitchContext);
  if (!context) throw new Error("TabSwitchPanel must be rendered inside TabSwitch");
  return context;
}

/** Enter direction to play on `tab` right now, or null (inactive, initial render, not the switched-to tab, or motion off). */
function enterDirection(context: TabSwitchContextValue, tab: string): TabSwitchDirection | null {
  const enter = context.enter;
  if (!context.spec || context.activeKey !== tab || !enter || enter.key !== tab) return null;
  return enter.direction;
}

/**
 * 面板首次出现(本实例第一次渲染即处于激活态)才播方向滑入;常驻面板再次激活只做短暂透明度交叉淡入,
 * 不重放入场位移。组件实例在面板卸载(keepMounted=false)时仍存活,所以由调用方结合 keepMounted 判断。
 */
function usePanelVisits(active: boolean): { visited: boolean; firstShow: boolean } {
  const [visitedAt, setVisitedAt] = useState<"never" | "shown" | "reshown">(active ? "shown" : "never");
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (active && visitedAt !== "never") setVisitedAt("reshown");
    if (active && visitedAt === "never") setVisitedAt("shown");
  }
  const visited = visitedAt !== "never" || active;
  return { visited, firstShow: visitedAt !== "reshown" };
}

const PANEL_FOCUS_CLASS = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--amber))]/45";

function motionClass(direction: TabSwitchDirection | null, firstShow: boolean): string {
  if (!direction) return "";
  return firstShow ? `easy-tab-switch-enter-${direction}` : "easy-motion-fade";
}

function panelClassName(motion: string, className: string | undefined): string | undefined {
  // 面板按 APG 可聚焦(tabIndex 0);键盘聚焦时画内描边,避免被滚动容器裁掉。
  const classes = [PANEL_FOCUS_CLASS, motion, className ?? ""].filter(Boolean);
  return classes.length > 0 ? classes.join(" ") : undefined;
}

interface PanelMotion {
  readonly render: boolean;
  readonly direction: TabSwitchDirection | null;
  readonly className: string;
  readonly style: CSSProperties | undefined;
  readonly onAnimationEnd: ((event: AnimationEvent<HTMLDivElement>) => void) | undefined;
}

/** 面板的挂载与动效记账:是否渲染、播哪个类、播完摘除(外层折叠再展开不会重放)。 */
function usePanelMotion(context: TabSwitchContextValue, tab: string, keepMounted: boolean): PanelMotion {
  const active = context.activeKey === tab;
  const { visited, firstShow } = usePanelVisits(active);
  const [endedEnter, setEndedEnter] = useState<TabSwitchEnter | null>(null);
  const direction = endedEnter === context.enter ? null : enterDirection(context, tab);
  // keepMounted=false 时每次激活都是全新 DOM,照常播滑入。
  const className = motionClass(direction, firstShow || !keepMounted);
  const onEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) setEndedEnter(context.enter);
  };
  return {
    render: active || (keepMounted && visited),
    direction,
    className,
    style: className ? motionStyle(context.spec) : undefined,
    onAnimationEnd: className ? onEnd : undefined,
  };
}

const IDLE: PanelPending = { key: null, busy: false, visible: false };

/**
 * 面板的 id / 标签指向哪个页签:待定期间当前面板代表所选页签(选中页签的 aria-controls 指向可见的它),
 * 所选页签自己的常驻面板(隐藏中)暂不带 id,避免重复;null = 不写 id。
 */
function panelLabelKey(pendingKey: string | null, tab: string, active: boolean): string | null {
  if (pendingKey === null) return tab;
  if (active) return pendingKey;
  return tab === pendingKey ? null : tab;
}

function panelIds(idBase: string, labelKey: string | null): { id?: string; "aria-labelledby"?: string } {
  return labelKey === null ? {} : { id: tabPanelId(idBase, labelKey), "aria-labelledby": tabTriggerId(idBase, labelKey) };
}

/**
 * One tab body inside `TabSwitch`. Active: visible, `role="tabpanel"`, plays
 * `.easy-tab-switch-enter-{forward|backward|fade}` after a switch (fill-mode `backwards`, so no
 * transform lingers to trap `position: fixed` descendants). Inactive: `hidden` + `inert`, or
 * unmounted when `keepMounted={false}`. A kept-mounted panel shown again only crossfades
 * (`.easy-motion-fade`, navigation spec) — the slide-in never replays.
 * While the same-`idBase` TabList / SegmentedToggle has a pending selection, the active panel takes
 * the pending tab's id / `aria-labelledby` (that tab's own kept panel drops its id meanwhile), is
 * `aria-busy` with its retained content `inert`, and, after a short delay, dims with a top progress bar (`${testId}-pending`).
 */
export function TabSwitchPanel({ tab, keepMounted = true, className, inset: insetAxes, children, testId }: TabSwitchPanelProps) {
  const context = useTabSwitchContext();
  const inset = useCardInset(insetAxes);
  const active = context.activeKey === tab;
  const motion = usePanelMotion(context, tab, keepMounted);
  const pending = active ? context.pending : IDLE;
  const panelRef = useRef<HTMLDivElement | null>(null);
  useRetainedContentInert(panelRef, pending.busy);
  if (!motion.render) return null;
  return (
    <div
      ref={panelRef}
      role="tabpanel"
      {...panelIds(context.idBase, panelLabelKey(context.pending.key, tab, active))}
      tabIndex={0}
      hidden={!active}
      data-state={active ? "active" : "inactive"}
      data-enter-direction={motion.direction ?? undefined}
      data-test-id={testId}
      className={pendingPanelClass(pending, panelClassName(motion.className, inset ? `${inset} ${className ?? ""}`.trim() : className))}
      style={motion.style}
      onAnimationEnd={motion.onAnimationEnd}
      {...(active ? {} : { inert: true as const })}
      {...pendingPanelAttributes(pending)}
    >
      <TabPendingBar pending={pending} testId={testId} />
      <TrailingSlotBoundary blocked={!active}>
        <CardInsetScope active={insetAxes !== undefined}>{children}</CardInsetScope>
      </TrailingSlotBoundary>
    </div>
  );
}
