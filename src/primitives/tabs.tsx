"use client";

import { useCallback, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode, Ref, RefObject } from "react";

import { ControlSizeProvider, useStandardControlSize } from "../control-size";
import type { UiLocale } from "../label-locale";
import type { MotionProp } from "../motion-policy";
import type { RouterLinkBehavior } from "../router/router";
import { useWorkspaceAtLeast, type WorkspaceBreakpoint } from "../shell/workspace";
import { useDefaultLabels } from "../use-default-labels";
import { CardInsetScope, useCardInset, type CardInsetAxes } from "./card-context";
import { hasContent } from "./has-content";
import { tabShapeSignature } from "./measure-gate";
import { TabButton } from "./tab-button";
import { tabPanelId, tabTriggerId } from "./tab-ids";
import { TabIndicator } from "./tab-indicator-view";
import { useForwardedStripRef } from "./tab-indicator";
import { nextEnabledIndex, tabKeyMove, type TabListOrientation } from "./tab-keys";
import { TAB_LIST_LABEL_CATALOG, type TabListLabels } from "./tab-list-labels";
import { TabOverflowMenu, useTabOverflow } from "./tab-overflow";
import { useTabListSlot } from "./trailing-slot-host";
import { useTabIntent, type TabIntentFor } from "./tab-intent";
import type { ClickSelection } from "./leave-confirm-signal";
import { pendingPanelAttributes, pendingPanelClass, TabPendingBar, useIntentSelect, usePanelPending, useRetainedContentInert } from "./tab-pending";
import { stripClasses, tabClassName, type StripShape, type TabListSize } from "./tab-list-classes";

export { tabPanelId, tabTriggerId };
export type { TabListOrientation, TabListLabels, TabListSize };

/**
 * Shared tab primitive — the single keyboard/ARIA model behind every in-page
 * tab strip.
 *
 * Hosts keep owning look and selection state (query string, local state, …);
 * this primitive owns only the accessibility contract that hand-rolled strips
 * kept getting wrong:
 *   - roving tabindex (only the selected tab is in the Tab sequence)
 *   - ArrowLeft / ArrowRight (vertical: ArrowUp / ArrowDown) / Home / End move
 *     focus and selection
 *   - `aria-controls` / `aria-labelledby` wiring between tab and panel
 *
 * Selection follows focus (automatic activation), which is the WAI-ARIA
 * recommendation for tab strips whose panel is rendered immediately.
 *
 * Optimistic selection: a chosen tab is drawn selected (styling, ARIA, roving
 * tabindex, indicator slide) on the click frame, before the host's `activeKey`
 * catches up (async URL commits). It yields as soon as `activeKey` changes, or
 * reverts after `NAV_INTENT_TIMEOUT_MS` when the host never accepts it. While
 * pending, the `TabPanel` / `TabSwitchPanel` with the same `idBase` is
 * `aria-busy` and shows a delayed top progress bar.
 *
 * Look: every variant draws ONE sliding indicator on the selected tab.
 * `variant="underline"`: hairline + default tab type + a 2px line along the
 * bottom edge (horizontal) or 3px along the start edge (vertical).
 * `variant="pill"`: the indicator is the active tab's rounded background
 * (action wash) sliding between tabs. `variant="plain"`: the line indicator
 * only — hosts own every tab class. The variant is always explicit (default
 * `underline`); passing `tab.className` never switches it. Compact equal-width
 * bars are `layout="fill"` on the default underline. Host tab classes must not
 * draw their own selected marker (the library indicator is always there).
 * Pill / segmented looks belong to `variant="pill"` (or `SegmentedToggle`),
 * never to host classes on a `plain` strip (it would also get the line).
 */

