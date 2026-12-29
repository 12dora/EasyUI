"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

import { motionStyle, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import { KeepPreviousFrame, type KeepPreviousFrameDim } from "./keep-previous-frame";
import { Skeleton } from "./skeleton";
import { DelayedSkeletonGate, useSkeletonDelay } from "./skeleton-delay";
import { useDelayedFlag } from "./use-delayed-flag";

/** 与 `useAsyncData` 返回值形状兼容(只取状态位),可直接把整个 AsyncData 传进来。 */
export interface DataRegionState {
  loading: boolean;
  refreshing?: boolean;
  stale?: boolean;
  error?: boolean;
}

export type DataRegionPhase = "loading" | "ready" | "empty" | "error";

export interface DataRegionProps {
  state: DataRegionState;
  /** 数据已加载且为空。 */
  empty?: boolean;
  /** 首次加载占位;默认是紧凑的 4 行骨架。 */
  skeleton?: ReactNode;
  /**
   * 骨架延迟多少毫秒才出现,默认 200(与 `Skeleton` 的 delayMs 一致):快速返回的首载不闪骨架。
   * 对默认骨架与自定义 `skeleton` 都生效;传 0 立即显示。缺省跟随 `SkeletonDelayProvider` / 测试开关。
   * 到期后槽内未显式传 delayMs 的 `Skeleton` 立即出现(不叠加第二次延迟)。
   */
  skeletonDelayMs?: number;
  /**
   * 「仍在加载」提示(文案由宿主提供,库不内置句子):`loading` / `refreshing` 持续超过 `slowHintAfterMs` 才出现,
   * 加载结束立即消失;首载与有内容的刷新都适用,与骨架(200ms)互不替代。不传则不渲染。
   */
  slowHint?: ReactNode;
  /** `slowHint` 出现前的等待毫秒数,默认 3000;没有 `slowHint` 时不生效。 */
  slowHintAfterMs?: number;
  /** 刷新时内容变淡的深浅(传给 KeepPreviousFrame),默认 `"default"`(0.6)。 */
  dim?: KeepPreviousFrameDim;
  /** 空态视图(文案由宿主提供,本组件不带任何文案)。 */
  emptyView?: ReactNode;
  /** 错误视图:有内容时叠在内容上方,无内容时单独出现。 */
  errorView?: ReactNode;
  /** 最小高度(px),避免状态切换时布局跳动。 */
  minHeight?: number;
  /** 动效覆盖(state 类;首屏淡入走 enter 类,同一覆盖值)。`"none"` 关闭。 */
  motion?: MotionProp;
  testId?: string;
  /**
   * 显式复位(与 `ErrorBoundary` 的 `resetKeys` 同语义,逐项 `Object.is` 比较):任一项变化时回到「从未出现过内容」——
   * 下次 loading 重新出骨架,下次内容重新淡入一次;根容器不卸载(周边滚动 / 焦点保留)。替代在 DataRegion 上挂 `key`。
   */
  resetKeys?: readonly unknown[];
  /** 追加到根节点。 */
  className?: string;
  /** 合并到根节点 style;`minHeight` 优先。 */
  style?: CSSProperties;
  /** 就绪内容。 */
  children: ReactNode;
}

/** `slowHint` 缺省等待时间:3 秒仍未返回才提示,快速返回的请求不打扰用户。 */
const DATA_REGION_SLOW_HINT_MS = 3000;

const SKELETON_ROWS = [0, 1, 2, 3];
const SKELETON_CELLS = ["flex-[1.2]", "flex-1", "flex-[0.6]"] as const;

/** 默认骨架:紧凑 4 行(`Skeleton` 方块),不带页头/筛选区,适合嵌在卡片或面板里的数据区。自身不延迟,延迟由 DataRegion 统一控制。 */
export function DataRegionSkeleton() {
  return (
    <div className="flex flex-col gap-3 py-2" data-part="data-region-skeleton">
      {SKELETON_ROWS.map((row) => (
        <div key={row} className="flex items-center gap-4" data-skeleton-row>
          {SKELETON_CELLS.map((cell) => (
            <Skeleton key={cell} shape="rect" height={16} delayMs={0} className={cell} />
          ))}
        </div>
      ))}
    </div>
  );
}

interface PhaseInput {
  state: DataRegionState;
  empty: boolean;
  hasShownContent: boolean;
}

/**
 * 判定当前该画什么。关键:内容一旦出现过,后续 loading 也不再退回骨架,
 * 而是保留旧内容变淡(刷新永不闪骨架)。
 */
export function resolveDataRegionPhase({ state, empty, hasShownContent }: PhaseInput): DataRegionPhase {
  if (state.error && !hasShownContent) return "error";
  if (state.loading && !hasShownContent) return "loading";
  if (empty && !state.loading) return "empty";
  return state.error ? "error" : "ready";
}

interface ContentProps {
  stale: boolean;
  dim?: KeepPreviousFrameDim;
  /** 内容出现过后又变空:保持挂载但隐藏,清掉筛选回来时滚动/选择/子组件状态都还在。 */
  hidden: boolean;
  motion?: MotionProp;
  children: ReactNode;
}

/** 本组件不设 stagger 延迟;兜底计时器在动画时长外多留一点余量。 */
const ENTRY_FALLBACK_SLACK_MS = 50;

interface EntryLatch {
  animateEntry: boolean;
  enterSpec: MotionSpec | null;
  endEntry: () => void;
}

/**
 * 锁存「首次挂载」:类名在动画结束前不随后续渲染消失(否则动画被截断)。
 * animationend 可能在水合前就已触发(SSR 内容),所以再加一个时长兜底计时器清掉。
 */
function useEntryLatch(motion: MotionProp | undefined): EntryLatch {
  const firstMount = useEntryOnce();
  const [entering, setEntering] = useState(firstMount);
  const enterSpec = useMotion("enter", motion);
  const animateEntry = entering && enterSpec !== null;
  const fallbackMs = enterSpec === null ? 0 : enterSpec.duration * 1000 + ENTRY_FALLBACK_SLACK_MS;
  useEffect(() => {
    if (!animateEntry) return undefined;
    const timer = window.setTimeout(() => setEntering(false), fallbackMs);
    return () => window.clearTimeout(timer);
  }, [animateEntry, fallbackMs]);
  return { animateEntry, enterSpec, endEntry: () => setEntering(false) };
}

/**
 * 内容包装层:内容第一次出现时挂载,之后刷新/换资源/错误叠加都复用同一节点,子树不重挂。
 * 首屏淡入只在本实例首次挂载时播放(useEntryOnce),refetch 不会重放。
 */
function DataRegionContent({ stale, dim, hidden, motion, children }: ContentProps) {
  const { animateEntry, enterSpec, endEntry } = useEntryLatch(motion);
  // 带 .easy-motion-enter 的就是本元素,motionStyle 必须写在同一元素上(变量不继承)。
  // 刷新变淡 / 变亮的过渡由 KeepPreviousFrame 自己按 state 类解析(同一 motion 覆盖值)。
  return (
    <div
      className={animateEntry ? "easy-motion-enter" : undefined}
      style={animateEntry ? motionStyle(enterSpec) : undefined}
      hidden={hidden || undefined}
      data-part="data-region-content"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) endEntry();
      }}
    >
      <KeepPreviousFrame stale={stale} dim={dim} motion={motion}>
        {children}
      </KeepPreviousFrame>
    </div>
  );
}

