"use client";

import { useEffect, useRef, useState, type AnimationEvent, type CSSProperties } from "react";

import { motionDelayMs, motionStyle, useEntryOnce, useMotion, type MotionProp, type MotionSpec } from "../motion-policy";

/**
 * usePresenceList —— 让「数据里已删掉的项」在界面上多留一会儿,播完退场再真正移除。
 *
 * - 被删的项保留在返回列表里(`exiting: true`),停在它上一次的位置,直到宿主渲染的行调 `onExited`。
 * - 退场途中同 key 又回来 → 取消退场,按新列表位置继续显示。
 * - 动效为 none / 系统减少动效时,删掉的项立即消失(`exiting` 永不为 true)。
 * 只管「何时移除」,动画本身由行组件(ListRow / CardGridItem)按 `exiting` 播放。
 */
export interface PresenceEntry<T> {
  key: string;
  item: T;
  exiting: boolean;
  onExited: () => void;
}

export interface UsePresenceListOptions {
  /** 退场动效覆盖;缺省跟随 MotionPolicy。 */
  motion?: MotionProp;
}

interface ExitingRecord<T> {
  item: T;
  index: number;
}

interface PresenceState<T> {
  items: readonly T[];
  exiting: ReadonlyMap<string, ExitingRecord<T>>;
}

interface Slot<T> {
  key: string;
  item: T;
  exiting: boolean;
}

/** 当前项 + 退场项合成显示顺序:退场项按原下标升序插回,所以各自停在上一次的位置。 */
function mergeSlots<T>(items: readonly T[], getKey: (item: T) => string, exiting: ReadonlyMap<string, ExitingRecord<T>>): Slot<T>[] {
  const slots: Slot<T>[] = items.map((item) => ({ key: getKey(item), item, exiting: false }));
  const pending = Array.from(exiting.entries()).sort((a, b) => a[1].index - b[1].index);
  for (const [key, record] of pending) {
    slots.splice(Math.min(record.index, slots.length), 0, { key, item: record.item, exiting: true });
  }
  return slots;
}

/** 新列表到来时重算退场表:上一帧显示过、新列表里没有的 key 都进入(或留在)退场,位置取上一帧下标。 */
function nextExiting<T>(prev: PresenceState<T>, items: readonly T[], getKey: (item: T) => string): Map<string, ExitingRecord<T>> {
  const current = new Set(items.map(getKey));
  const next = new Map<string, ExitingRecord<T>>();
  mergeSlots(prev.items, getKey, prev.exiting).forEach((slot, index) => {
    if (!current.has(slot.key)) next.set(slot.key, { item: slot.item, index });
  });
  return next;
}

/** 移除一个退场项,其余退场项的下标按移除后的显示顺序重排(否则排在它后面的退场项会错位一格)。 */
function withoutExiting<T>(prev: PresenceState<T>, key: string, getKey: (item: T) => string): Map<string, ExitingRecord<T>> {
  const next = new Map<string, ExitingRecord<T>>();
  mergeSlots(prev.items, getKey, prev.exiting)
    .filter((slot) => slot.key !== key)
    .forEach((slot, index) => {
      if (slot.exiting) next.set(slot.key, { item: slot.item, index });
    });
  return next;
}

/** 只按有序 key 列表比较:宿主每次渲染重建的过滤 / 映射数组 key 没变就不算变化(否则渲染期 setState 会死循环)。 */
function sameKeys<T>(prev: readonly T[], next: readonly T[], getKey: (item: T) => string): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  return prev.every((item, index) => getKey(item) === getKey(next[index] as T));
}

const EMPTY: ReadonlyMap<string, never> = new Map<string, never>();

export function usePresenceList<T>(
  items: readonly T[],
  getKey: (item: T) => string,
  options: UsePresenceListOptions = {},
): Array<PresenceEntry<T>> {
  const animate = useMotion("exit", options.motion) !== null;
  const [state, setState] = useState<PresenceState<T>>(() => ({ items, exiting: new Map() }));
  // 最近一次提交的 items:key 不变时不进状态,但退场项要显示被删前的最新数据,所以从这里取。
  const committed = useRef(items);
  useEffect(() => {
    committed.current = items;
  }, [items]);
  let exiting = state.exiting;
  // 「依上一次渲染派生状态」的标准写法:渲染期发现 key 列表变了就同步更新,React 会在提交前重渲染。
  if (!sameKeys(state.items, items, getKey)) {
    const prev = { items: sameKeys(state.items, committed.current, getKey) ? committed.current : state.items, exiting: state.exiting };
    exiting = animate ? nextExiting(prev, items, getKey) : new Map<string, ExitingRecord<T>>();
    setState({ items, exiting });
  }
  // 动效被关掉时把残留的退场项真正清掉(不只是不显示),否则重新开启动效时旧退场项会复活。
  if (!animate && exiting.size > 0) {
    exiting = new Map<string, ExitingRecord<T>>();
    setState({ items, exiting });
  }
  const finish = (key: string) => {
    setState((prev) => (prev.exiting.has(key) ? { items: prev.items, exiting: withoutExiting(prev, key, getKey) } : prev));
  };
  return mergeSlots(items, getKey, animate ? exiting : EMPTY).map((slot) => ({
    ...slot,
    onExited: () => finish(slot.key),
  }));
}

export interface StaggerEnterArgs {
  /** 已解析的入场规格;null = 不动。 */
  spec: MotionSpec | null;
  /** 父容器(List / CardGrid)是否处在首次挂载。 */
  parentEntry: boolean;
  /** 本项在父容器里的序号,用于错峰。 */
  index: number;
}

export interface StaggerEnterProps {
  className: string;
  style: CSSProperties;
}

export interface StaggerEnterState extends StaggerEnterProps {
  /** 挂到带类的元素上:本元素入场动画结束后摘掉类与变量。 */
  onAnimationEnd: (event: AnimationEvent<Element>) => void;
}

/**
 * 入场错峰(纯函数):父容器首次挂载时各项按序号错峰(超过 staggerMax 的项共用最后一档延迟);
 * 父容器已挂载后才出现的项单独入场、不错峰。返回 null = 不加任何类/样式。
 */
export function staggerEnterProps({ spec, parentEntry, index }: StaggerEnterArgs): StaggerEnterProps | null {
  if (spec === null) return null;
  const delay = parentEntry ? motionDelayMs(spec, index) : 0;
  return {
    className: "easy-motion-enter",
    style: { ...motionStyle(spec), "--easy-motion-delay": `${delay}ms` } as CSSProperties,
  };
}

/**
 * 项级入场:在本项首次挂载时算一次并锁定,直到本元素自己的入场动画结束(animationend)再摘掉类与变量。
 * - 不能在重渲染时摘:还没播完的动画会被截断(跳变);刷新数据本身不会重放(类名没变)。
 * - 必须在播完后摘:保持挂载但被 display:none 隐藏的面板(如 TabSwitchPanel)再显示时,浏览器会重启元素上的 CSS 动画。
 * 首次挂载时不动(none / 减少动效)的项从不带类。只认 target === currentTarget,子元素冒泡上来的动画不算。
 */
export function useStaggerEnter(args: StaggerEnterArgs): StaggerEnterState | null {
  const ownEntry = useEntryOnce();
  const [enter, setEnter] = useState(() => (ownEntry ? staggerEnterProps(args) : null));
  if (enter === null) return null;
  return {
    ...enter,
    onAnimationEnd: (event) => {
      if (event.target === event.currentTarget) setEnter(null);
    },
  };
}
