"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

import { computeAnchoredPosition, type AnchoredPosition, type PopoverPlacement } from "./anchored-position";
import { useEscapeCapture } from "./escape-capture";

export type ElementRef = RefObject<HTMLElement | null>;

export interface AnchoredPositionOptions {
  readonly open: boolean;
  readonly anchorRef: ElementRef;
  readonly panelRef: ElementRef;
  readonly placement?: PopoverPlacement;
  readonly offset?: number;
  readonly padding?: number;
}

function viewportSize(): { width: number; height: number } {
  return {
    width: window.innerWidth || document.documentElement.clientWidth,
    height: window.innerHeight || document.documentElement.clientHeight,
  };
}

function samePosition(a: AnchoredPosition | null, b: AnchoredPosition): boolean {
  if (a === null) return false;
  return a.top === b.top && a.left === b.left && a.placement === b.placement && a.maxHeight === b.maxHeight && a.anchorHidden === b.anchorHidden;
}

/** 观察锚点与浮层尺寸变化(无 ResizeObserver 时只靠滚动 / 缩放)。 */
function observeSizes(targets: ReadonlyArray<HTMLElement | null>, onChange: () => void): () => void {
  if (typeof ResizeObserver === "undefined") return () => undefined;
  const observer = new ResizeObserver(onChange);
  for (const target of targets) if (target) observer.observe(target);
  return () => observer.disconnect();
}

/**
 * 开着时跟住锚点:任一层滚动(捕获阶段)、窗口缩放、尺寸变化都重算。
 * 首帧返回 null —— 调用方先隐藏浮层量尺寸,免得闪在左上角。
 */
export function useAnchoredPosition(options: AnchoredPositionOptions): AnchoredPosition | null {
  const { open, anchorRef, panelRef, placement, offset, padding } = options;
  const [position, setPosition] = useState<AnchoredPosition | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    function place() {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const panel = panelRef.current;
      const next = computeAnchoredPosition({
        anchor: anchor.getBoundingClientRect(),
        // 高度取 scrollHeight:限高后 offsetHeight 会变小,用它判断翻转会来回跳。
        panel: { width: panel?.offsetWidth ?? 0, height: panel?.scrollHeight ?? 0 },
        viewport: viewportSize(),
        placement,
        offset,
        padding,
      });
      setPosition((current) => (samePosition(current, next) ? current : next));
    }
    place();
    // 滚动 / 缩放事件很密:passive + 每帧最多算一次(rAF 合并);关闭 / 卸载时取消未执行的那一帧。
    let frame = 0;
    const schedulePlace = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };
    const listener = { passive: true } as const;
    window.addEventListener("resize", schedulePlace, listener);
    window.addEventListener("scroll", schedulePlace, { ...listener, capture: true });
    const stopObserving = observeSizes([anchorRef.current, panelRef.current], place);
    return () => {
      window.removeEventListener("resize", schedulePlace);
      window.removeEventListener("scroll", schedulePlace, true);
      if (frame !== 0) cancelAnimationFrame(frame);
      stopObserving();
    };
  }, [open, anchorRef, panelRef, placement, offset, padding]);

  return position;
}

/** `anchor-hidden` = 锚点已完全滚出视口。 */
export type DismissReason = "escape" | "outside" | "anchor-hidden";

export interface DismissOptions {
  readonly open: boolean;
  /** 视为「里面」的节点:锚点 + 浮层(浮层在 body 上,不是锚点后代,要分别判断)。 */
  readonly insideRefs: readonly ElementRef[];
  readonly onDismiss?: (reason: DismissReason) => void;
}

/** 点外面 / Esc 关闭(Esc 走全库层栈);没给 onDismiss 时不入栈。 */
export function useDismiss({ open, insideRefs, onDismiss }: DismissOptions): void {
  const latest = useRef(onDismiss);
  const refs = useRef(insideRefs);
  // 每次提交后同步最新回调与节点表,监听本身只随 open 增删。
  useLayoutEffect(() => {
    latest.current = onDismiss;
    refs.current = insideRefs;
  });

  useEscapeCapture(open && onDismiss !== undefined, () => latest.current?.("escape"));

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && refs.current.some((ref) => ref.current?.contains(target))) return;
      latest.current?.("outside");
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);
}

/** 打开期间最后一次交互是否指针(决定还焦点画不画焦点环)。 */
function usePointerModality(open: boolean): RefObject<boolean> {
  const pointer = useRef(false);
  useEffect(() => {
    if (!open) return undefined;
    pointer.current = false;
    const onInput = (event: Event) => {
      pointer.current = event.type === "pointerdown";
    };
    document.addEventListener("pointerdown", onInput, true);
    document.addEventListener("keydown", onInput, true);
    return () => {
      document.removeEventListener("pointerdown", onInput, true);
      document.removeEventListener("keydown", onInput, true);
    };
  }, [open]);
  return pointer;
}

/**
 * 关闭后焦点「无处可去」(落到 body 或仍在浮层内)时同步还给锚点,随后打开的模态层据此记下还焦点处;
 * 用户已点到别处时不抢。指针关闭时 `focusVisible: false`。
 */
export function useFocusReturn(open: boolean, anchorRef: ElementRef, panelRef: ElementRef): void {
  const wasOpen = useRef(false);
  const pointer = usePointerModality(open);
  useLayoutEffect(() => {
    if (open) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const active = document.activeElement;
    const lost = active === null || active === document.body || Boolean(panelRef.current?.contains(active));
    const anchor = anchorRef.current;
    // preventScroll:锚点滚出视口时不回滚页面;focusVisible 未进 TS DOM 类型。
    if (lost && anchor) anchor.focus({ preventScroll: true, ...(pointer.current ? { focusVisible: false } : {}) } as FocusOptions);
  }, [open, anchorRef, panelRef, pointer]);
}

/** 锚点完全滚出视口时关闭。 */
export function useAnchorHiddenDismiss(position: AnchoredPosition | null, onDismiss?: (reason: DismissReason) => void): void {
  const anchorHidden = position?.anchorHidden === true;
  useEffect(() => {
    if (anchorHidden) onDismiss?.("anchor-hidden");
  }, [anchorHidden, onDismiss]);
}