export interface TabDefinition extends Readonly<RouterLinkBehavior> {
  readonly key: string;
  readonly label: ReactNode;
  /**
   * Visual classes for this tab button; when set, the variant's default tab
   * skin (type, colours, padding) is not applied. Does not change `variant`, and
   * must not draw a selected marker — the strip's indicator already does.
   */
  readonly className?: string;
  /** Extra `data-*` hooks. ARIA attributes stay owned by this primitive. */
  readonly dataAttributes?: Readonly<Record<`data-${string}`, string>>;
  /** 标签后的计数(12px 等宽数字,读屏随名称一起念出)。 */
  readonly count?: number;
  /** 禁用:不可点击,方向键跳过。 */
  readonly disabled?: boolean;
  /** 本页签触发器的 `data-test-id`。 */
  readonly testId?: string;
  /**
   * 链接页签:渲染 `RouterLink`(宿主路由 Link / 原生 <a>),点击跳转到该地址(同时调用 onSelect);
   * Ctrl / ⌘ 点击新开标签页。方向键只移动焦点,不触发跳转。链接行为字段(`prefetch` / `scroll` / `replace` …)
   * 原样转交 RouterLink,省略按宿主路由缺省。
   */
  readonly href?: string;
}

export type TabListVariant = "underline" | "pill" | "plain";
/** 页签过多时:`scroll` 横向滚动;`menu` 放不下的收进条尾「+N」菜单。只对横向条生效。 */
export type TabListOverflow = "scroll" | "menu";
/** `shell`:手机上(< md)用负外边距贴到外壳 `<main>` 左右边缘,同值内边距把页签放回原位。 */
export type TabListBleed = "shell";
/** `header-line`:不画自身底线,`-mb-px` 让指示条落在父级(页头)的分隔线上。 */
export type TabListAnchor = "header-line";
/** `start`:页签按内容宽度从起始边排;`fill`:等分整行(手机底部分区 / 收件箱筛选)。 */
export type TabListLayout = "start" | "fill";
/** 工作区宽度达到该断点才竖排(与 `ws-*` 同一组阈值);不到或不在 AppShell 里时横排。 */
export type TabListVerticalAt = "ws-md" | "ws-lg";

export interface TabListProps {
  /** Page-unique prefix used to build tab/panel ids. */
  readonly idBase: string;
  /** 页签条(role="tablist")的读屏名;缺省取文案目录 `labels.list`(「页签」/ "Tabs")。一页多条时应各自传入。 */
  readonly "aria-label"?: string;
  readonly tabs: readonly TabDefinition[];
  readonly activeKey: string;
  /**
   * 选中回调。条先把所选页签画成选中(待定),`activeKey` 一变即以它为准;回调里发起的离开确认(`confirmLeave`)被「留下」、
   * 或回调返回 `false`(异步回调 resolve `false` / reject)时不进入 / 撤销这次的待定。其余返回值忽略。
   */
  readonly onSelect: (key: string) => unknown;
  /**
   * 指针移入 / 聚焦到未选中的页签时调用一次(参数为页签 key),宿主在这里预取该页签的内容;须幂等。
   * 与导航链接预取同一套去重:一次接触(指针停留 / 保持焦点)只调一次,离开后再来算新的一次;触摸点按不因随后的聚焦重复调用。
   * `overflow="menu"` 收进「+N」的页签在菜单项上同样触发;「+N」按钮本身不触发,菜单打开后首项获得焦点即算一次接触。
   */
  readonly onTabIntent?: (key: string) => void;
  /** 最外层元素的附加类(`overflow="menu"` 时是包住 tablist 与「+N」的外框)。 */
  readonly className?: string;
  readonly style?: CSSProperties;
  /** 指向 `role="tablist"` 元素(外层有「+N」 / trailing 外框时是外框里面的那条)。 */
  readonly ref?: Ref<HTMLDivElement>;
  /**
   * `underline`(缺省): hairline + default tab type + line indicator. `pill`: the
   * indicator is the active tab's rounded action-wash background. `plain`: no
   * skin, line indicator only. A tab's own `className` replaces its default
   * button classes but never changes the variant. Wrapped strips (`flex-wrap`)
   * hide the indicator.
   */
  readonly variant?: TabListVariant;
  /** 排列方向,缺省 `horizontal`。竖排:↑/↓ 切换,指示条在起始边;配 `verticalAt` 只在宽工作区竖排。 */
  readonly orientation?: TabListOrientation;
  /** `orientation="vertical"` 生效的最小工作区宽度;缺省总是竖排。 */
  readonly verticalAt?: TabListVerticalAt;
  /** 横向条页签过多时的处理;`underline` / `pill` 缺省 `scroll`(滚动条隐藏),`plain` 缺省不处理(宿主自管)。 */
  readonly overflow?: TabListOverflow;
  readonly bleed?: TabListBleed;
  /** 放进 `PageHeader tabs` 时传 `header-line`:一条线,不是两条。只对横向条生效。 */
  readonly anchor?: TabListAnchor;
  /**
   * 在贴边卡片(Card `flush`)里补回卡片的水平内边距(按卡片尺寸 px-3 / px-4 / px-5),页签与卡片网格对齐;
   * 条的底线仍贴到卡片左右边缘。不在贴边卡片里无效果。代替宿主手写的 `px-2 ws-md:px-3` 包裹层。
   */
  readonly inset?: boolean;
  /** 缺省 `start`;`fill` 等分整行,手机上页签至少 44px 高。只对横向条生效。 */
  readonly layout?: TabListLayout;
  /** 指示条滑动的动效覆盖(navigation 类):"none" 关闭,或预设名 / 局部 spec;缺省跟随 MotionPolicy。 */
  readonly motion?: MotionProp;
  /** 逐键覆盖默认文案(条的缺省读屏名 `list`、`overflow="menu"` 的「更多」)。 */
  readonly labels?: Partial<TabListLabels>;
  /** 默认文案的语言;缺省跟随 `UiLocaleProvider`。 */
  readonly locale?: UiLocale;
  /** 列表的 `data-test-id`;指示条 `${testId}-indicator`,「+N」菜单 `${testId}-more`。 */
  readonly testId?: string;
  /**
   * 尺寸档(只影响 `underline` / `pill` 的默认页签类;自带 className 的页签不变)。
   * 缺省跟随 `ControlSizeProvider`(lg 按 md、2xs 按 sm 处理),都没有时 md。
   */
  readonly size?: TabListSize;
  /**
   * 页签行最右侧的附加槽(紧凑筛选切换、`SegmentedToggle`、计数胶囊、操作等,`data-part="tab-list-trailing"`):
   * 与页签同一行右端对齐,默认注入 `sm` 控件尺寸;窄宽度放不下时随外框换到下一行靠右。
   */
  readonly trailing?: ReactNode;
}

