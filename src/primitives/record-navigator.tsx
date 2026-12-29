"use client";

/**
 * RecordNavigator(逐条导航条):从列表进入某条记录的详情页后,在不回列表的情况下逐条上一条 / 下一条。
 * 只管呈现与键盘:不碰路由 —— 序列(当前位置、总数、上下条是谁)由宿主算好,经 props 交进来;唯一读写的存储是「收起」状态(localStorage)。
 *
 * 版式(行数不写死,按内容与可用宽度定;规则见 `record-navigator-fit.ts`):
 * - 两组:**主组** =〔‹ 上一条〕〔下一条 ›〕 计数 位置,组内永不折行、永远在第 1 行最左,换记录时按钮位置不变;
 *   **副组** = 记录名(定宽槽,过长截断,全文在悬停 `title`)· 队列名(弱化)· 自定义动作 `actions` · 返回 `onReturn`,整组同进退。
 *   收起按钮钉在第 1 行最右。
 * - `layout="auto"`(缺省):宽度随内容(主组 + 副组 + 收起),上限 = 档位上限与视口 − 2rem 取小;放得下就一行,放不下副组**整组**换到第 2 行,
 *   绝不出现「计数单独掉到第 2 行」这种组内折行。第 1 行仍放不下(手机)时位置收进读屏文字(计数悬停可见)、再把按钮收成图标。
 *   `layout="single"`:始终一行,窄时依次收队列名 → 位置 → 截断记录名 → 收记录名;`layout="stacked"`:始终两行(旧版式)。
 * - 稳定:计数按总数位数占位(总数 412 → 按「999 / 999」留宽,等宽数字)、位置按各段最大位数占位(`RecordNavigatorPosition` 段的 `reserve`,
 *   缺省至少 2 位)、记录名定宽槽(标准 12rem / 紧凑 8rem)—— 导航条宽度与行数取决于队列,不取决于当前这条;翻到 10、100 时按钮不动。
 *   同一队列里内容引起的变化(如某条才有「定位」动作)只会让导航条变宽 / 变两行 / 多收一项,不会来回跳;换队列(`resetKey`)、视口宽度变化时从头算。
 *
 * 悬浮(`placement="fixed"`,缺省):固定在视口底部居中,经 Portal 挂到 `document.body`(工作区是 `container-type` 容器,
 * 会成为 fixed 后代的包含块);层级低于模态层(Dialog / SlideOver / antd Modal)。
 * 让位按几何算(`useFloatAvoidLift`):底边始终在每个可见、横向相交的底部障碍物(吸底的 FormFooter / SaveBar、AppShell 版权页脚、
 * 宿主加了 `data-easy-float-avoid` 的底栏)顶边之上 1rem —— 吸附在视口底时与滚到底脱离吸附停在更高处时都一样;
 * 没有障碍物时离视口底 1rem + 手机底部导航 + 安全区。
 * 收起(`collapsible`,悬浮版缺省开):第 1 行最右的收起按钮把导航条滑向视口右边缘、收成一个贴边的小标签,点标签还原;
 * 收起状态记在 localStorage(`easyui.recordNav.collapsed[.storageKey]`),逐条翻、换页都保持;也可受控(`collapsed` + `onCollapsedChange`)。
 * 收起后 ← / → 照常可用;焦点收起后落到标签、展开后回到收起按钮。动效走 transform + opacity,减少动态 / 动效关闭时直接切换。
 * 宽度上限:标准档 `min(40rem, 视口宽 − 2rem)`,紧凑档 `min(32rem, 视口宽 − 2rem)`;按钮 / 返回的命中区在粗指针下补到 44px。
 * `placement="inline"`:不悬浮,按文档流原位渲染(陈列页、面板内嵌用),上限以父元素内容宽为准 —— 父元素须是块级宽度
 *(块级盒、flex 列 / grid 单元格里拉伸的格子),不能是随内容收缩的(`inline-flex`、`w-max`、`float`),否则可用宽度跟着导航条自己变,判定没有依据。
 * `size="compact"`:只有主组(按钮 + 计数 + 位置)的窄档,上限更窄、记录名槽 8rem 且只在给了 `caption` 时出现。
 * 位置要结构化呈现时,`position` 传 `<RecordNavigatorPosition segments={[{ prefix: "第", value: 1, suffix: "页", reserve: 12 }, …]} />`。
 *
 * 键盘:← / → 调 `onPrev` / `onNext`(`keyboard` 缺省开,规则见 `useRecordNavKeys`:输入框、弹层、模态层、修饰键时不响应)。
 * 没有上一条 / 下一条(`onPrev` / `onNext` 不给,或 `prevDisabled` / `nextDisabled`)时按钮置灰但仍可聚焦,该方向的按键也不被拦截。
 * 计数与位置在 `role="status"` 里:换记录时读屏播报新位置(位置收起时仍在读屏文字里)。
 */
