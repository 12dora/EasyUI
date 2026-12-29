"use client";

import { useEffect, useRef } from "react";

import { subscribeModalOpen } from "../primitives/modal-open-watch";
import { isCoveredByModal } from "../primitives/topmost-modal";

/**
 * 引导自行结束(同「关闭」):点击当前步目标;任一模态层打开;打开时目标被最上层模态盖住(只看最上层:先后开的两层是兄弟节点,目标只会在一层里)。
 * 只认 click:起手滚动、按下拖走、在目标里打字都不算。
 */
export function useTourEndTriggers(open: boolean, resolveTarget: () => HTMLElement | null, close: () => void): void {
  const latest = useRef({ resolveTarget, close });
  useEffect(() => {
    latest.current = { resolveTarget, close };
  });
  useEffect(() => {
    if (!open) return undefined;
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      latest.current.close();
    };
    const target = latest.current.resolveTarget();
    if (target && isCoveredByModal(target)) {
      end();
      return undefined;
    }
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Node)) return;
      if (latest.current.resolveTarget()?.contains(event.target)) end();
    };
    document.addEventListener("click", onClick, true);
    const unsubscribe = subscribeModalOpen(end);
    return () => {
      document.removeEventListener("click", onClick, true);
      unsubscribe();
    };
  }, [open]);
}