/** prop → ControlSizeProvider → md;lg 没有对应档,按 md;半高 2xs 按 sm。 */
function useTabListSize(prop: TabListSize | undefined): TabListSize {
  const size = useStandardControlSize(prop);
  return size === "sm" ? "sm" : "md";
}

const VERTICAL_AT: Record<TabListVerticalAt, WorkspaceBreakpoint> = { "ws-md": "md", "ws-lg": "lg" };

/** 实际方向:竖排 + `verticalAt` 时按工作区宽度(JS 侧同一组断点,键盘与指示条随之换轴)。 */
function useOrientation(orientation: TabListOrientation | undefined, verticalAt: TabListVerticalAt | undefined): TabListOrientation {
  const wide = useWorkspaceAtLeast(VERTICAL_AT[verticalAt ?? "ws-lg"]);
  if (orientation !== "vertical") return "horizontal";
  return verticalAt === undefined || wide === true ? "vertical" : "horizontal";
}

/** 只对横向、非等分的条生效;带皮肤(underline / pill)缺省滚动。 */
function resolveOverflow(props: TabListProps, horizontal: boolean, variant: TabListVariant): TabListOverflow | undefined {
  if (!horizontal || props.layout === "fill") return undefined;
  return props.overflow ?? (variant === "plain" ? undefined : "scroll");
}

function useStripShape(props: TabListProps): StripShape {
  const orientation = useOrientation(props.orientation, props.verticalAt);
  const variant = props.variant ?? "underline";
  const horizontal = orientation === "horizontal";
  return {
    orientation,
    variant,
    size: useTabListSize(props.size),
    fill: horizontal && props.layout === "fill",
    overflow: resolveOverflow(props, horizontal, variant),
    bleed: props.bleed,
    anchor: horizontal ? props.anchor : undefined,
  };
}

/** 页签触发器登记表(按 key):键盘移焦点、溢出测量都从这里读。 */
function useTriggerRegistry() {
  const triggers = useRef(new Map<string, HTMLElement>());
  const register = useCallback((key: string, node: HTMLElement | null) => {
    if (node) triggers.current.set(key, node);
    else triggers.current.delete(key);
  }, []);
  return { triggers, register };
}

