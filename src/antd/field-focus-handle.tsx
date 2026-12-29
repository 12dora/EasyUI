"use client";

/**
 * 组合控件(分段、单选行组、滑块、颜色、穿梭框)的焦点句柄:根节点不是可聚焦元素,
 * `form.scrollToField(name, { focus: true })` / `form.focusField` 经 Form 登记的 ref 调 `focus()`,
 * 这里把焦点交给选中项(分段 / 单选行组),没有选中项时交给里面第一个可用的控件。
 * `nativeElement` 供 antd 取 DOM 节点滚动定位。
 */
import { useImperativeHandle, useRef, type ReactNode, type Ref } from "react";

export interface FieldFocusHandle {
  focus(): void;
  blur(): void;
  /** 控件的外层节点(antd `scrollToField` 按它滚动)。 */
  readonly nativeElement: HTMLElement | null;
}

/** 按优先级找:选中项(分段 / 单选行组的当前值)在前,其次 roving tabindex 的落点,最后第一个可用控件。 */
const FOCUS_ORDER = [
  "input:checked:not([disabled])",
  "[aria-checked='true']:not([aria-disabled='true']):not([disabled])",
  "[aria-pressed='true']:not([aria-disabled='true']):not([disabled])",
  "[aria-selected='true'][tabindex]:not([tabindex='-1']):not([aria-disabled='true'])",
  "[tabindex='0']:not([aria-disabled='true'])",
  "input:not([disabled]):not([type='hidden']), button:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1']):not([aria-disabled='true'])",
];

function firstFocusable(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;
  for (const selector of FOCUS_ORDER) {
    const found = root.querySelector<HTMLElement>(selector);
    if (found) return found;
  }
  return null;
}

/** 句柄挂在 `ref`;返回的 ref 接到包住整个组合控件的元素上。 */
export function useFieldFocusHandle<E extends HTMLElement>(ref: Ref<FieldFocusHandle> | undefined) {
  const root = useRef<E | null>(null);
  useImperativeHandle(
    ref,
    () => ({
      focus: () => firstFocusable(root.current)?.focus(),
      blur: () => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && root.current?.contains(active)) active.blur();
      },
      get nativeElement() {
        const node = root.current;
        // `display: contents` 的包装没有盒子,滚动定位用里面的控件根节点。
        return node && getComputedStyle(node).display === "contents" ? (node.firstElementChild as HTMLElement | null) : node;
      },
    }),
    [],
  );
  return root;
}

/** 给根节点不收 ref 的控件包一层不占盒子的 span,只为挂焦点句柄。 */
export function FocusHandleScope({ handle, children }: { handle: Ref<FieldFocusHandle> | undefined; children: ReactNode }) {
  const root = useFieldFocusHandle<HTMLSpanElement>(handle);
  return (
    <span ref={root} className="contents">
      {children}
    </span>
  );
}
