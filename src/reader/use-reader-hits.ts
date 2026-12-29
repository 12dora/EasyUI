"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import { stepHit, type ReaderHits } from "./document-reader-model";

export interface ReaderHitNavigation {
  /** 当前命中序号(从 0 起);没有命中时 0。 */
  index: number;
  /** 是否已定位过(第一次按「下一个」之前计数显示「27 处」)。 */
  revealed: boolean;
  total: number;
  step: (direction: 1 | -1) => void;
}

interface NavState {
  hits: ReaderHits;
  index: number;
  revealed: boolean;
  /** 每次跳转递增:同一处再按一次也要重新滚到它。 */
  seq: number;
}

/** 当前处滚进视野:先滚段落(视口外的段落可能还没排版),下一帧再精确滚到命中。返回取消函数。 */
function scrollToHit(root: HTMLElement | null, index: number): () => void {
  const mark = root?.querySelector<HTMLElement>(`[data-hit-index="${index}"]`);
  if (!mark) return () => undefined;
  mark.closest<HTMLElement>('[data-part="reader-paragraph"]')?.scrollIntoView?.({ block: "center" });
  const settle = () => mark.scrollIntoView?.({ block: "center" });
  if (typeof requestAnimationFrame === "function") {
    const frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
  }
  const timer = setTimeout(settle, 0);
  return () => clearTimeout(timer);
}

/**
 * 命中导航:上一个 / 下一个循环,命中集合变了(换关键词、换显示方式)回到第 1 处、未定位。
 * 跳转后把当前处滚到滚动区中间。
 */
export function useReaderHitNavigation(hits: ReaderHits, rootRef: RefObject<HTMLElement | null>): ReaderHitNavigation {
  const [state, setState] = useState<NavState>({ hits, index: 0, revealed: false, seq: 0 });
  const current = state.hits === hits ? state : { hits, index: 0, revealed: false, seq: 0 };
  const step = (direction: 1 | -1) => {
    if (hits.total === 0) return;
    setState({ hits, index: stepHit(current.index, hits.total, direction, current.revealed), revealed: true, seq: current.seq + 1 });
  };
  const { seq, index } = current;
  useEffect(() => {
    if (seq > 0) return scrollToHit(rootRef.current, index);
    return undefined;
  }, [rootRef, seq, index]);
  return { index: current.index, revealed: current.revealed, total: hits.total, step };
}

/**
 * F3 / Shift+F3:用户最近一次点按或聚焦在阅读器内时接管(拦下浏览器的「查找下一个」);
 * 点到阅读器外面后交还浏览器。正文本身不可聚焦,所以按点按 / 聚焦的位置判断,而不是只听外框的 keydown。
 */
export function useF3Navigation(rootRef: RefObject<HTMLElement | null>, enabled: boolean, step: (direction: 1 | -1) => void): void {
  const stepRef = useRef(step);
  useEffect(() => {
    stepRef.current = step;
  });
  useEffect(() => {
    if (!enabled) return;
    let engaged = false;
    const track = (event: Event) => {
      engaged = event.target instanceof Node && rootRef.current?.contains(event.target) === true;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "F3" || !engaged || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      stepRef.current(event.shiftKey ? -1 : 1);
    };
    document.addEventListener("pointerdown", track, true);
    document.addEventListener("focusin", track, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", track, true);
      document.removeEventListener("focusin", track, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [rootRef, enabled]);
}