/** 选中一项;`selection` 见 `useIntentSelect`(`false`:新开标签页的链接点击,只通知宿主;`Promise`:守卫的结果)。 */
type SelectTab = (key: string, selection?: ClickSelection) => void;

interface KeyHandlerArgs {
  readonly tabs: readonly TabDefinition[];
  readonly activeKey: string;
  readonly orientation: TabListOrientation;
  readonly triggers: RefObject<Map<string, HTMLElement>>;
  readonly onSelect: SelectTab;
}

/** 方向键 / Home / End:从当前焦点所在页签出发(链接页签方向键只移焦点,焦点可能不在选中项上)。 */
function handleTabKey(event: KeyboardEvent<HTMLDivElement>, { tabs, activeKey, orientation, triggers, onSelect }: KeyHandlerArgs) {
  const focused = tabs.findIndex((tab) => triggers.current.get(tab.key) === event.target);
  const current = focused >= 0 ? focused : Math.max(tabs.findIndex((tab) => tab.key === activeKey), 0);
  const move = tabKeyMove(event.key, current, tabs.length, orientation);
  if (move === null) return;
  event.preventDefault();
  const target = tabs[nextEnabledIndex(tabs.map((tab) => Boolean(tab.disabled)), move.index, move.step)];
  if (!target) return;
  // 链接页签:方向键只移动焦点,Enter 才跳转(不因浏览而连续导航)。
  if (target.href === undefined) onSelect(target.key);
  triggers.current.get(target.key)?.focus();
}

interface StripListProps {
  readonly props: TabListProps;
  /** 画成选中的页签(乐观选中项优先于宿主 `activeKey`)。 */
  readonly activeKey: string;
  readonly onSelect: SelectTab;
  /** 选中页签正从「+N」回到条上(这一帧还不在条上):指示条保持上一次的位置,等它可测量再滑过去。 */
  readonly holdIndicator: boolean;
  readonly shape: StripShape;
  readonly visible: readonly TabDefinition[];
  readonly strip: HTMLElement | null;
  readonly attachList: (node: HTMLDivElement | null) => void;
  readonly registry: ReturnType<typeof useTriggerRegistry>;
  readonly intentFor: TabIntentFor;
  readonly className: string | undefined;
  readonly style: CSSProperties | undefined;
}

/**
 * 文字之外决定页签几何的输入(解析后的页签类、条类、条的内联样式 —— 如 `columnGap` 只挪位置、不改任何盒子大小):
 * 指示条与溢出菜单据此判断要不要重量。
 */
function stripSignature(visible: readonly TabDefinition[], activeKey: string, shape: StripShape, listClass: string | undefined, style: CSSProperties | undefined): string {
  const resolved = visible.map((tab) => ({ key: tab.key, className: tabClassName(tab, tab.key === activeKey, shape), disabled: tab.disabled, href: tab.href }));
  return `${listClass ?? ""}\u0003${style ? JSON.stringify(style) : ""}\u0003${tabShapeSignature(resolved)}`;
}

/** role="tablist" 本体:条上的页签 + 指示条。 */
function StripList({ props, activeKey, onSelect, holdIndicator, shape, visible, strip, attachList, registry, intentFor, className, style }: StripListProps) {
  const { idBase, testId } = props;
  const text = useDefaultLabels<Required<TabListLabels>>(TAB_LIST_LABEL_CATALOG, props.labels, props.locale);
  const vertical = shape.orientation === "vertical";
  // 越界 activeKey(权限过滤/深链脏值)下仍保留一个 tab stop,否则整条 tab 条键盘不可达。
  const rovingKey = visible.some((tab) => tab.key === activeKey) ? activeKey : visible[0]?.key;
  const keyArgs = { tabs: visible, activeKey, orientation: shape.orientation, triggers: registry.triggers, onSelect };
  return (
    <div
      ref={attachList}
      role="tablist"
      aria-label={props["aria-label"] ?? text.list}
      aria-orientation={vertical ? "vertical" : undefined}
      className={className}
      style={style}
      onKeyDown={(event) => handleTabKey(event, keyArgs)}
      data-size={shape.size}
      data-variant={shape.variant}
      data-orientation={shape.orientation}
      data-layout={shape.fill ? "fill" : undefined}
      data-test-id={testId}
    >
      {visible.map((tab) => (
        <TabButton
          key={tab.key}
          idBase={idBase}
          tab={tab}
          selected={tab.key === activeKey}
          focusable={tab.key === rovingKey}
          className={tabClassName(tab, tab.key === activeKey, shape)}
          register={registry.register}
          onSelect={onSelect}
          intent={intentFor(tab.key, tab.key === activeKey, tab.disabled)}
        />
      ))}
      <TabIndicator strip={strip} keys={visible.map((tab) => tab.key)} activeKey={activeKey} hold={holdIndicator} axis={vertical ? "y" : "x"} kind={shape.variant === "pill" ? "pill" : "line"} signature={stripSignature(visible, activeKey, shape, className, style)} testId={testId} motion={props.motion} />
    </div>
  );
}