function keysChanged(prev: readonly unknown[] = [], next: readonly unknown[] = []): boolean {
  return prev.length !== next.length || prev.some((key, index) => !Object.is(key, next[index]));
}

interface ShownState {
  shown: boolean;
  keys: readonly unknown[] | undefined;
  /** 复位代数:作为内容层的 key,复位后内容层重挂(根容器不动),首屏淡入可再播一次。 */
  generation: number;
}

/**
 * 内容是否已经出现过(出现过就算「画面上有数据」);`resetKeys` 变化时清零。
 * 用渲染期调整 state 的写法而非 effect,避免多一次提交、也不在渲染期写 ref。
 */
function useHasShownContent(contentVisibleNow: boolean, resetKeys: readonly unknown[] | undefined): { hasShown: boolean; generation: number } {
  const [record, setRecord] = useState<ShownState>({ shown: false, keys: resetKeys, generation: 0 });
  const reset = keysChanged(record.keys, resetKeys);
  const shown = reset ? false : record.shown;
  const generation = reset ? record.generation + 1 : record.generation;
  if (reset || (contentVisibleNow && !shown)) setRecord({ shown: shown || contentVisibleNow, keys: resetKeys, generation });
  return { hasShown: shown || contentVisibleNow, generation };
}

interface RegionModel {
  phase: DataRegionPhase;
  contentVisible: boolean;
  /** 内容出现过后变空:保持挂载、隐藏。 */
  contentHidden: boolean;
  busy: boolean;
  generation: number;
}

