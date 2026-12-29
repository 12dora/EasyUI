"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";

import { useMotion, type MotionProp } from "../motion-policy";
import {
  atScrollEnd,
  bandLineOf,
  DEFAULT_SPY_HEADER,
  findSpyHeader,
  LAND_EPSILON_PX,
  landSection,
  lineOffsetOf,
  paddingTopOf,
  readSections,
  relandSection,
  scrollTopOf,
  stickyHeaderBottom,
  tailSpace,
} from "./scroll-spy-dom";
import { nextActiveSectionId } from "./scroll-spy-model";
import { useSectionNodes, watchPending } from "./scroll-spy-nodes";
import { useScrollSettle } from "./scroll-spy-settle";
import { throttleFrame, watchScroll, type FrameThrottle } from "./scroll-spy-watch";
import { useElementSize, type ElementSize } from "./use-element-size";

export interface UseScrollSpyOptions {
  /**
   * 分区的 DOM id(自上而下)。分区可以晚于 hook 挂载(Suspense / 数据还在取),也可以被整块重挂:
   * 出现后的第一次滚动、尺寸变化或点击跳转时发现节点过期就重新收集(用 hook 的组件自己重渲染时也查一次)。
   */
  ids: readonly string[];
  /** 受控当前项;不传时 hook 自己记。 */
  active?: string | null;
  /** 当前项变化(滚动跟随与 `jumpTo` 都会回调)。 */
  onActiveChange?: (id: string) => void;
  /**
   * 判定线在可视带(页眉下沿到滚动区底边)里的位置,自上而下的比例;缺省 0 = 落点线(页眉下沿 + 16px)。
   * 逐项阅读的长卡片列可取 0.25:下一项占到可视带下面约四分之三时就换,不必等它滚到顶。
   * 大于 0 时,点过的那一项认领到用户自己滚动为止(刚点的短卡片落位后,下一项往往已越过判定线);
   * 为 0 时只在到站那一帧认领。
   */
  activationRatio?: number;
  /** 吸顶页眉的选择器,判定线与落点让开它;缺省 `PageHeader sticky`。`null` = 不让开。 */
  header?: string | null;
  /** 挂载时先判一次当前项,缺省 true。进场要先落到某一项(再由到站那一帧认领)时传 false。 */
  judgeOnMount?: boolean;
  /** 平滑滚动的动效(`navigation` 类);`MotionPolicy` 关掉或系统减少动态效果时直接跳。 */
  motion?: MotionProp;
}

/** 一次测量的结果(px);只在变化超过 1px 时更新。 */
export interface ScrollSpyMetrics {
  /** 吸顶页眉下沿,滚动区**内边距盒**口径(`scroll-margin-top` 用这个);量不到时 0。 */
  headerOffset: number;
  /** 同一条边换成 sticky 口径(= 前者 − 滚动区上内边距,不为负):粘性目录的 `top` 用这个。 */
  stickyTop: number;
  /** 列尾要补的空白:最后一个分区的顶边也要够得着落点线。 */
  tailSpace: number;
}

export interface ScrollSpy {
  /** 当前项;还没判过时 `null`。 */
  active: string | null;
  /** 点目录:立刻标成当前项,再滚过去。 */
  jumpTo: (id: string) => void;
  /** 只滚不改当前项(进场落点);到站那一帧认领。`behavior` 缺省 smooth。 */
  scrollTo: (id: string, behavior?: ScrollBehavior) => void;
  metrics: ScrollSpyMetrics;
}

interface SpyLines {
  /** 落点线:页眉下沿 + 16px。 */
  land: number;
  /** 判定线:`activationRatio` 处(为 0 时同落点线)。 */
  active: number;
}

interface SpyConfig {
  ratio: number;
  header: string | null;
  judgeOnMount: boolean;
}

const ZERO_METRICS: ScrollSpyMetrics = { headerOffset: 0, stickyTop: 0, tailSpace: 0 };

/**
 * 滚动跟随 + 平滑跳转(页内目录 `SectionNav` 与宿主自己的逐项卡片列共用)。
 *
 * 当前项 = **跨过判定线的分区里最靠下的那个**(`scroll-spy-model.ts`);判定线与落点按**现量**的吸顶页眉
 * 下沿算(不写死常数,页眉换行变高也跟得上)。滚动区 = 第一个分区的 `nearestScrollContainer`(AppShell 下是
 * 工作区 `<main>`,没有就是视口)。滚动按帧重判;分区、滚动区与页眉的尺寸变化经 `useElementSize` 触发重判。
 * 滚动区到底时取最靠下的分区,并给出列尾空白(`metrics.tailSpace`),短的末个分区因此也点得亮。
 * 跳转:立刻高亮,滚动途中不跟随(`scrollend` / 安静 100ms / 700ms 封顶),到站那一帧按现量的线补落一刀并认领。
 */