import { useCallback, useState, type ReactNode } from "react";

import { Icon } from "../icons/icon";
import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import {
  EdgeDockTab,
  edgeDockBarClass,
  edgeDockHiddenAttributes,
  edgeDockLiftStyle,
  edgeDockSurfaceMotionClass,
  useEdgeDock,
  type EdgeDockSwipeResult,
} from "./edge-dock";
import { Portal } from "./portal";
import { useRecordNavKeys } from "./record-nav-keys";
import { useRecordNavigatorFit, type RecordNavigatorLayout } from "./record-navigator-fit";
import { RECORD_NAVIGATOR_LABEL_CATALOG, type RecordNavigatorLabels } from "./record-navigator-labels";
import { counterReserveOf, keyOf, positionReserveOf, positionText, titleOf } from "./record-navigator-reserve";
import { partId } from "./test-id";
import { useFloatAvoidLift } from "./use-float-avoid-lift";

export { RECORD_NAVIGATOR_LABEL_CATALOG, type RecordNavigatorLabels } from "./record-navigator-labels";
export { recordNavKeyYields, useRecordNavKeys, type RecordNavKeysOptions } from "./record-nav-keys";
export { RecordNavigatorPosition, type RecordNavigatorPositionProps, type RecordNavigatorPositionSegment } from "./record-navigator-position";
export { FLOAT_AVOID_ATTRIBUTE } from "./form-footer-scroll-padding";
export type { RecordNavigatorLayout } from "./record-navigator-fit";
export { recordNavigatorCounterReserve } from "./record-navigator-reserve";

export type RecordNavigatorSize = "standard" | "compact";

