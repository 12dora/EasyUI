"use client";

/**
 * 拖拽排序的控制器与订阅钩子(拖柄、上移下移按钮、行组件、读屏播报共用)。
 *
 * 控制器只在「文案 / 停用状态 / 位移开关」变了时换身份;宿主每次渲染给的新 `onReorder` / `constrain`
 * 经 ref 读最新一份,不会让拖柄或行重渲染。拖拽中的状态在 `SortStore` 里,按行订阅。
 */

import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { UiLocale } from "../label-locale";
import type { MotionSpec } from "../motion-policy";
import { useDefaultLabels } from "../use-default-labels";
import { SORTABLE_LABEL_CATALOG, SORTABLE_LABEL_KEYS, formatSortLabel, type SortableLabels } from "./sortable-labels";
import {
  clampIndex,
  createSortStore,
  displacementOf,
  dropTarget,
  focusedElement,
  measureSlots,
  restorePendingFocus,
  rowStateOf,
  siblingRowsOf,
  sortSlots,
  startDrag,
  type SortDrag,
  type SortPosition,
  type SortRowState,
  type SortStore,
} from "./sortable-model";

/** 排序回调与落点约束(经 ref 取最新一份)。 */
export interface SortCallbacks {
  /**
   * 放下(或点上移 / 下移)时调用:`fromKey` 挪到 `toKey` 原来的位置上。`position` = 落在 `toKey`
   * 之前(上移)还是之后(下移)。新顺序可用 `reorderKeys(ids, fromKey, toKey)` 算;组件不自己改顺序。
   */
  onReorder: (fromKey: string, toKey: string, position: SortPosition) => void;
  /** `fromKey` 能否落到 `toKey`(缺省:同组都可以)。 */
  constrain?: (fromKey: string, toKey: string) => boolean;
}

export interface SortController {
  store: SortStore;
  labels: SortableLabels;
  disabled: boolean;
  /** 停用原因(`disabled` 时才有):拖柄 / 上移下移按钮的 `title`,读屏经 `aria-describedby` 指向 `reasonId`。 */
  disabledReason: string | undefined;
  /** 视觉隐藏的原因节点 id(每组一个,`SortLiveRegion` 里渲染)。 */
  reasonId: string;
  testId: string | undefined;
  /** 拖动中行位移让位用的动效规格(动效全开时才有);null = 不位移,只画插入线。 */
  displace: MotionSpec | null;
  /** 拿起 `key` 那一行(`element` 是行内任一元素,用来找同组行)。 */
  lift(element: Element, key: string, mode: SortDrag["mode"]): void;
  /** 键盘:落点上下挪 `delta` 位。 */
  moveBy(delta: number): void;
  /** 指针:落点挪到第 `index` 位。 */
  moveTo(index: number): void;
  drop(): void;
  cancel(): void;
  /** 上移 / 下移按钮(`element` 是被点的按钮):与同组相邻的可落点行换位。 */
  step(element: Element, key: string, delta: -1 | 1): void;
  /** 上移 / 下移按钮的可用性(组内首尾)。 */
  edges(element: Element, key: string): { up: boolean; down: boolean };
}

export const SortContext = createContext<SortController | null>(null);

export function useSortController(): SortController | null {
  return useContext(SortContext);
}

interface ControllerArgs {
  store: SortStore;
  callbacks: { readonly current: SortCallbacks | null | undefined };
  labels: SortableLabels;
  disabled: boolean;
  disabledReason?: string;
  reasonId: string;
  testId: string | undefined;
  displace: MotionSpec | null;
}

export function createSortController({ store, callbacks, labels, disabled, disabledReason, reasonId, testId, displace }: ControllerArgs): SortController {
  const say = (template: string, index: number, total: number) => store.announce(formatSortLabel(template, index + 1, total));
  const slotsFor = (element: Element, key: string) => sortSlots(siblingRowsOf(element), key, callbacks.current?.constrain);
  const moveTo = (index: number) => {
    const drag = store.drag();
    if (!drag) return;
    const next = clampIndex(drag, index);
    if (next !== drag.index) store.setDrag({ ...drag, index: next });
    // 键盘每按一次都播报(停在边上也报一次当前位置);指针只在放下时报。
    if (drag.mode === "keyboard") say(labels.dragMoved, next, drag.slots.length);
  };
  return {
    store,
    labels,
    disabled,
    disabledReason: disabled ? disabledReason : undefined,
    reasonId,
    testId,
    displace,
    lift(element, key, mode) {
      if (disabled) return;
      const slots = slotsFor(element, key);
      const drag = startDrag(slots, measureSlots(element, slots), key, mode);
      store.setDrag(drag);
      if (mode === "keyboard") say(labels.dragLifted, drag.origin, drag.slots.length);
    },
    moveBy(delta) {
      const drag = store.drag();
      if (drag) moveTo(drag.index + delta);
    },
    moveTo,
    drop() {
      const drag = store.drag();
      if (!drag) return;
      store.setDrag(null);
      const target = dropTarget(drag);
      // 键盘放下后行会被重新插入,浏览器把焦点丢到 body:记下拖柄,提交后还回去。
      if (target && drag.mode === "keyboard") store.setPendingFocus(focusedElement());
      if (target) callbacks.current?.onReorder(drag.from, target.toKey, target.position);
      say(labels.dragDropped, drag.index, drag.slots.length);
    },
    cancel() {
      if (!store.drag()) return;
      store.setDrag(null);
      store.announce(labels.dragCancelled);
    },
    step(element, key, delta) {
      if (disabled) return;
      const slots = slotsFor(element, key);
      const from = slots.indexOf(key);
      const to = from + delta;
      const toKey = slots[to];
      if (from < 0 || toKey === undefined) return;
      if (element instanceof HTMLElement && element === focusedElement()) store.setPendingFocus(element);
      callbacks.current?.onReorder(key, toKey, delta < 0 ? "before" : "after");
      say(labels.dragMoved, to, slots.length);
    },
    edges(element, key) {
      const slots = slotsFor(element, key);
      const index = slots.indexOf(key);
      return { up: index > 0, down: index >= 0 && index < slots.length - 1 };
    },
  };
}

