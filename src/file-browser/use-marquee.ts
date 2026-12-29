"use client";

/**
 * Rubber-band (marquee) selection for mouse / pen on the FileBrowser body, both views.
 *
 * - Starts on empty space or on an item's blank area (not on its glyph or name, Finder parity), becomes active
 *   after 4px; a press that never moves stays a normal click.
 * - Item rects are read once when the drag activates, in content coordinates (scroll included), so moves do no
 *   layout reads; moves are coalesced to one hit test per animation frame.
 * - Near the top / bottom edge the body auto-scrolls while the button is held; the band follows the content.
 * - With Shift / Cmd / Ctrl held the band adds to the selection that existed when the drag started.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";

import { unique } from "./file-browser-model";

export interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

export interface ItemBox extends MarqueeRect {
  key: string;
}

interface DragState {
  origin: Point;
  pointerId: number;
  base: readonly string[];
  active: boolean;
  /** Last pointer position in client coordinates (re-mapped every frame because the body may scroll). */
  client: { x: number; y: number };
  boxes: ItemBox[];
  frame: number | null;
  lastKeys: string;
}

export interface MarqueeOptions {
  bodyRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  currentKeys: () => readonly string[];
  onSelect: (keys: string[]) => void;
  /** Item boxes from layout math (windowed views, where most items are not mounted); null = measure the DOM. */
  geometry?: RefObject<(() => ItemBox[]) | null>;
}

export interface Marquee {
  rect: MarqueeRect | null;
  /** True right after a drag ended: the following click (on the body or an item) must be swallowed. */
  consumeClick: () => boolean;
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
  };
}

const THRESHOLD = 4;
/** Auto-scroll zone height and the maximum scroll step per frame (px). */
export const MARQUEE_EDGE = 24;
const MAX_SCROLL_STEP = 16;

/** Content coordinates (scroll included) of a client point inside the scroll body. */
function toContent(body: HTMLElement, clientX: number, clientY: number): Point {
  const box = body.getBoundingClientRect();
  return { x: clientX - box.left + body.scrollLeft, y: clientY - box.top + body.scrollTop };
}

function bandOf(start: Point, end: Point): MarqueeRect {
  return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y) };
}

function intersects(a: MarqueeRect, b: MarqueeRect): boolean {
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}

/** One layout pass: every item's box in content coordinates. */
export function measureItems(body: HTMLElement): ItemBox[] {
  const boxes: ItemBox[] = [];
  for (const item of body.querySelectorAll<HTMLElement>("[data-file-key]")) {
    const box = item.getBoundingClientRect();
    const origin = toContent(body, box.left, box.top);
    boxes.push({ key: item.dataset.fileKey ?? "", left: origin.x, top: origin.y, width: box.width, height: box.height });
  }
  return boxes;
}

export function hitKeys(boxes: readonly ItemBox[], band: MarqueeRect): string[] {
  return boxes.filter((box) => intersects(band, box)).map((box) => box.key);
}

/** Scroll step for a pointer near the body's top / bottom edge (negative = up), 0 elsewhere. */
export function edgeScrollStep(clientY: number, top: number, bottom: number): number {
  if (clientY < top + MARQUEE_EDGE) return -Math.ceil(((top + MARQUEE_EDGE - clientY) / MARQUEE_EDGE) * MAX_SCROLL_STEP);
  if (clientY > bottom - MARQUEE_EDGE) return Math.ceil(((clientY - bottom + MARQUEE_EDGE) / MARQUEE_EDGE) * MAX_SCROLL_STEP);
  return 0;
}

const BLOCKING = "button,input,a,[data-file-no-marquee],[data-part=file-name],[data-file-key] svg";

function startsOnBlank(event: ReactPointerEvent<HTMLElement>): boolean {
  if (event.button !== 0 || event.pointerType === "touch") return false;
  const target = event.target as HTMLElement | null;
  return !target?.closest(BLOCKING);
}

function requestFrame(callback: () => void): number {
  return typeof requestAnimationFrame === "function" ? requestAnimationFrame(callback) : window.setTimeout(callback, 16);
}

function cancelFrame(id: number): void {
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
  else window.clearTimeout(id);
}

interface FrameArgs {
  body: HTMLElement;
  drag: DragState;
  setRect: (rect: MarqueeRect) => void;
  onSelect: (keys: string[]) => void;
}

/** One frame: auto-scroll at the edges, then band + hit test against the cached boxes. Returns whether to keep scrolling. */
function runFrame({ body, drag, setRect, onSelect }: FrameArgs): boolean {
  const box = body.getBoundingClientRect();
  const step = edgeScrollStep(drag.client.y, box.top, box.bottom);
  if (step) body.scrollTop += step;
  const band = bandOf(drag.origin, toContent(body, drag.client.x, drag.client.y));
  setRect(band);
  const keys = unique([...drag.base, ...hitKeys(drag.boxes, band)]);
  const signature = keys.join("\n");
  if (signature !== drag.lastKeys) {
    drag.lastKeys = signature;
    onSelect(keys);
  }
  return step !== 0;
}

export function useMarquee({ bodyRef, enabled, currentKeys, onSelect, geometry }: MarqueeOptions): Marquee {
  const dragRef = useRef<DragState | null>(null);
  const swallow = useRef(false);
  const selectRef = useRef(onSelect);
  const [rect, setRect] = useState<MarqueeRect | null>(null);
  useEffect(() => {
    selectRef.current = onSelect;
  });

  const schedule = useCallback(() => {
    const drag = dragRef.current;
    if (!drag || drag.frame !== null) return;
    drag.frame = requestFrame(() => {
      const current = dragRef.current;
      const body = bodyRef.current;
      if (!current || !body) return;
      current.frame = null;
      if (runFrame({ body, drag: current, setRect, onSelect: (keys) => selectRef.current(keys) })) schedule();
    });
  }, [bodyRef]);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const body = bodyRef.current;
      if (!enabled || !body || !startsOnBlank(event)) return;
      const additive = event.shiftKey || event.metaKey || event.ctrlKey;
      dragRef.current = {
        origin: toContent(body, event.clientX, event.clientY),
        pointerId: event.pointerId,
        base: additive ? currentKeys() : [],
        active: false,
        client: { x: event.clientX, y: event.clientY },
        boxes: [],
        frame: null,
        lastKeys: "\u0000",
      };
    },
    [bodyRef, enabled, currentKeys],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      const body = bodyRef.current;
      if (!drag || !body || drag.pointerId !== event.pointerId) return;
      drag.client = { x: event.clientX, y: event.clientY };
      if (!drag.active) {
        const point = toContent(body, event.clientX, event.clientY);
        if (Math.hypot(point.x - drag.origin.x, point.y - drag.origin.y) < THRESHOLD) return;
        body.setPointerCapture?.(event.pointerId);
        drag.active = true;
        drag.boxes = geometry?.current?.() ?? measureItems(body);
      }
      event.preventDefault();
      schedule();
    },
    [bodyRef, schedule, geometry],
  );

  const finish = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      const body = bodyRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      if (drag.frame !== null) cancelFrame(drag.frame);
      // Apply the last pointer position that a pending frame would have handled.
      if (drag.active && body) runFrame({ body, drag, setRect, onSelect: (keys) => selectRef.current(keys) });
      swallow.current = drag.active;
      dragRef.current = null;
      setRect(null);
    },
    [bodyRef],
  );

  const consumeClick = useCallback(() => {
    const was = swallow.current;
    swallow.current = false;
    return was;
  }, []);

  return { rect, consumeClick, handlers: { onPointerDown, onPointerMove, onPointerUp: finish, onPointerCancel: finish } };
}