export interface RecordNavigatorProps {
  /** 上一条;不给(或 `prevDisabled`)= 没有上一条,按钮置灰。 */
  onPrev?: () => void;
  /** 下一条;不给(或 `nextDisabled`)= 没有下一条,按钮置灰。 */
  onNext?: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  /** 计数,如「47 / 412」。字符串时按其中最长的数字段占位(「47 / 412」→「999 / 999」),翻页时宽度不变。 */
  counter: ReactNode;
  /** 计数的占位(最宽时的样子);缺省由字符串计数推出。计数不是字符串时给它,宽度才稳定。 */
  counterReserve?: ReactNode;
  /** 位置说明,如「第 3 页 · 第 7 条」。要统一的结构化呈现(数字突出、词弱化、段间间隔点)传 `<RecordNavigatorPosition segments={…} />`。 */
  position?: ReactNode;
  /**
   * 位置的占位(最宽时的样子);缺省由位置推出:字符串里每段数字按至少 2 位留宽,`RecordNavigatorPosition` 每段取 `reserve`(缺省同样至少 2 位)。
   */
  positionReserve?: ReactNode;
  /** 队列 / 列表名(副组,弱化;窄时最先收起)。 */
  label?: ReactNode;
  /** 当前记录名(副组定宽槽,过长截断;字符串 / 数字时悬停显示全文)。 */
  caption?: ReactNode;
  /** 给了就在副组末尾画返回按钮(文字取 `labels.back`),点击调它。 */
  onReturn?: () => void;
  /** 副组里、返回按钮之前的自定义动作(如「定位」)。 */
  actions?: ReactNode;
  /** ← / → 调 `onPrev` / `onNext`,缺省 true。 */
  keyboard?: boolean;
  /** `fixed`(缺省):悬浮在视口底部居中;`inline`:按文档流原位渲染。 */
  placement?: "fixed" | "inline";
  /**
   * 宽度档(都是上限,实际宽度随内容、换记录不变):`standard`(缺省)上限 40rem,记录名槽 12rem(有副组就占位);
   * `compact` 上限 32rem,记录名槽 8rem 且只在给了 `caption` 时出现,适合只有按钮 + 计数 + 位置的场景。
   */
  size?: RecordNavigatorSize;
  /** 行数:`auto`(缺省,放不下副组整组换行)/ `single`(始终一行,窄时收项)/ `stacked`(始终两行)。 */
  layout?: RecordNavigatorLayout;
  /**
   * 换队列的标识(如队列 id):变了就从头排版(行数、收项、最小宽度都清掉重算)。同一队列里逐条翻时排版只单向增长,不来回跳;
   * 不给时队列名 / 计数与位置的占位变了也视为换队列。
   */
  resetKey?: string | number;
  /**
   * 悬浮版(`fixed`)第 1 行最右画收起按钮,点了停靠到视口右边缘成小标签,点标签还原。缺省 true;`inline` 忽略。
   */
  collapsible?: boolean;
  /** 受控的收起状态;给了就不读写 localStorage,由 `onCollapsedChange` 回写。 */
  collapsed?: boolean;
  /** 收起 / 展开时回调(受控与非受控都调)。 */
  onCollapsedChange?: (collapsed: boolean) => void;
  /**
   * 非受控收起状态的存储键后缀:缺省所有导航条共用 `easyui.recordNav.collapsed`(在一处收起,换记录、换页面都保持收起);
   * 要互不影响的导航条给不同的值,键为 `easyui.recordNav.collapsed.<storageKey>`。
   */
  storageKey?: string;
  /** 缺省取 `RECORD_NAVIGATOR_LABEL_CATALOG`,逐键覆盖。 */
  labels?: Partial<RecordNavigatorLabels>;
  /** 缺省文案语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /** 根节点 data-test-id;子部件为 `${testId}-prev` / `-next` / `-counter` / `-position` / `-label` / `-caption` / `-return` / `-collapse` / `-dock`(停靠标签)。 */
  testId?: string;
  className?: string;
}

/** 标准档宽度:随内容,上限 `min(40rem, 视口宽 − 2rem)`;`inline` 时上限 `min(40rem, 100%)`。完整字面量供 Tailwind 扫描。 */
export const RECORD_NAVIGATOR_WIDTH_CLASS = "w-max max-w-[min(40rem,calc(100vw-2rem))]";
const INLINE_WIDTH_CLASS = "w-max max-w-[min(40rem,100%)]";
/**
 * 紧凑档宽度:随内容,上限 `min(32rem, 视口宽 − 2rem)`。旧版 28rem 定宽放不下「按钮 + 计数(三位 / 三位)+ 第 N 页 · 第 M 条 + 收起」
 * (实测 451px > 448px,紧凑档折成两行的根因),上限放到 32rem;完整字面量供 Tailwind 扫描。
 */
export const RECORD_NAVIGATOR_COMPACT_WIDTH_CLASS = "w-max max-w-[min(32rem,calc(100vw-2rem))]";
const COMPACT_INLINE_WIDTH_CLASS = "w-max max-w-[min(32rem,100%)]";
const MAX_REM: Record<RecordNavigatorSize, number> = { standard: 40, compact: 32 };
/** 记录名定宽槽(rem),与下面 `w-48` / `w-32` 同值。 */
const CAPTION_REM: Record<RecordNavigatorSize, number> = { standard: 12, compact: 8 };

/** 非受控收起状态的 localStorage 键前缀。 */
export const RECORD_NAVIGATOR_COLLAPSED_STORAGE_KEY = "easyui.recordNav.collapsed";

// 排版状态写在根节点属性上(`data-fit` 与收项标记,由 `fitRecordNavigator` 量完写入;`data-layout="stacked"` 在量之前就生效,服务端渲染也对)。
// 选择器限定在本导航条(命名组 `group/recnav`),外层祖先带同名 data 属性不会串进来。
// 两行 = 表面可折行,副组(DOM 在收起按钮之后)占满一行、整组换到第 2 行,收起按钮靠右留在第 1 行。
// 类名须是完整字面量(Tailwind 扫描),所以两种来源各写一遍。
const SURFACE_CLASS =
  "flex items-center gap-x-3 gap-y-1.5 rounded-[var(--radius-surface)] border border-hairline bg-paper px-3 py-2 shadow-raised group-data-[fit=stacked]/recnav:flex-wrap group-data-[layout=stacked]/recnav:flex-wrap";