/** 一组可排序行的配置(`SortableScope` / `SortableList` 的公共部分)。 */
export interface SortableOptions extends SortCallbacks {
  /**
   * 停用拖拽(无权限、筛选中、保存中):拖柄置灰,行保持挂载;拖到一半变成停用 = 取消。
   * 停用的拖柄用 `aria-disabled` 而不是原生 `disabled`,键盘 / 读屏 / 触屏仍能聚焦、听到原因。
   */
  disabled?: boolean;
  /** 停用的原因(`disabled` 时落到拖柄 / 上移下移按钮的 `title` 与 `aria-describedby`)。 */
  disabledReason?: string;
  labels?: Partial<SortableLabels>;
  locale?: UiLocale;
  testId?: string;
}

/** 文案按值比较:宿主每次渲染给新对象,值没变就沿用上一份,控制器不换身份。 */
function useStableLabels(next: SortableLabels): SortableLabels {
  const ref = useRef(next);
  if (SORTABLE_LABEL_KEYS.some((key) => ref.current[key] !== next[key])) ref.current = next;
  return ref.current;
}

/** 建一组可排序行的控制器:停用时取消进行中的拖拽,每次提交后把焦点还给被重新插入的行。 */
export function useSortableController(options: SortableOptions, displace: MotionSpec | null): SortController {
  const { disabled = false, disabledReason, testId } = options;
  const callbacks = useRef<SortCallbacks>(options);
  callbacks.current = options;
  const [store] = useState(createSortStore);
  const labels = useStableLabels(useDefaultLabels(SORTABLE_LABEL_CATALOG, options.labels, options.locale));
  const reasonId = useId();
  const controller = useMemo(
    () => createSortController({ store, callbacks, labels, disabled, disabledReason, reasonId, testId, displace }),
    [store, labels, disabled, disabledReason, reasonId, testId, displace],
  );
  // 拖到一半停用了(开始筛选、保存中):这一下不再提交。
  useEffect(() => {
    if (disabled) controller.cancel();
  }, [controller, disabled]);
  // 每次提交后:放下 / 上移下移把行重新插入、焦点掉到 body 时,还给原来的拖柄 / 按钮。
  useLayoutEffect(() => restorePendingFocus(store));
  return controller;
}

/** 没有控制器时(行组件被单独用)订阅的空仓库。 */
const IDLE_STORE = createSortStore();

const serverNull = () => null;
const serverZero = () => 0;

/** 行的拖拽外观状态;只有状态真变了的行才重渲染。 */
export function useSortRowState(key: string | undefined): SortRowState {
  const store = useSortController()?.store ?? IDLE_STORE;
  return useSyncExternalStore(store.subscribe, () => rowStateOf(store.drag(), key), serverNull);
}

/** 行的拖拽位移(px);控制器不位移时恒为 0。 */
export function useSortRowOffset(key: string | undefined): number {
  const controller = useSortController();
  const store = controller?.store ?? IDLE_STORE;
  const displace = Boolean(controller?.displace);
  return useSyncExternalStore(store.subscribe, () => (displace ? displacementOf(store.drag(), key) : 0), serverZero);
}

/** 这一组是否正在拖(拖动中所有行带位移过渡,放下 / 取消时一起去掉)。 */
export function useSortActive(store: SortStore): boolean {
  return useSyncExternalStore(
    store.subscribe,
    () => store.drag() !== null,
    () => false,
  );
}

/** 这一行是否正被拿起(拖柄的 `aria-pressed`)。 */
export function useSortLifted(store: SortStore, key: string): boolean {
  return useSyncExternalStore(
    store.subscribe,
    () => store.drag()?.from === key,
    () => false,
  );
}

/** 这一行是否被键盘拿起(拿起期间 Esc 经 `useEscapeCapture` 归拖柄)。 */
export function useSortKeyboardLifted(store: SortStore, key: string): boolean {
  return useSyncExternalStore(
    store.subscribe,
    () => {
      const drag = store.drag();
      return drag?.from === key && drag.mode === "keyboard";
    },
    () => false,
  );
}

/** 读屏播报的当前文本。 */
export function useSortMessage(store: SortStore): string {
  return useSyncExternalStore(store.subscribe, store.message, () => "");
}
