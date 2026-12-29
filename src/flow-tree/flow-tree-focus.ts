"use client";

/**
 * FlowTreeCanvas 焦点恢复、外部选中联动与树键盘导航。
 *
 * 只记录一个 `lastFocused`(条目 id + 控件名)用于 `steps` / 折叠变更后在 layout 阶段找回焦点;
 * 所有程序化聚焦统一经 `focusInCanvas` 执行 `focus({ preventScroll: true })` + `zoom.reveal`。
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type Dispatch,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
  type SetStateAction,
} from "react";

import { isActivationKey } from "../primitives/activation-key";
import type { CanvasZoom } from "../primitives/canvas-zoom";
import type { MoveBranchRequest } from "./flow-tree-context";
import {
  ancestorBranchIds,
  canMoveBranch,
  fallbackItemId,
  hasFlowTreeItem,
  type FlowTreeNavIndex,
  type FlowTreeNavNode,
} from "./flow-tree-model";
import type { FlowTreeStep } from "./flow-tree-types";

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** 空画布「⊕」的固定归属 id,纳入同一套焦点键并在空/非空切换时交接焦点。 */
export const EMPTY_CANVAS_OWNER_ID = "__flow-tree-empty__";

/** 弹出菜单或确认弹窗属于当前交互的延伸层,焦点进入其中时不清空 `lastFocused`。 */
const TRANSIENT_OVERLAY_SELECTOR = '[role="menu"], [role="dialog"], [aria-modal="true"]';

export interface FocusedTarget {
  readonly itemId: string;
  readonly controlName: string | null;
}

/** 画布内程序化聚焦的唯一出口:绝不滚动页面或其他祖先,只让缩放视口显露目标。 */
export function focusInCanvas(element: HTMLElement, zoom: CanvasZoom): void {
  element.focus({ preventScroll: true });
  zoom.reveal(element);
}

export function findTreeItem(root: HTMLElement, itemId: string): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>("[data-item-id]")) {
    if (el.getAttribute("data-item-id") === itemId) return el;
  }
  return null;
}

/** 延迟显露时按 id 重查当前节点,若期间选区已变(`aria-selected` 不再为 `true`)则返回 `null` 取消滚动。 */
function findSelectedTreeItem(root: HTMLElement | null, itemId: string): HTMLElement | null {
  const el = root ? findTreeItem(root, itemId) : null;
  return el?.getAttribute("aria-selected") === "true" ? el : null;
}

function findItemControl(root: HTMLElement, itemId: string, controlName: string): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>("[data-control-owner]")) {
    if (el.getAttribute("data-control-owner") === itemId && el.getAttribute("data-control-name") === controlName) {
      return el;
    }
  }
  return null;
}

function focusTargetFromElement(element: HTMLElement | null): FocusedTarget | null {
  if (!element) return null;
  const control = element.closest<HTMLElement>("[data-control-owner]");
  if (control) {
    const itemId = control.getAttribute("data-control-owner");
    if (itemId) return { itemId, controlName: control.getAttribute("data-control-name") };
  }
  const itemId = element.closest<HTMLElement>("[data-item-id]")?.getAttribute("data-item-id");
  return itemId ? { itemId, controlName: null } : null;
}

function isFocusLost(active: Element | null): boolean {
  if (!active || active === document.body || active === document.documentElement) return true;
  return active.closest("[inert]") !== null;
}

function removeBranches(prev: ReadonlySet<string>, toExpand: readonly string[]): ReadonlySet<string> {
  if (!toExpand.some((id) => prev.has(id))) return prev;
  const next = new Set(prev);
  for (const id of toExpand) next.delete(id);
  return next;
}

function resolveLostFocusTarget(
  tree: HTMLElement,
  last: FocusedTarget,
  prevOrder: readonly string[],
  nextOrder: readonly string[],
): { readonly element: HTMLElement; readonly nextFocused: FocusedTarget } | null {
  const exact = last.controlName
    ? findItemControl(tree, last.itemId, last.controlName)
    : findTreeItem(tree, last.itemId);
  if (exact) return { element: exact, nextFocused: last };

  const survivingItem = last.controlName ? findTreeItem(tree, last.itemId) : null;
  if (survivingItem) {
    return { element: survivingItem, nextFocused: { itemId: last.itemId, controlName: null } };
  }

  const fallback = fallbackItemId(prevOrder, nextOrder, last.itemId);
  const fallbackEl = fallback ? findTreeItem(tree, fallback) : null;
  if (fallback && fallbackEl) {
    return { element: fallbackEl, nextFocused: { itemId: fallback, controlName: null } };
  }

  const emptyInsert = findItemControl(tree, EMPTY_CANVAS_OWNER_ID, "insert-before");
  return emptyInsert
    ? { element: emptyInsert, nextFocused: { itemId: EMPTY_CANVAS_OWNER_ID, controlName: "insert-before" } }
    : null;
}

