"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

import { useMotion, type MotionProp, type MotionSpec } from "../motion-policy";
import {
  EMPTY_LAYOUT,
  measurePanel,
  readMainBounds,
  readSession,
  releaseCapture,
  sameLayout,
  startsOnControl,
  useDragSideEffects,
  useObservedLayout,
  writeSession,
  type PanelLayout,
} from "./viewport-panel-dom";
import { useElementSize } from "./use-element-size";
import { DEFAULT_DOCK, clampPoint, nudgeDock, parseDock, pointOf, sameDock, serializeDock, snapTo, type Dock, type PanelBoundsInput, type Point, type Size } from "./viewport-panel-model";

export interface ViewportPanelOptions {
  /** 面板根元素(`position: fixed`,挂在 `body` 下);hook 只读它的尺寸。 */
  panelRef: RefObject<HTMLElement | null>;
  /** 会话存档键:同一个键的面板在整个会话里记住停靠。 */
  storageKey: string;
  /** 量可用区域的输入;缺省 `readMainBounds`(视口 ∩ 外壳 `<main>` 可视带)。每次测量都调用。 */
  getBounds?: () => PanelBoundsInput;
  /** 额外盯尺寸的节点(吸顶页眉、内容栏):它们变了就重量。每次测量前重查。 */
  observe?: () => readonly (Element | null)[];
  /** 没存过(或存档坏了)时的停靠;缺省右下 `DEFAULT_DOCK`。 */
  defaultDock?: Dock;
  /** 松手吸边 / 键盘换边的过渡;跟随 `MotionPolicy`(navigation 档),减少动效时直接落位。 */
  motion?: MotionProp;
}

export interface ViewportPanelHandleProps {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  onLostPointerCapture: (event: ReactPointerEvent<HTMLElement>) => void;
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
}

export interface ViewportPanelState {
  /** 面板根的 `left` / `top` / `maxHeight` + 停靠过渡;量到之前 `visibility: hidden`。 */
  style: CSSProperties;
  dragging: boolean;
  /** 当前停靠:`dock.x` 是贴哪条边(left / right),`dock.y === "bottom"` 为贴底。拖动中仍是松手前的停靠。 */
  dock: Dock;
  /** 面板外框尺寸(边框盒,px);量到之前为 0×0。宿主据此在主区给面板留位(如贴底时底部垫高 `height + PANEL_EDGE_GAP`)。 */
  size: Size;
  /** 铺到拖柄上;拖柄自己给 `touch-action: none`(`touch-none`)。 */
  handleProps: ViewportPanelHandleProps;
}

const NO_TARGETS = (): readonly (Element | null)[] => [];

function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

const useIsomorphicLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * ref 当前指向的元素(存进 state):面板经 Portal 渲染,水合时会晚一帧挂上,宿主也可能换掉节点;
 * 每次提交后对一下,变了才更新,`useElementSize` 随之重新观察。
 */
function useCurrentElement(ref: RefObject<HTMLElement | null>): HTMLElement | null {
  const [element, setElement] = useState<HTMLElement | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (ref.current !== element) setElement(ref.current);
  });
  return element;
}

/** 停靠 + 会话存档 + 「正在吸边」的过渡窗口(只给手势;重新测量一律直接落位,不当着眼前飘)。 */
function useDock(storageKey: string, fallback: Dock, settleMs: number) {
  const [dock, setDock] = useState<Dock>(() => parseDock(readSession(storageKey)) ?? fallback);
  const [settling, setSettling] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const commit = useCallback(
    (next: Dock) => {
      setDock((prev) => (sameDock(prev, next) ? prev : next));
      writeSession(storageKey, serializeDock(next));
      window.clearTimeout(timer.current);
      if (settleMs <= 0) return;
      setSettling(true);
      timer.current = window.setTimeout(() => setSettling(false), settleMs);
    },
    [settleMs, storageKey],
  );
  return { dock, settling, commit };
}

function usePanelLayout(options: ViewportPanelOptions, size: Size): PanelLayout | null {
  const [layout, setLayout] = useState<PanelLayout | null>(null);
  const getBounds = useLatest(options.getBounds ?? readMainBounds);
  const observe = useLatest(options.observe ?? NO_TARGETS);
  // 面板尺寸放进 ref:measure 保持稳定,useObservedLayout 的观察与监听不随尺寸变化拆了重建。
  const sizeRef = useRef(size);
  const measure = useCallback(() => {
    const next = measurePanel(sizeRef.current, getBounds.current);
    if (next) setLayout((current) => (sameLayout(current, next) ? current : next));
  }, [getBounds]);
  // 尺寸变了在提交时直接重量一次(绘制前落位)。
  useIsomorphicLayoutEffect(() => {
    sizeRef.current = size;
    measure();
  }, [size, measure]);
  const targets = useCallback(() => [document.querySelector("main"), ...observe.current()], [observe]);
  useObservedLayout(measure, targets);
  return layout;
}

