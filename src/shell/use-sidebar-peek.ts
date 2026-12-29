"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useEscapeCapture } from "../primitives/escape-capture";

/**
 * EasyUI shell —— 收起态侧栏的"窥视"(peek)。
 *
 * 侧栏收起成 64px 轨道时,指针在轨道空白处停留一会儿,就把完整导航以浮层形式滑出来;
 * 指针离开轨道 + 浮层一小段时间后自动收回。两段延时都是为了防误触:
 * 指针只是扫过轨道不该弹层,从轨道挪到浮层的途中也不该闪退。
 *
 * 纯状态 + 计时器,不关心 DOM 结构:Sidebar 把 `railHandlers` 挂在轨道中段,
 * 把 `panelHandlers` 挂在浮层上。
 */

/** 指针在轨道上停留这么久才弹出浮层。 */
export const SIDEBAR_PEEK_OPEN_DELAY_MS = 120;
/** 指针离开轨道和浮层这么久之后才收回浮层。 */
export const SIDEBAR_PEEK_CLOSE_DELAY_MS = 250;

export interface PeekPointerHandlers {
  onPointerEnter(): void;
  onPointerLeave(): void;
}

export interface SidebarPeek {
  open: boolean;
  railHandlers: PeekPointerHandlers;
  panelHandlers: PeekPointerHandlers;
  /** 立即收回(导航、状态切换时调用);同时清掉所有计时器。 */
  close(): void;
}

type TimerRef = { current: ReturnType<typeof setTimeout> | null };

function clearTimer(timer: TimerRef): void {
  if (timer.current !== null) {
    clearTimeout(timer.current);
    timer.current = null;
  }
}

export function useSidebarPeek(enabled: boolean): SidebarPeek {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const enabledRef = useRef(enabled);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setPeekOpen = useCallback((next: boolean) => {
    openRef.current = next;
    setOpen(next);
  }, []);

  const close = useCallback(() => {
    clearTimer(openTimer);
    clearTimer(closeTimer);
    setPeekOpen(false);
  }, [setPeekOpen]);

  // 离开轨道 / 浮层:已打开就排队收回;还没打开就取消待弹出的计时。
  const scheduleClose = useCallback(() => {
    clearTimer(openTimer);
    if (!openRef.current || closeTimer.current !== null) return;
    closeTimer.current = setTimeout(() => {
      closeTimer.current = null;
      setPeekOpen(false);
    }, SIDEBAR_PEEK_CLOSE_DELAY_MS);
  }, [setPeekOpen]);

  const handlers = useMemo(() => {
    const railHandlers: PeekPointerHandlers = {
      onPointerEnter() {
        if (!enabledRef.current) return;
        clearTimer(closeTimer);
        if (openRef.current || openTimer.current !== null) return;
        openTimer.current = setTimeout(() => {
          openTimer.current = null;
          if (enabledRef.current) setPeekOpen(true);
        }, SIDEBAR_PEEK_OPEN_DELAY_MS);
      },
      onPointerLeave: scheduleClose,
    };
    const panelHandlers: PeekPointerHandlers = {
      onPointerEnter() {
        clearTimer(closeTimer);
      },
      onPointerLeave: scheduleClose,
    };
    return { railHandlers, panelHandlers };
  }, [scheduleClose, setPeekOpen]);

  // 停用(展开 / 手机端)即收回;卸载时清掉计时器。
  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) close();
  }, [enabled, close]);

  useEffect(
    () => () => {
      clearTimer(openTimer);
      clearTimer(closeTimer);
    },
    [],
  );

  // Esc 收回:浮层打开期间在全库 Esc 层栈里。
  useEscapeCapture(open, close);

  return { open, railHandlers: handlers.railHandlers, panelHandlers: handlers.panelHandlers, close };
}
