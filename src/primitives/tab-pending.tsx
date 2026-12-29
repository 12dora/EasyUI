"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";

import { NAV_PROGRESS_DELAY_MS } from "../shell/NavigationProgress";
import { NAV_INTENT_TIMEOUT_MS } from "../shell/nav-intent";
import { leaveConfirmDuring, type ClickSelection } from "./leave-confirm-signal";

/**
 * 页签的「已点、未落地」选择。
 *
 * 宿主的 `activeKey` / `value` 常常要等一次异步提交(App Router 的查询串导航、远端保存)才变;
 * 页签条先把用户点的那一项画成选中(选中样式、aria-selected、roving tabindex、指示条滑过去),
 * 同一 `idBase` 的面板(`TabPanel` / `TabSwitchPanel`)据此标记 `aria-busy` 并显示顶边进度条。
 * 宿主的选中值一变(不论变成哪一项)或超时 `NAV_INTENT_TIMEOUT_MS` 仍未变,待定项即作废 —— 被宿主拒绝的选择会弹回。
 * 宿主回调里发起的离开确认(未保存守卫)被「留下」时不进入待定;回调返回 `false` 同样不进入。
 * 待定期间面板改用所选页签的 id / `aria-labelledby`(选中页签的 `aria-controls` 始终指向一个可见的面板),
 * 旧内容保留可见但 `inert`(不可操作),稍后调暗。
 *
 * 条与面板是兄弟组件,经模块级小仓库按 `idBase` 共享;服务端快照恒为空,SSR 不渲染待定态。
 */

interface PendingEntry {
  readonly key: string;
  /** 发起时宿主的值:面板只在仍显示这一项时才算待定。 */
  readonly from: string;
  /** 每次登记递增:同一项再次进入待定时重新计算显形延迟。 */
  readonly seq: number;
}

const entries = new Map<string, PendingEntry>();
const listeners = new Set<() => void>();
let sequence = 0;

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(idBase: string, entry: PendingEntry) {
  entries.set(idBase, entry);
  emit();
}

/** 只撤自己登记的那一条(同一 idBase 期间被别的条覆盖时不动)。 */
function retract(idBase: string, entry: PendingEntry) {
  if (entries.get(idBase) !== entry) return;
  entries.delete(idBase);
  emit();
}

const serverSnapshot = (): PendingEntry | null => null;