/** 状态位 → 阶段 / 内容是否可见 / 是否忙,集中在一处便于测试和控制复杂度。 */
function useDataRegionModel(state: DataRegionState, empty: boolean, resetKeys: readonly unknown[] | undefined): RegionModel {
  const firstPass = resolveDataRegionPhase({ state, empty, hasShownContent: false });
  const { hasShown, generation } = useHasShownContent(firstPass === "ready", resetKeys);
  const phase = resolveDataRegionPhase({ state, empty, hasShownContent: hasShown });
  const contentVisible = phase === "ready" || (phase === "error" && hasShown);
  const contentHidden = phase === "empty" && hasShown;
  const busy = state.loading || Boolean(state.refreshing) || Boolean(state.stale);
  return { phase, contentVisible, contentHidden, busy, generation };
}

interface SlotProps {
  phase: DataRegionPhase;
  skeleton?: ReactNode;
  /** 已解析的延迟(显式 prop > Provider > 测试开关 > 200)。 */
  skeletonDelayMs: number;
  emptyView?: ReactNode;
  errorView?: ReactNode;
}

/** 固定槽位顺序(错误 / 骨架 / 空态),保证内容槽位置稳定、子树不重挂。 */
function phaseSlots({ phase, skeleton, skeletonDelayMs, emptyView, errorView }: SlotProps): [ReactNode, ReactNode, ReactNode] {
  const errorSlot = phase === "error" ? errorView : null;
  const skeletonSlot = phase === "loading" ? <DelayedSkeletonGate delayMs={skeletonDelayMs}>{skeleton ?? <DataRegionSkeleton />}</DelayedSkeletonGate> : null;
  const emptySlot = phase === "empty" ? emptyView : null;
  return [errorSlot ?? null, skeletonSlot, emptySlot ?? null];
}

/**
 * 慢加载提示槽:仅在宿主传了 `slowHint` 时渲染。live region 先空挂载,超过阈值后再填内容,
 * 读屏器才会播报(与内容一起插入的 live region 常被忽略)。
 */
function useSlowHintSlot({ state, slowHint, slowHintAfterMs = DATA_REGION_SLOW_HINT_MS }: DataRegionProps): ReactNode {
  const slow = useDelayedFlag(slowHint != null && (state.loading || Boolean(state.refreshing)), slowHintAfterMs);
  if (slowHint == null) return null;
  return (
    <div role="status" className="empty:absolute empty:size-0 empty:overflow-hidden" data-part="data-region-slow-hint">
      {slow ? slowHint : null}
    </div>
  );
}

/**
 * 数据区四态容器:替代各页面手写的 loading/刷新/错误/空态分支。
 *
 * - 首次加载 → 骨架(默认 200ms 后才出现,快速返回不闪);内容出现时淡入一次(enter),之后的刷新永不重放。
 * - refreshing / stale → 内容原地变淡(KeepPreviousFrame),不卸载、不出骨架;结束时按 state 时长变亮。
 * - 有内容时出错 → 保留内容,errorView 叠在上方;无内容时出错 → 只画 errorView。
 * - empty → emptyView;若内容出现过,内容层保持挂载但隐藏(清筛选回来不重挂、不重放淡入)。
 * - 传 `slowHint`:加载 / 刷新超过 `slowHintAfterMs`(默认 3 秒)才出现「仍在加载」提示,结束即消失。
 * - 换一批全新数据要重演首载:改 `resetKeys`(不要在 DataRegion 上挂 key,根容器会整块重建)。
 * - 逃生口:`motion="none"`,或外层 `<MotionPolicy level="none">`;系统减弱动效时一律无动画类。
 */
export function DataRegion(props: DataRegionProps) {
  const { state, empty, minHeight, motion, dim, testId, className, style, children } = props;
  const { phase, contentVisible, contentHidden, busy, generation } = useDataRegionModel(state, empty === true, props.resetKeys);
  const slowHintSlot = useSlowHintSlot(props);
  const [errorSlot, skeletonSlot, emptySlot] = phaseSlots({ ...props, phase, skeletonDelayMs: useSkeletonDelay(props.skeletonDelayMs) });
  return (
    <div
      className={className ? `relative flex flex-col gap-3 ${className}` : "relative flex flex-col gap-3"}
      style={minHeight === undefined ? style : { ...style, minHeight }}
      aria-busy={busy || undefined}
      data-part="data-region"
      data-state={phase}
      data-test-id={testId}
    >
      {slowHintSlot}
      {errorSlot}
      {skeletonSlot}
      {emptySlot}
      {contentVisible || contentHidden ? (
        <DataRegionContent key={generation} stale={busy} dim={dim} hidden={contentHidden} motion={motion}>
          {children}
        </DataRegionContent>
      ) : null}
    </div>
  );
}
