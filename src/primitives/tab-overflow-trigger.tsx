"use client";

import { useEffect, useRef, type FocusEvent, type RefObject } from "react";

import { buttonClasses } from "./button-classes";
import { FEEDBACK_INK_ON_SOFT } from "./feedback-tone";

/**
 * 「+N」菜单代码到达前(加载中 / 加载失败)的触发器占位(内部模块,不导出到入口)。
 * 占位 → 失败 → 重试 → 真实菜单是三个不同的节点:从触发器上发起的重试,焦点由 `retryFocus` 标记接力到下一个节点,键盘用户不必重新走回触发器。
 */
export type RetryFocus = RefObject<boolean>;

/** 带「重试中」标记的触发器节点:挂载时若标记为真就接过焦点;焦点移到别处(relatedTarget 非空)则撤销标记。 */
function useRetryFocusSlot(retryFocus: RetryFocus) {
  const ref = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (retryFocus.current) ref.current?.focus();
  }, [retryFocus]);
  const onBlur = (event: FocusEvent<HTMLButtonElement>) => {
    if (event.relatedTarget) retryFocus.current = false;
  };
  return { ref, onBlur };
}

/**
 * 与 ghost sm 的「+N ▾」同一盒子(箭头位留空),量宽与布局不跳。
 * 占位本身是带读屏名的 aria-disabled 按钮:收起的页签不在 tablist 里,加载期间键盘与读屏也能知道还有 N 个页签。
 */
export function TriggerPlaceholder({ name, short, retryFocus }: { name: string; short: string; retryFocus: RetryFocus }) {
  const slot = useRetryFocusSlot(retryFocus);
  return (
    <button {...slot} type="button" aria-disabled="true" className={buttonClasses({ variant: "ghost", size: "sm" })} data-part="tab-overflow-placeholder">
      <span className="sr-only">{name}</span>
      <span aria-hidden="true" className="tabular-nums">
        {short}
      </span>
      <span aria-hidden="true" className="size-3.5 shrink-0" />
    </button>
  );
}

/** 菜单代码加载失败:同一盒子的可点按钮,点击重新加载;提示文案来自页签条文案目录。 */
export function TriggerFailure({ name, short, onRetry, retryFocus }: { name: string; short: string; onRetry: () => void; retryFocus: RetryFocus }) {
  const slot = useRetryFocusSlot(retryFocus);
  const retry = () => {
    // 焦点在触发器上时发起的重试:后续节点接力焦点
    retryFocus.current = document.activeElement === slot.ref.current;
    onRetry();
  };
  return (
    <button {...slot} type="button" title={name} onClick={retry} className={buttonClasses({ variant: "ghost", size: "sm" })} data-part="tab-overflow-failed">
      <span className="sr-only">{name}</span>
      <span aria-hidden="true" className={`tabular-nums ${FEEDBACK_INK_ON_SOFT.error.text}`}>
        {short}
      </span>
      <span aria-hidden="true" className="size-3.5 shrink-0" />
    </button>
  );
}