const PRIMARY_CLASS = "flex shrink-0 items-center gap-3 whitespace-nowrap";
const SECONDARY_CLASS =
  "flex min-w-0 grow items-center gap-2 whitespace-nowrap group-data-[fit=stacked]/recnav:basis-full group-data-[layout=stacked]/recnav:basis-full";
// 收起按钮在 DOM 里排在副组之前(两行时 Tab 顺序 = 视觉顺序:主组 → 收起 → 副组);一行时视觉上挪到最后。
const COLLAPSE_CLASS = "ml-auto shrink-0 order-last group-data-[fit=stacked]/recnav:order-none group-data-[layout=stacked]/recnav:order-none";
// 记录名:定宽槽(宽度不随记录变),有余量时伸展;`single` 窄时可截到 4rem、再窄收起;两行时随第 2 行伸缩。
const CAPTION_CLASS =
  "min-w-16 shrink-0 grow truncate text-body text-ink group-data-[shrink-caption]/recnav:shrink group-data-[fit=stacked]/recnav:shrink group-data-[layout=stacked]/recnav:shrink group-data-[drop-caption]/recnav:hidden";
const CAPTION_WIDTH_CLASS: Record<RecordNavigatorSize, string> = { standard: "w-48", compact: "w-32" };
const LABEL_CLASS = "max-w-40 shrink-0 truncate text-caption text-ink-faint group-data-[drop-label]/recnav:hidden";
const ACTIONS_CLASS = "flex shrink-0 items-center gap-2 group-data-[drop-actions]/recnav:hidden";
// 占位格:占位与实际内容叠在同一格(grid 1/1),格宽取两者大者;占位不可见、读屏忽略。
const CELL_CLASS = "inline-grid shrink-0 [&>*]:[grid-area:1/1]";
const GHOST_CLASS = "invisible whitespace-nowrap";
// 位置收起时只留给读屏(仍在 role=status 里播报),计数悬停 title 可见全文。
const POSITION_CELL_CLASS = `${CELL_CLASS} text-caption text-ink-soft tabular-nums group-data-[drop-position]/recnav:sr-only`;
// 按钮收成图标:文字只留给读屏(按钮的可访问名称不变)。
const NAV_BUTTON_TEXT_CLASS = "group-data-[icon-buttons]/recnav:sr-only";

function widthClass(fixed: boolean, size: RecordNavigatorSize): string {
  if (size === "compact") return fixed ? RECORD_NAVIGATOR_COMPACT_WIDTH_CLASS : COMPACT_INLINE_WIDTH_CLASS;
  return fixed ? RECORD_NAVIGATOR_WIDTH_CLASS : INLINE_WIDTH_CLASS;
}

interface BarProps extends RecordNavigatorProps {
  labels: RecordNavigatorLabels;
  lift: number;
  /** 收起按钮的点击;不给 = 不画收起按钮(inline、`collapsible={false}`)。 */
  onCollapse?: () => void;
  collapseRef?: (node: HTMLButtonElement | null) => void;
  barRef?: (node: HTMLElement | null) => void;
  docked?: boolean;
  motion?: string;
  swipe?: EdgeDockSwipeResult;
}

function NavButtons({ labels, keyboard, onPrev, onNext, testId }: Pick<BarProps, "labels" | "keyboard" | "onPrev" | "onNext" | "testId">) {
  return (
    <div className="flex shrink-0 items-center gap-2" data-part="record-navigator-buttons">
      <Button
        size="md"
        className="shrink-0"
        aria-disabled={onPrev ? undefined : true}
        aria-keyshortcuts={keyboard ? "ArrowLeft" : undefined}
        title={labels.prev}
        onClick={onPrev}
        testId={partId(testId, "prev")}
      >
        <Icon glyph="chevronLeft" />
        <span className={NAV_BUTTON_TEXT_CLASS}>{labels.prev}</span>
      </Button>
      <Button
        size="md"
        className="shrink-0"
        aria-disabled={onNext ? undefined : true}
        aria-keyshortcuts={keyboard ? "ArrowRight" : undefined}
        title={labels.next}
        onClick={onNext}
        testId={partId(testId, "next")}
      >
        <span className={NAV_BUTTON_TEXT_CLASS}>{labels.next}</span>
        <Icon glyph="chevronRight" />
      </Button>
    </div>
  );
}