export function useScrollSpy(options: UseScrollSpyOptions): ScrollSpy {
  const { ids, activationRatio = 0, header = DEFAULT_SPY_HEADER, judgeOnMount = true, motion } = options;
  const { nodesRef, rootRef, epoch, sync, refresh } = useSectionNodes(ids.join("\n"));
  const frameRef = useRef<FrameThrottle | null>(null);
  const configRef = useRef<SpyConfig>({ ratio: activationRatio, header, judgeOnMount });
  const [observed, setObserved] = useState<readonly Element[]>([]);
  const state = useActiveState(options.active, options.onActiveChange);
  const instant = useMotion("navigation", motion) === null;
  const { metrics, measure } = useSpyMetrics(nodesRef, rootRef, configRef);
  useEffect(() => {
    configRef.current = { ratio: activationRatio, header, judgeOnMount };
  });

  const handleRef = useRef<() => void>(() => {});
  const onSettled = useCallback(() => handleRef.current(), []);
  const settle = useScrollSettle(rootRef, onSettled);
  const jump = useJumpTarget(nodesRef, rootRef, measure, activationRatio > 0);
  const { claim, ref: activeRef } = state;

  const handle = useCallback(() => {
    // 节点过期(重挂 / 晚到):先重收,监听按新的滚动区重挂后再判。
    if (refresh()) return;
    const root = rootRef.current;
    const suppressed = settle.suppressed();
    const lines = measure();
    // 还在路上时不补落也不认领,到站放开的那一刻才做。
    const landed = suppressed ? { lines, jumped: null } : jump.settle(lines);
    const next = nextActiveSectionId({
      sections: readSections(nodesRef.current, root, landed.lines.active, landed.lines.land),
      current: activeRef.current,
      suppressed,
      atEnd: atScrollEnd(root),
      jumped: landed.jumped,
    });
    if (next !== null) claim(next);
  }, [activeRef, claim, jump, measure, refresh, rootRef, nodesRef, settle]);
  useEffect(() => {
    handleRef.current = handle;
  });

  useEffect(() => {
    const complete = sync();
    const root = rootRef.current;
    const headerNode = findSpyHeader(root, configRef.current.header);
    setObserved([root, headerNode, ...nodesRef.current.values()].filter((node): node is Element => node !== null));
    if (configRef.current.judgeOnMount || epoch > 0) handleRef.current();
    else measure();
    const frame = throttleFrame(onSettled);
    frameRef.current = frame;
    const stopWatch = watchScroll(root, frame);
    const stopPending = watchPending(complete, refresh);
    return () => {
      stopWatch();
      stopPending();
    };
  }, [epoch, measure, nodesRef, onSettled, refresh, rootRef, sync]);
  useSizeChange(observed, frameRef);

  const scrollTo = useCallback(
    (id: string, behavior: ScrollBehavior = "smooth") => {
      refresh();
      const node = nodesRef.current.get(id);
      if (!node) return;
      const direct = instant || behavior !== "smooth";
      jump.begin(id);
      settle.begin(direct);
      landSection(rootRef.current, node, measure().land, direct ? "auto" : behavior);
      // 瞬时落点补一刀:滚之前页眉还没吸住、下沿是推算的,滚完这一下才量得准。
      if (direct) landSection(rootRef.current, node, measure().land, "auto");
    },
    [instant, jump, measure, nodesRef, refresh, rootRef, settle],
  );
  const jumpTo = useCallback(
    (id: string) => {
      refresh();
      // 目标不在文档里就什么也不做:只亮不滚比不亮更糟。
      if (!nodesRef.current.has(id)) return;
      // 先高亮:平滑滚动要几百毫秒,目录不能在这期间装作什么都没发生。
      claim(id);
      scrollTo(id);
    },
    [claim, nodesRef, refresh, scrollTo],
  );

  return useMemo(() => ({ active: state.active, jumpTo, scrollTo, metrics }), [state.active, jumpTo, scrollTo, metrics]);
}

interface ActiveState {
  active: string | null;
  ref: RefObject<string | null>;
  claim: (id: string) => void;
}

/** 当前项:受控(`active`)或自己记;滚动监听是长期存活的闭包,当前值放 ref 里转交。 */
function useActiveState(controlled: string | null | undefined, onChange: ((id: string) => void) | undefined): ActiveState {
  const [internal, setInternal] = useState<string | null>(null);
  const isControlled = controlled !== undefined;
  const active = isControlled ? controlled : internal;
  const ref = useRef<string | null>(active);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    ref.current = active;
    onChangeRef.current = onChange;
  });
  const claim = useCallback(
    (id: string) => {
      if (id === ref.current) return;
      // 受控时只报告,当前值以宿主回写的 `active` 为准(没回写就下一帧再报)。
      if (!isControlled) {
        ref.current = id;
        setInternal(id);
      }
      onChangeRef.current?.(id);
    },
    [isControlled],
  );
  return { active, ref, claim };
}