function shouldForgetBlurred(blurred: HTMLElement, captured: FocusedTarget | null, current: FocusedTarget | null): boolean {
  if (!blurred.isConnected || current !== captured) return false;
  const active = document.activeElement;
  if (active === blurred) return false;
  return !active?.closest(TRANSIENT_OVERLAY_SELECTOR);
}

function restoreLostFocus(
  tree: HTMLElement | null,
  last: FocusedTarget | null,
  prevOrder: readonly string[],
  nextOrder: readonly string[],
): { readonly element: HTMLElement; readonly nextFocused: FocusedTarget } | null | "keep" {
  if (!last || !tree) return "keep";
  const active = document.activeElement;
  if (active && tree.contains(active)) return "keep";
  if (!isFocusLost(active)) return active?.closest(TRANSIENT_OVERLAY_SELECTOR) ? "keep" : null;
  return resolveLostFocusTarget(tree, last, prevOrder, nextOrder);
}

export interface FlowTreeFocusArgs {
  readonly treeRef: RefObject<HTMLElement | null>;
  readonly steps: readonly FlowTreeStep[];
  readonly nav: FlowTreeNavIndex;
  readonly selectedId: string | null;
  readonly editable: boolean;
  readonly zoom: CanvasZoom;
  readonly setActiveId: Dispatch<SetStateAction<string | null>>;
  readonly setCollapsedIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
}

export interface FlowTreeFocusHandlers {
  readonly onFocusCapture: (event: FocusEvent<HTMLElement>) => void;
  readonly onBlurCapture: (event: FocusEvent<HTMLElement>) => void;
  readonly clearLastFocused: () => void;
}

/** 跟踪画布内最后一次聚焦目标,在 `steps` / 折叠 / 可编辑态变化导致焦点丢失时同步归位,并响应外部 `selectedId`。 */
export function useFlowTreeFocus(args: FlowTreeFocusArgs): FlowTreeFocusHandlers {
  const { treeRef, steps, nav, selectedId, editable, zoom, setActiveId, setCollapsedIds } = args;
  const lastFocusedRef = useRef<FocusedTarget | null>(null);
  const prevOrderRef = useRef<readonly string[]>(nav.order);
  const handledSelectedRef = useRef<string | null>(null);
  const zoomRef = useRef(zoom);

  useIsomorphicLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const onFocusCapture = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const target = focusTargetFromElement(event.target as HTMLElement | null);
      if (!target) return;
      lastFocusedRef.current = target;
      setActiveId((prev) => (prev === target.itemId ? prev : target.itemId));
    },
    [setActiveId],
  );

  const onBlurCapture = useCallback(
    (event: FocusEvent<HTMLElement>) => {
      const next = event.relatedTarget as HTMLElement | null;
      const tree = treeRef.current;
      if (next) {
        if (tree && !tree.contains(next) && !next.closest(TRANSIENT_OVERLAY_SELECTOR)) {
          lastFocusedRef.current = null;
        }
        return;
      }
      const blurred = event.target as HTMLElement | null;
      if (!blurred) return;
      const captured = lastFocusedRef.current;
      queueMicrotask(() => {
        if (shouldForgetBlurred(blurred, captured, lastFocusedRef.current)) {
          lastFocusedRef.current = null;
        }
      });
    },
    [treeRef],
  );

  const clearLastFocused = useCallback(() => {
    lastFocusedRef.current = null;
  }, []);

  // 仅在 `steps`、折叠集合或 `editable` 变化导致结构/编辑控件变动时恢复丢失的焦点(缩放变化不触发)。
  useIsomorphicLayoutEffect(() => {
    const prevOrder = prevOrderRef.current;
    prevOrderRef.current = nav.order;
    const restored = restoreLostFocus(treeRef.current, lastFocusedRef.current, prevOrder, nav.order);
    if (restored === "keep") return;
    if (!restored) {
      lastFocusedRef.current = null;
      return;
    }
    lastFocusedRef.current = restored.nextFocused;
    setActiveId(restored.nextFocused.itemId);
    focusInCanvas(restored.element, zoomRef.current);
  }, [steps, nav.order, editable, treeRef, setActiveId]);

  // 外部 `selectedId` 仅当对应项已存在于 `steps` 中时才视为已处理:展开外层分支、激活并在入 DOM 后显露。
  useIsomorphicLayoutEffect(() => {
    if (!selectedId || !hasFlowTreeItem(steps, selectedId)) {
      handledSelectedRef.current = null;
      return;
    }
    if (selectedId === handledSelectedRef.current) return;
    const ancestors = ancestorBranchIds(steps, selectedId);
    if (ancestors.length > 0) setCollapsedIds((prev) => removeBranches(prev, ancestors));
    setActiveId(selectedId);
    const element = treeRef.current ? findTreeItem(treeRef.current, selectedId) : null;
    if (!element) return;
    handledSelectedRef.current = selectedId;
    zoomRef.current.reveal(() => findSelectedTreeItem(treeRef.current, selectedId));
  }, [selectedId, steps, nav.order, treeRef, setCollapsedIds, setActiveId]);

  return { onFocusCapture, onBlurCapture, clearLastFocused };
}

