"use client";

import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

interface RemovalRequest {
  row: HTMLElement;
  list: HTMLElement;
  index: number;
}

/** 行里最后一个按钮(移除 / 取消),连续删除时焦点停在同一列。 */
function lastButtonOf(row: Element | undefined): HTMLElement | null {
  if (!row) return null;
  const buttons = row.querySelectorAll<HTMLElement>("button");
  return buttons[buttons.length - 1] ?? null;
}

/**
 * 附件行被移除(删除已保存附件、取消上传、移除失败行)时,焦点在该行里才接管:行真正离开 DOM 后
 * 移到原位置的下一行(没有则上一行)的移除按钮,列表空了就回到「添加附件」按钮,不掉到 `<body>`。
 * 宿主异步更新 `items` 也成立:每次提交后检查,行还在就继续等。返回值在点击移除时调用,传入被点的按钮。
 */
export function useRemovalFocus(fallback: RefObject<HTMLElement | null>): (trigger: HTMLElement) => void {
  const request = useRef<RemovalRequest | null>(null);
  useLayoutEffect(() => {
    const current = request.current;
    if (!current || current.row.isConnected) return;
    request.current = null;
    const rows = current.list.isConnected ? Array.from(current.list.children) : [];
    const target = lastButtonOf(rows[current.index] ?? rows[current.index - 1]) ?? fallback.current;
    target?.focus();
  });
  return useCallback((trigger: HTMLElement) => {
    const row = trigger.closest("li");
    const list = row?.parentElement;
    const focused = row?.contains(document.activeElement) ?? false;
    request.current = row && list && focused ? { row, list, index: Array.from(list.children).indexOf(row) } : null;
  }, []);
}