/** 量吸顶页眉与列尾空白,结果变化超过 1px 才更新 state;返回两条线。 */
function useSpyMetrics(
  nodesRef: RefObject<Map<string, Element>>,
  rootRef: RefObject<Element | null>,
  configRef: RefObject<SpyConfig>,
): { metrics: ScrollSpyMetrics; measure: () => SpyLines } {
  const [metrics, setMetrics] = useState<ScrollSpyMetrics>(ZERO_METRICS);
  const measure = useCallback((): SpyLines => {
    const root = rootRef.current;
    const { header, ratio } = configRef.current;
    const bottom = stickyHeaderBottom(root, findSpyHeader(root, header));
    const land = lineOffsetOf(bottom);
    const next: ScrollSpyMetrics = {
      headerOffset: bottom,
      stickyTop: bottom > 0 ? Math.max(0, bottom - paddingTopOf(root)) : 0,
      tailSpace: tailSpace(root, lastNode(nodesRef.current), land),
    };
    // 1px 以内的抖动不写回:列尾空白与尺寸观察会互相触发。
    setMetrics((current) => (closeMetrics(current, next) ? current : next));
    return { land, active: bandLineOf(root, bottom, ratio) };
  }, [configRef, nodesRef, rootRef]);
  return { metrics, measure };
}

function closeMetrics(a: ScrollSpyMetrics, b: ScrollSpyMetrics): boolean {
  return (
    Math.abs(a.headerOffset - b.headerOffset) <= 1 && Math.abs(a.stickyTop - b.stickyTop) <= 1 && Math.abs(a.tailSpace - b.tailSpace) <= 1
  );
}

const sizeSignature = (size: ElementSize): string => `${Math.round(size.width)}x${Math.round(size.height)}`;

/**
 * 分区 / 滚动区 / 页眉任一尺寸变化(展开、重排、页眉换行)就按帧重判;换了一组元素不算变化。
 * `useElementSize` 对一组元素给的是尺寸之和:同一帧里一节长高 N、另一节缩短 N 时和不变,
 * 这一下不重判,等下一次滚动再判(版面挪动通常伴随滚动位置变化,实际影响很小)。
 */
function useSizeChange(observed: readonly Element[], frameRef: RefObject<FrameThrottle | null>): void {
  const signature = useElementSize(observed, { select: sizeSignature });
  const lastRef = useRef<{ observed: readonly Element[]; signature: string } | null>(null);
  useEffect(() => {
    if (signature === undefined) return;
    const last = lastRef.current;
    if (last && last.observed === observed && last.signature !== signature) frameRef.current?.schedule();
    lastRef.current = { observed, signature };
  }, [frameRef, observed, signature]);
}

interface JumpSettled {
  lines: SpyLines;
  jumped: string | null;
}

interface JumpTarget {
  begin: (id: string) => void;
  settle: (lines: SpyLines) => JumpSettled;
}

interface HeldJump {
  id: string;
  scrollTop: number;
}

/**
 * 跳转目标:到站那一帧按现量的落点线补落一刀(每次跳转只补一次)并认领。
 * `holdUntilScroll`(判定线在可视带中段)时记下到站时的滚动位置:位置没动(补落带出来的滚动事件、尺寸变化)就一直认它,
 * 用户一滚就松手 —— 不是一块磁铁。
 */
function useJumpTarget(
  nodesRef: RefObject<Map<string, Element>>,
  rootRef: RefObject<Element | null>,
  measure: () => SpyLines,
  holdUntilScroll: boolean,
): JumpTarget {
  const pendingRef = useRef<string | null>(null);
  const heldRef = useRef<HeldJump | null>(null);
  return useMemo(
    () => ({
      begin: (id: string) => {
        pendingRef.current = id;
        heldRef.current = null;
      },
      settle: (lines: SpyLines) => {
        const root = rootRef.current;
        const jumped = pendingRef.current;
        if (jumped === null) return { lines, jumped: heldTarget(heldRef, root) };
        pendingRef.current = null;
        // `auto` 是同步落位,落完再量一遍:这一下可能正好把页眉吸上去,两条线跟着往下挪。
        const settled = relandSection(root, nodesRef.current.get(jumped) ?? null, lines.land) ? measure() : lines;
        heldRef.current = holdUntilScroll ? { id: jumped, scrollTop: scrollTopOf(root) } : null;
        return { lines: settled, jumped };
      },
    }),
    [holdUntilScroll, measure, nodesRef, rootRef],
  );
}

function heldTarget(heldRef: RefObject<HeldJump | null>, root: Element | null): string | null {
  const held = heldRef.current;
  if (held && Math.abs(scrollTopOf(root) - held.scrollTop) <= LAND_EPSILON_PX) return held.id;
  heldRef.current = null;
  return null;
}

function lastNode(nodes: ReadonlyMap<string, Element>): Element | null {
  let last: Element | null = null;
  for (const node of nodes.values()) last = node;
  return last;
}