export interface FlowTreeKeyboardArgs {
  readonly treeRef: RefObject<HTMLElement | null>;
  readonly nav: FlowTreeNavIndex;
  readonly editable: boolean;
  readonly zoom: CanvasZoom;
  readonly setActiveId: Dispatch<SetStateAction<string | null>>;
  readonly onSelect: ((id: string | null) => void) | undefined;
  readonly onRemove: ((id: string) => void) | undefined;
  readonly onMoveBranch: ((req: MoveBranchRequest) => void) | undefined;
}

function handleAltMove(
  event: KeyboardEvent<HTMLElement>,
  node: FlowTreeNavNode,
  args: FlowTreeKeyboardArgs,
): boolean {
  if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return false;
  if (!args.editable || !args.onMoveBranch || node.kind !== "branch" || !node.forkBranches) return true;
  event.preventDefault();
  const delta: -1 | 1 = event.key === "ArrowLeft" ? -1 : 1;
  if (!canMoveBranch(node.forkBranches, node.branchIndex, delta)) return true;
  args.onMoveBranch({
    branchId: node.id,
    branches: node.forkBranches,
    index: node.branchIndex,
    ordered: node.forkOrdered,
    delta,
  });
  return true;
}

function resolveArrowTarget(key: string, node: FlowTreeNavNode, order: readonly string[]): string | null | undefined {
  const map: Record<string, string | null> = {
    ArrowDown: node.nextId,
    ArrowUp: node.prevId,
    ArrowLeft: node.leftBranchId,
    ArrowRight: node.rightBranchId,
    Home: order[0] ?? null,
    End: order[order.length - 1] ?? null,
  };
  return key in map ? map[key] : undefined;
}

function handleNavKey(
  event: KeyboardEvent<HTMLElement>,
  tree: HTMLElement,
  node: FlowTreeNavNode,
  args: FlowTreeKeyboardArgs,
): boolean {
  const navTarget = resolveArrowTarget(event.key, node, args.nav.order);
  if (navTarget === undefined) return false;
  event.preventDefault();
  if (!navTarget) return true;
  args.setActiveId(navTarget);
  const nextEl = findTreeItem(tree, navTarget);
  if (nextEl) focusInCanvas(nextEl, args.zoom);
  return true;
}

function handleActionKey(
  event: KeyboardEvent<HTMLElement>,
  node: FlowTreeNavNode,
  args: FlowTreeKeyboardArgs,
): void {
  if (isActivationKey(event.key)) {
    event.preventDefault();
    args.onSelect?.(node.id);
    return;
  }
  const isDelete = event.key === "Delete" || event.key === "Backspace";
  if (isDelete && args.editable && args.onRemove && !node.pinned) {
    event.preventDefault();
    args.onRemove(node.id);
  }
}

function handleTreeItemKey(
  event: KeyboardEvent<HTMLElement>,
  tree: HTMLElement,
  node: FlowTreeNavNode,
  args: FlowTreeKeyboardArgs,
): void {
  if (handleAltMove(event, node, args)) return;
  if (handleNavKey(event, tree, node, args)) return;
  handleActionKey(event, node, args);
}

/** 树容器键盘处理:仅当事件目标本身是 treeitem 元素时响应,不劫持菜单、控件或内部子元素按键。 */
export function useFlowTreeKeyboard(args: FlowTreeKeyboardArgs): (event: KeyboardEvent<HTMLElement>) => void {
  const { treeRef, nav } = args;

  return useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (event.defaultPrevented) return;
      const tree = treeRef.current;
      const target = event.target as HTMLElement | null;
      if (!tree || !target || target.getAttribute("role") !== "treeitem") return;
      const itemId = target.getAttribute("data-item-id");
      const node = itemId ? nav.nodes.get(itemId) : undefined;
      if (node) handleTreeItemKey(event, tree, node, args);
    },
    [args, nav, treeRef],
  );
}