interface TrailingHost {
  /** 页签行右端有 trailing 容器(宿主传了 trailing,或自己被认领为尾槽)。 */
  hasTrailing: boolean;
  /** 容器是尾槽(内容由 FilterBar portal 送入)。 */
  hostsSlot: boolean;
  /** 在尾槽作用域里可以当槽:始终带外框,申请出现 / 消失只改类名,页签条不重挂。 */
  candidate: boolean;
  trailingEl: HTMLElement | null;
  attachTrailing: (node: HTMLDivElement | null) => void;
}

/**
 * trailing 容器:宿主显式传了 `trailing` 就用它;否则在尾槽作用域里(竖排除外)可能被认领为尾槽(FilterBar 只有 trailing 时送进来),
 * 此时 `tab-list-trailing` 就是槽。容器元素同时交给溢出测量(菜单模式要扣掉它的宽度)。
 */
function useTrailingHost(trailing: ReactNode, vertical: boolean): TrailingHost {
  const [trailingEl, setTrailingEl] = useState<HTMLElement | null>(null);
  const explicit = hasContent(trailing);
  const { candidate, slotRef } = useTabListSlot(explicit || vertical);
  const attachTrailing = useCallback(
    (node: HTMLDivElement | null) => {
      setTrailingEl(node);
      slotRef?.(node);
    },
    [slotRef],
  );
  return { hasTrailing: explicit || slotRef !== null, hostsSlot: slotRef !== null, candidate, trailingEl, attachTrailing };
}

/** 贴边卡片里补回的内边距类并到宿主 className 前。 */
function withInset(inset: string, className: string | undefined): string | undefined {
  return inset ? `${inset} ${className ?? ""}`.trim() : className;
}

/** `tab-list-trailing` 容器;宿主传的 trailing 缺省 sm 控件尺寸,当槽时没有宿主内容,由 FilterBar portal 填。 */
function TrailingBox({ attach, className, children }: { attach: (node: HTMLDivElement | null) => void; className: string | undefined; children: ReactNode }) {
  return (
    <div ref={attach} className={className} data-part="tab-list-trailing">
      {hasContent(children) ? <ControlSizeProvider size="sm">{children}</ControlSizeProvider> : null}
    </div>
  );
}

/** 当槽的 tab-list-trailing 没有内容时收起(不留空隙与 gap);有 portal 内容时 :empty 不成立。 */
function joinTrailing(base: string | undefined, hostsSlot: boolean): string | undefined {
  return hostsSlot ? `${base ?? ""} empty:hidden`.trim() : base;
}

/**
 * 外框属性。候选槽但还没有申请(`bare`):外框 `display: contents`(不参与版式),条自己带全部类与样式;
 * 申请出现后外框与条只改类名,元素树不变(焦点与指示条保持)。
 */
function frameAttrs(bare: boolean, outer: string | undefined, style: CSSProperties | undefined) {
  return bare
    ? { className: "contents", frameStyle: undefined, listStyle: style }
    : { className: outer, frameStyle: style, listStyle: undefined };
}

function moreTestId(testId: string | undefined): string | undefined {
  return testId ? `${testId}-more` : undefined;
}