/** 某个 `idBase` 当前的待定页签;没有时为 null。 */
function usePendingEntry(idBase: string | undefined): PendingEntry | null {
  const snapshot = useCallback(() => (idBase === undefined ? null : entries.get(idBase) ?? null), [idBase]);
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

function isThenable(value: unknown): value is Promise<unknown> {
  return typeof value === "object" && value !== null && typeof (value as { then?: unknown }).then === "function";
}

/**
 * 条侧:乐观选中项。宿主值变化在渲染期同步清掉待定项(宿主同步改 state 时同一次渲染就落定,不闪);
 * 给了 `idBase` 时把待定项(连同发起时宿主的值)登记给同名面板。
 */
function useOptimisticKey<K extends string>(committed: K, idBase: string | undefined) {
  const [pending, setPending] = useState<PendingEntry | null>(null);
  const [seen, setSeen] = useState(committed);
  const committedRef = useRef(committed);
  if (seen !== committed) {
    setSeen(committed);
    if (pending !== null) setPending(null);
  }
  useLayoutEffect(() => {
    committedRef.current = committed;
  });
  useEffect(() => {
    if (pending === null) return undefined;
    const timer = setTimeout(() => setPending(null), NAV_INTENT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pending]);
  useEffect(() => {
    if (pending === null || idBase === undefined) return undefined;
    publish(idBase, pending);
    return () => retract(idBase, pending);
  }, [idBase, pending]);
  /** 进入待定,返回这次激活的序号(撤销时按序号,不误撤同一页签更新的一次激活)。 */
  const choose = useCallback((key: K): number => {
    const from = committedRef.current;
    sequence += 1;
    setPending(key === from ? null : { key, from, seq: sequence });
    return sequence;
  }, []);
  const cancel = useCallback((seq: number) => setPending((current) => (current?.seq === seq ? null : current)), []);
  return { shown: (pending?.key as K | undefined) ?? committed, choose, cancel };
}

/** 异步回调 resolve `false` 或 reject 时撤销待定;reject 的错误照常抛出(未处理的拒绝仍会上报)。 */
function watchResult(result: unknown, undo: () => void) {
  if (!isThenable(result)) return;
  void result.then(
    (value) => {
      if (value === false) undo();
    },
    (error: unknown) => {
      undo();
      throw error;
    },
  );
}

export interface IntentSelect<K extends string> {
  /** 画成选中的项:待定项优先,否则宿主的值。 */
  readonly shown: K;
  /**
   * 用户选了 `key`:先回调宿主,再按结果决定是否画成待定。`selection`(缺省 `true`)是这次激活本身的许可:
   * `false`(新开标签页的链接点击)只回调;`Promise`(被站内链接守卫截下的那次点击的总结果)resolve `true` 才画。
   */
  readonly select: (key: K, selection?: ClickSelection) => void;
}

/** 所有许可都 resolve `true` 才执行 `activate`;没有许可时立即执行。 */
function whenAllowed(gates: ReadonlyArray<Promise<boolean>>, activate: () => void) {
  if (gates.length === 0) {
    activate();
    return;
  }
  void Promise.all(gates).then((answers) => {
    if (answers.every(Boolean)) activate();
  });
}

/**
 * 选择 → 宿主回调 → 乐观选中:
 * - 这次点击被站内链接守卫截下(`selection` 是守卫对这次点击的总结果),或回调期间发起了离开确认
 *   (未保存守卫 `confirmLeave`):等结果,都「离开」才进入待定,「留下」不变;
 *   只认这次交互自己的询问,别处在途的询问(后退、程序化的保存并离开)与键盘选择无关;
 * - 回调返回 `false`:不进入待定;返回 Promise:resolve `false` 或 reject 时撤销这一次激活的待定
 *   (经确认「离开」后同样照回调的结果撤销);
 * - 其余立即进入待定,宿主值变化或超时后让位。
 * 回调的返回值按 `unknown` 读(宿主回调的类型不受限制),只认 `false` 与 Promise。
 */
export function useIntentSelect<K extends string>(committed: K, idBase: string | undefined, notify: (key: K) => unknown): IntentSelect<K> {
  const { shown, choose, cancel } = useOptimisticKey(committed, idBase);
  const select = useCallback(
    (key: K, selection: ClickSelection = true) => {
      const { result, confirmation } = leaveConfirmDuring(() => notify(key));
      if (selection === false || result === false) return;
      const gates = [selection, confirmation].filter((gate): gate is Promise<boolean> => typeof gate === "object" && gate !== null);
      whenAllowed(gates, () => {
        const seq = choose(key);
        watchResult(result, () => cancel(seq));
      });
    },
    [notify, choose, cancel],
  );
  return { shown, select };
}

export interface PanelPending {
  /** 待定项(面板此刻应当代表的页签);没有时为 null。 */
  readonly key: string | null;
  /** 有待定项:面板 `aria-busy`。 */
  readonly busy: boolean;
  /** 待定持续超过 `NAV_PROGRESS_DELAY_MS` 才显形(秒切不闪)。 */
  readonly visible: boolean;
}

/**
 * 面板侧:`activeKey` 是面板当前显示的(宿主已提交的)页签。只认「从本面板此刻的值出发」的待定项:
 * 宿主已经提交到别的页签时,同一次渲染里就不再显示上一次的待定态(不等撤销登记的副作用)。
 */
function liveEntry(entry: PendingEntry | null, activeKey: string, enabled: boolean): PendingEntry | null {
  if (!enabled || entry === null) return null;
  return entry.from === activeKey && entry.key !== activeKey ? entry : null;
}

export function usePanelPending(idBase: string, activeKey: string, enabled = true): PanelPending {
  const live = liveEntry(usePendingEntry(idBase), activeKey, enabled);
  const [shownSeq, setShownSeq] = useState<number | null>(null);
  const seq = live?.seq ?? null;
  useEffect(() => {
    if (seq === null) return undefined;
    const timer = setTimeout(() => setShownSeq(seq), NAV_PROGRESS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [seq]);
  const key = live?.key ?? null;
  const visible = seq !== null && shownSeq === seq;
  return useMemo(() => ({ key, busy: key !== null, visible }), [key, visible]);
}

const BAR_PART = "tab-pending-bar";

/** 把面板的直接子元素(进度条与宿主自己已设 `inert` 的除外)标成 `inert`,记进 `marked` 以便撤销。 */
function markChildren(node: Element, marked: Set<Element>) {
  for (const child of Array.from(node.children)) {
    if (marked.has(child) || child.getAttribute("data-part") === BAR_PART || child.hasAttribute("inert")) continue;
    child.setAttribute("inert", "");
    marked.add(child);
  }
}

/**
 * 待定期间面板里保留的旧内容不可操作:面板的直接子元素(进度条除外)加 `inert`(键盘、指针、读屏都碰不到),待定结束撤掉。
 * 不包一层容器:面板的直接子元素选择器(`ui-stack` 的 `> * + *`、`space-y-*`、flex / gap)照常生效,子树不重挂。
 * 待定期间子组件自己的状态更新新挂上 / 替换的直接子元素,由 `MutationObserver`(只看直接子元素)补标;
 * 更深层的变化本来就在已 `inert` 的祖先之内。
 */
export function useRetainedContentInert(panel: RefObject<HTMLElement | null>, busy: boolean) {
  useLayoutEffect(() => {
    const node = panel.current;
    if (!busy || !node) return undefined;
    const marked = new Set<Element>();
    markChildren(node, marked);
    const observer = typeof MutationObserver === "function" ? new MutationObserver(() => markChildren(node, marked)) : null;
    observer?.observe(node, { childList: true });
    return () => {
      observer?.disconnect();
      for (const child of marked) child.removeAttribute("inert");
    };
  }, [panel, busy]);
}

/** 面板显形待定时附加的类:进度条的定位容器 + 旧内容调暗(进度条本身除外)。 */
const PENDING_PANEL_CLASS = "relative [&>:not([data-part=tab-pending-bar])]:opacity-60";

/** 面板的待定属性;`visible` 之前只有 `aria-busy`,不改外观。 */
export function pendingPanelAttributes(pending: PanelPending): { "aria-busy"?: true; "data-pending"?: "true" } {
  if (!pending.busy) return {};
  return pending.visible ? { "aria-busy": true, "data-pending": "true" } : { "aria-busy": true };
}

export function pendingPanelClass(pending: PanelPending, className: string | undefined): string | undefined {
  if (!pending.visible) return className;
  return className ? `${PENDING_PANEL_CLASS} ${className}` : PENDING_PANEL_CLASS;
}

/** 顶边 2px 进度条(与 NavigationProgress / 列表刷新同一外观);读屏状态由面板的 `aria-busy` 表达。 */
export function TabPendingBar({ pending, testId }: { pending: PanelPending; testId: string | undefined }) {
  if (!pending.visible) return null;
  return (
    <span
      className="easy-nav-progress-grow pointer-events-none absolute inset-x-0 top-0 z-[3] block h-0.5"
      aria-hidden="true"
      data-part={BAR_PART}
      data-test-id={testId ? `${testId}-pending` : undefined}
    />
  );
}