function CollapseButton({ labels, testId, onCollapse, collapseRef }: Pick<BarProps, "labels" | "testId" | "collapseRef"> & { onCollapse: () => void }) {
  return (
    <Button
      ref={collapseRef}
      variant="ghost"
      size="sm"
      iconOnly
      aria-label={labels.collapse}
      title={labels.collapse}
      className={COLLAPSE_CLASS}
      onClick={onCollapse}
      data-part="record-navigator-collapse"
      testId={partId(testId, "collapse")}
    >
      <Icon glyph="chevronsRight" />
    </Button>
  );
}

/** 主组:按钮 + 计数 + 位置,组内不折行;计数 / 位置各自按占位留宽。 */
function PrimaryGroup({ props }: { props: BarProps }) {
  const { counter, position, labels, testId, keyboard } = props;
  const onPrev = props.prevDisabled ? undefined : props.onPrev;
  const onNext = props.nextDisabled ? undefined : props.onNext;
  const counterReserve = counterReserveOf(counter, props.counterReserve);
  const reserve = position ? positionReserveOf(position, props.positionReserve) : null;
  return (
    <div className={PRIMARY_CLASS} data-part="record-navigator-main">
      <NavButtons labels={labels} keyboard={keyboard} onPrev={onPrev} onNext={onNext} testId={testId} />
      <div role="status" className="flex shrink-0 items-baseline gap-2" data-part="record-navigator-status">
        <span className={`${CELL_CLASS} text-body font-semibold text-ink tabular-nums`} title={positionText(position)} data-part="record-navigator-counter-cell">
          {counterReserve !== null ? (
            <span aria-hidden="true" className={GHOST_CLASS} data-part="record-navigator-reserve">
              {counterReserve}
            </span>
          ) : null}
          <span className="whitespace-nowrap" data-part="record-navigator-counter" data-test-id={partId(testId, "counter")}>
            {counter}
          </span>
        </span>
        {position ? (
          <span className={POSITION_CELL_CLASS} data-part="record-navigator-position-cell">
            {reserve !== null ? (
              <span aria-hidden="true" className={GHOST_CLASS} data-part="record-navigator-reserve">
                {reserve}
              </span>
            ) : null}
            <span className="whitespace-nowrap" data-part="record-navigator-position" data-test-id={partId(testId, "position")}>
              {position}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** 标准档有副组就画记录名槽(换记录不因有无记录名变宽);紧凑档只在给了 `caption` 时画。 */
function hasCaptionSlot(props: Pick<RecordNavigatorProps, "caption" | "size">, secondary: boolean): boolean {
  return props.caption !== undefined || (secondary && props.size !== "compact");
}

function hasSecondary(props: Pick<RecordNavigatorProps, "caption" | "label" | "actions" | "onReturn">): boolean {
  return props.caption !== undefined || Boolean(props.label) || Boolean(props.actions) || Boolean(props.onReturn);
}

/** 副组:记录名 · 队列名 · 动作 · 返回,整组同进退(一行时跟在主组后,两行时整组在第 2 行)。 */
function SecondaryGroup({ props }: { props: BarProps }) {
  const { caption, label, actions, onReturn, labels, testId, size = "standard" } = props;
  if (!hasSecondary(props)) return null;
  return (
    <div className={SECONDARY_CLASS} data-part="record-navigator-detail">
      {hasCaptionSlot(props, true) ? (
        <span className={`${CAPTION_CLASS} ${CAPTION_WIDTH_CLASS[size]}`} title={titleOf(caption)} data-part="record-navigator-caption" data-test-id={partId(testId, "caption")}>
          {caption}
        </span>
      ) : null}
      {label ? (
        <span className={LABEL_CLASS} title={titleOf(label)} data-part="record-navigator-label" data-test-id={partId(testId, "label")}>
          {label}
        </span>
      ) : null}
      {actions ? (
        <div className={ACTIONS_CLASS} data-part="record-navigator-actions">
          {actions}
        </div>
      ) : null}
      {onReturn ? (
        <Button variant="ghost" size="sm" className="shrink-0" onClick={onReturn} testId={partId(testId, "return")}>
          {labels.back}
        </Button>
      ) : null}
    </div>
  );
}

/** 根节点 = 定位外壳(位置 + 宽度,不做变换);收起态外壳不接指针,表面在里面滑走。原位版只有宽度。 */
// 量之前(服务端渲染、首帧)按一行排,超出可用宽的部分先裁掉,不闪出越界的一行;量完(有 `data-fit`)不裁,焦点环照常可见。
const ROOT_CLASS = "group/recnav not-data-[fit]:overflow-hidden";

function barPositionClass(fixed: boolean, size: RecordNavigatorSize, docked: boolean): string {
  const width = `${ROOT_CLASS} ${widthClass(fixed, size)}`;
  if (!fixed) return `relative ${width}`;
  return `${edgeDockBarClass("bottom", docked)} ${width}`;
}

function surfaceClass(collapsible: boolean, docked: boolean, dragging: boolean): string {
  const motion = edgeDockSurfaceMotionClass("bottom", collapsible, docked, dragging);
  return motion ? `${SURFACE_CLASS} ${motion}` : SURFACE_CLASS;
}

/** 排版重算的键:`queueKey`(`resetKey`、版式、队列名与占位)变了视为换队列、从头量;`contentKey` 变了只单向增长。 */
function fitKeys(props: BarProps, layout: RecordNavigatorLayout, size: RecordNavigatorSize, labels: RecordNavigatorLabels, collapsible: boolean) {
  const counterReserve = keyOf(counterReserveOf(props.counter, props.counterReserve));
  const positionReserve = keyOf(props.position ? positionReserveOf(props.position, props.positionReserve) : null);
  const content = [hasCaptionSlot(props, hasSecondary(props)), Boolean(props.actions), Boolean(props.onReturn), collapsible];
  return {
    queueKey: [props.resetKey ?? "", layout, size, keyOf(props.label), counterReserve, positionReserve].join("|"),
    contentKey: [...content, labels.prev, labels.next, labels.back].join("|"),
  };
}

interface BarShape {
  layout: RecordNavigatorLayout;
  size: RecordNavigatorSize;
  fixed: boolean;
  collapsible: boolean;
}

/** 根节点 ref:记下节点供排版判定,并转交宿主内部的 `barRef`(让位量它)。 */
function useBarFit(props: BarProps, { layout, size, fixed, collapsible }: BarShape): (node: HTMLElement | null) => void {
  const [nav, setNav] = useState<HTMLElement | null>(null);
  const { barRef } = props;
  const ref = useCallback(
    (node: HTMLElement | null) => {
      setNav(node);
      barRef?.(node);
    },
    [barRef],
  );
  const { queueKey, contentKey } = fitKeys(props, layout, size, props.labels, collapsible);
  useRecordNavigatorFit(nav, { layout, maxRem: MAX_REM[size], captionRem: CAPTION_REM[size], fixed }, contentKey, queueKey);
  return ref;
}

function swipeSurfaceProps(collapsible: boolean, swipe: EdgeDockSwipeResult | undefined) {
  if (!collapsible || !swipe) return { dragging: false, style: undefined, handlers: undefined };
  return { dragging: swipe.dragging, style: swipe.style, handlers: swipe.handlers };
}

function barDefaults(props: BarProps) {
  const placement = props.placement ?? "fixed";
  const fixed = placement === "fixed";
  return {
    placement,
    fixed,
    size: props.size ?? "standard",
    layout: props.layout ?? "auto",
    docked: props.docked ?? false,
    collapsible: fixed && props.onCollapse !== undefined,
    className: props.className ?? "",
  };
}

function Bar(props: BarProps) {
  const { placement, fixed, size, layout, docked, collapsible, className } = barDefaults(props);
  const ref = useBarFit(props, { layout, size, fixed, collapsible });
  const swipe = swipeSurfaceProps(collapsible, props.swipe);
  return (
    <nav
      ref={ref}
      aria-label={props.labels.region}
      className={`${barPositionClass(fixed, size, docked)} ${className}`.trim()}
      style={fixed ? edgeDockLiftStyle(props.lift) : undefined}
      data-part="record-navigator"
      data-placement={placement}
      data-size={size}
      data-layout={layout}
      data-collapsed={collapsible ? String(docked) : undefined}
      data-easy-motion={props.motion}
      data-test-id={props.testId}
      {...edgeDockHiddenAttributes(docked)}
    >
      <div
        className={surfaceClass(collapsible, docked, swipe.dragging)}
        style={swipe.style}
        data-part="record-navigator-surface"
        {...swipe.handlers}
      >
        <PrimaryGroup props={props} />
        {props.onCollapse ? <CollapseButton labels={props.labels} testId={props.testId} onCollapse={props.onCollapse} collapseRef={props.collapseRef} /> : null}
        <SecondaryGroup props={props} />
      </div>
    </nav>
  );
}

function storageKeyOf(suffix: string | undefined): string {
  return suffix ? `${RECORD_NAVIGATOR_COLLAPSED_STORAGE_KEY}.${suffix}` : RECORD_NAVIGATOR_COLLAPSED_STORAGE_KEY;
}

/** ← / → 接到当前可用的上一条 / 下一条(置灰的方向不拦截)。 */
function useBarKeys(props: Pick<RecordNavigatorProps, "onPrev" | "onNext" | "prevDisabled" | "nextDisabled">, keyboard: boolean) {
  useRecordNavKeys({
    onPrev: props.prevDisabled ? undefined : props.onPrev,
    onNext: props.nextDisabled ? undefined : props.onNext,
    enabled: keyboard,
  });
}

export function RecordNavigator({
  labels: labelsProp,
  locale,
  keyboard = true,
  collapsible = true,
  collapsed: collapsedProp,
  onCollapsedChange,
  storageKey,
  ...props
}: RecordNavigatorProps) {
  const labels = useDefaultLabels(RECORD_NAVIGATOR_LABEL_CATALOG, labelsProp, locale);
  const fixed = (props.placement ?? "fixed") === "fixed";
  const canCollapse = fixed && collapsible;
  const dock = useEdgeDock({ enabled: canCollapse, collapsed: collapsedProp, onCollapsedChange, storageKey: storageKeyOf(storageKey) });
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [dockShell, setDockShell] = useState<HTMLDivElement | null>(null);
  // 让位量当前显示那一面的定位外壳(展开 = 导航条根节点,收起 = 标签外壳;都不做变换);两面共用同一个让位值。
  const lift = useFloatAvoidLift(anchor, dock.collapsed ? dockShell : bar, fixed);
  useBarKeys(props, keyboard);
  if (!fixed) return <Bar {...props} keyboard={keyboard} labels={labels} lift={0} />;
  return (
    <>
      {/* 留在原位置的锚点:从它量出滚动容器,在其中找要让开的底部障碍物(浮层搬到 body 下,自己找不到原来的滚动容器)。 */}
      <span ref={setAnchor} hidden data-part="record-navigator-anchor" />
      <Portal>
        <Bar
          {...props}
          keyboard={keyboard}
          labels={labels}
          lift={lift}
          barRef={setBar}
          docked={dock.collapsed}
          motion={dock.motion}
          swipe={dock.swipe}
          onCollapse={canCollapse ? dock.collapse : undefined}
          collapseRef={dock.collapseRef}
        />
        {canCollapse ? (
          <EdgeDockTab
            edge="bottom"
            shown={dock.collapsed}
            lift={lift}
            ariaLabel={labels.expand}
            title={labels.expand}
            testId={partId(props.testId, "dock")}
            shellPart="record-navigator-dock-shell"
            tabPart="record-navigator-dock"
            motion={dock.motion}
            onExpand={dock.expand}
            shellRef={setDockShell}
            tabRef={dock.tabRef}
          />
        ) : null}
      </Portal>
    </>
  );
}