interface DragInput {
  panelRef: RefObject<HTMLElement | null>;
  layout: PanelLayout;
  dock: Dock;
  commit: (dock: Dock) => void;
}

function useGrab(panelRef: RefObject<HTMLElement | null>, layout: PanelLayout, commit: (dock: Dock) => void) {
  const [drag, setDrag] = useState<Point | null>(null);
  const grab = useRef<Point | null>(null);
  const point = useRef<Point | null>(null);
  const start = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const panel = panelRef.current;
      if (!panel || event.button !== 0 || startsOnControl(event)) return;
      const rect = panel.getBoundingClientRect();
      grab.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      point.current = { x: rect.left, y: rect.top };
      setDrag(point.current);
      event.currentTarget.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    },
    [panelRef],
  );
  const move = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const origin = grab.current;
      if (!origin) return;
      point.current = clampPoint({ x: event.clientX - origin.x, y: event.clientY - origin.y }, layout.size, layout.bounds);
      setDrag(point.current);
    },
    [layout],
  );
  /** 收尾只有这一条路:抬起 / 取消 / 丢掉捕获 / 窗口兜底都走它,重复调用无害。 */
  const finish = useCallback(() => {
    if (!grab.current) return;
    grab.current = null;
    const last = point.current;
    point.current = null;
    setDrag(null);
    if (last) commit(snapTo(last, layout.size, layout.bounds));
  }, [commit, layout]);
  return { drag, start, move, finish };
}

function usePanelDrag({ panelRef, layout, dock, commit }: DragInput): { drag: Point | null; handleProps: ViewportPanelHandleProps } {
  const { drag, start, move, finish } = useGrab(panelRef, layout, commit);
  const end = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      releaseCapture(event);
      finish();
    },
    [finish],
  );
  useDragSideEffects(drag !== null, finish);
  const key = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (event.target !== event.currentTarget) return;
      const next = nudgeDock(dock, event.key, pointOf(dock, layout.size, layout.bounds), layout.size, layout.bounds);
      if (!next) return;
      event.preventDefault();
      commit(next);
    },
    [commit, dock, layout],
  );
  const handleProps = useMemo<ViewportPanelHandleProps>(
    () => ({ onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end, onKeyDown: key }),
    [end, key, move, start],
  );
  return { drag, handleProps };
}

function transitionOf(spec: MotionSpec | null): string {
  if (!spec) return "none";
  const ms = Math.round(spec.duration * 1000);
  const ease = `cubic-bezier(${spec.ease.join(",")})`;
  return `left ${ms}ms ${ease}, top ${ms}ms ${ease}`;
}

/**
 * 视口内拖动面板的手势与重排:指针拖动(每帧夹在可用区域内)、松手吸到左 / 右边并在近底时贴底、
 * 拖柄上方向键微调(←/→ 换边,↑/↓ 24px)、按 `storageKey` 存会话。
 *
 * 状态是「停靠」不是坐标:视口、面板高度、主区尺寸变了都由停靠重算落点。
 * 面板尺寸由 `useElementSize`(边框盒)跟踪;`<main>` 与 `observe` 给的节点变化、resize、捕获阶段 scroll 触发重量边界。
 * 返回的 `dock` / `size` 给宿主在主区留位用。
 * 量到尺寸之前 `visibility: hidden`(不在左上角闪一下)。
 */
export function useViewportPanel(options: ViewportPanelOptions): ViewportPanelState {
  const { panelRef, storageKey, defaultDock = DEFAULT_DOCK, motion } = options;
  const spec = useMotion("navigation", motion);
  const { dock, settling, commit } = useDock(storageKey, defaultDock, spec ? spec.duration * 1000 : 0);
  const measured = useElementSize(useCurrentElement(panelRef), { box: "border" });
  const size = useMemo<Size>(() => ({ width: measured.width, height: measured.height }), [measured.width, measured.height]);
  const layout = usePanelLayout(options, size);
  const current = layout ?? EMPTY_LAYOUT;
  const { drag, handleProps } = usePanelDrag({ panelRef, layout: current, dock, commit });
  const point = drag ?? pointOf(dock, current.size, current.bounds);
  const band = current.bounds.bottom - current.bounds.top;
  const style = useMemo<CSSProperties>(
    () => ({
      left: point.x,
      top: point.y,
      maxHeight: layout ? Math.max(0, band) : undefined,
      visibility: layout ? undefined : "hidden",
      transition: drag || !settling ? "none" : transitionOf(spec),
    }),
    [band, drag, layout, point.x, point.y, settling, spec],
  );
  return { style, dragging: drag !== null, dock, size, handleProps };
}