export function TabList(props: TabListProps) {
  const { tabs, trailing, testId } = props;
  const { shown: activeKey, select } = useIntentSelect(props.activeKey, props.idBase, props.onSelect);
  const shape = useStripShape(props);
  const [strip, attachList] = useForwardedStripRef(props.ref);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const overflowTrigger = useRef<HTMLSpanElement | null>(null);
  const registry = useTriggerRegistry();
  const intentFor = useTabIntent(props.onTabIntent);
  const menu = shape.overflow === "menu";
  const { hasTrailing, hostsSlot, candidate, trailingEl, attachTrailing } = useTrailingHost(trailing, shape.orientation === "vertical");
  const hiddenKeys = useTabOverflow({ enabled: menu, frame, trigger: overflowTrigger, nodes: registry.triggers, tabs, activeKey, trailing: hasTrailing ? trailingEl : null, signature: menu ? stripSignature(tabs, activeKey, shape, undefined, props.style) : "" });
  // 收进菜单的页签不在条上:键盘与指示条只看条上的页签。
  const visible = tabs.filter((tab) => !hiddenKeys.includes(tab.key));
  const hidden = tabs.filter((tab) => hiddenKeys.includes(tab.key));
  const inset = useCardInset(props.inset ? "x" : undefined);
  const classes = stripClasses(shape, withInset(inset, props.className), hasTrailing);
  // 当前页签总留在条上(useTabOverflow),它在收起集合里只是选中刚换到菜单里的页签、重算还没落地的那一帧。
  const holdIndicator = hiddenKeys.includes(activeKey);
  const listProps = { props, activeKey, onSelect: select, holdIndicator, shape, visible, strip, attachList, registry, intentFor, className: classes.list };
  const bare = !menu && !hasTrailing;
  if (bare && !candidate) return <StripList {...listProps} style={props.style} />;
  const frameParts = frameAttrs(bare, classes.outer, props.style);
  return (
    <div ref={setFrame} className={frameParts.className} style={frameParts.frameStyle} data-part="tab-list-frame">
      <StripList {...listProps} style={frameParts.listStyle} />
      {hidden.length > 0 ? (
        <TabOverflowMenu tabs={hidden} onSelect={select} intentFor={intentFor} labels={props.labels} locale={props.locale} triggerRef={overflowTrigger} testId={moreTestId(testId)} />
      ) : null}
      {hasTrailing ? <TrailingBox attach={attachTrailing} className={joinTrailing(classes.trailing, hostsSlot)}>{trailing}</TrailingBox> : null}
    </div>
  );
}

export interface TabPanelProps {
  readonly idBase: string;
  readonly activeKey: string;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly testId?: string;
  /**
   * 面板作为贴边卡片(Card `flush`)的有内边距正文:`x` 补回卡片水平内边距,`xy` 再补同档垂直内边距;
   * 面板里的子孙(Section / CardHeader / FormFooter)按「不贴边」处理,不会再缩进一次。不在贴边卡片里无效果。
   */
  readonly inset?: CardInsetAxes;
  readonly children: ReactNode;
}

/**
 * Panel for the currently selected tab; hosts render one panel at a time.
 * While the same-`idBase` TabList has a pending (not yet committed) selection the
 * panel takes the pending tab's id / `aria-labelledby` and is `aria-busy`, and the
 * retained content is `inert`; after a short delay it dims and shows a top progress
 * bar (`${testId}-pending`).
 */
export function TabPanel({ idBase, activeKey, className, style, testId, inset: insetAxes, children }: TabPanelProps) {
  const inset = useCardInset(insetAxes);
  const pending = usePanelPending(idBase, activeKey);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useRetainedContentInert(panelRef, pending.busy);
  // 待定期间面板代表所选页签(选中页签的 aria-controls 指向它),旧内容调暗保留。
  const panelKey = pending.key ?? activeKey;
  return (
    <div
      ref={panelRef}
      role="tabpanel"
      id={tabPanelId(idBase, panelKey)}
      aria-labelledby={tabTriggerId(idBase, panelKey)}
      tabIndex={0}
      className={pendingPanelClass(pending, inset ? `${inset} ${className ?? ""}`.trim() : className)}
      style={style}
      data-test-id={testId}
      {...pendingPanelAttributes(pending)}
    >
      <TabPendingBar pending={pending} testId={testId} />
      <CardInsetScope active={insetAxes !== undefined}>{children}</CardInsetScope>
    </div>
  );
}
