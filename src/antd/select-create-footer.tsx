"use client";

import type { Ref } from "react";

/** 选择器下拉底部的「新建」入口:点击关下拉并调用 `onClick`,不选中任何选项。 */
export interface SelectCreateAction {
  /** 入口文字,如「新建收货地点」。 */
  label: string;
  /** `query`:点击时搜索框里的文字(未 trim,没有时为 ""),宿主可据此预填新建表单。 */
  onClick(query: string): void;
}

interface SelectCreateFooterProps {
  action: SelectCreateAction;
  /** 点击后关下拉。 */
  onClose(): void;
  /** 当前搜索框文字,原样交给 `action.onClick`。 */
  query?: string;
  /** 键盘路径:选择器按 Tab 把焦点移到这个按钮。 */
  buttonRef?: Ref<HTMLButtonElement>;
  /** 按钮上 Shift+Tab:焦点回到搜索框(下拉保持打开)。 */
  onReturn?(): void;
  /** 按钮上 Tab:关下拉并把焦点放回搜索框,不拦默认行为 —— 浏览器随即从搜索框 Tab 到下一个字段(对话框焦点陷阱照常环绕)。 */
  onLeave?(): void;
  /** 按钮获得 / 失去焦点(选择器据此在焦点在按钮上时接管 Esc)。 */
  onFocusChange?(focused: boolean): void;
  testId?: string;
}

/** 钉在选项列表下方的「新建」按钮;粗指针下点击区至少 44px 高。 */
export function SelectCreateFooter({ action, onClose, query = "", buttonRef, onReturn, onLeave, onFocusChange, testId }: SelectCreateFooterProps) {
  return (
    <div className="border-t border-hairline-soft p-1">
      <button
        ref={buttonRef}
        type="button"
        data-part="select-create"
        data-test-id={testId && `${testId}-create`}
        className="flex min-h-8 w-full cursor-pointer items-center rounded px-2 text-left text-body hover:bg-paper-subtle focus-visible:bg-paper-subtle focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[rgb(var(--amber))] [@media(pointer:coarse)]:min-h-11"
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => onFocusChange?.(false)}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          if (!event.shiftKey) {
            onLeave?.();
            return;
          }
          if (!onReturn) return;
          event.preventDefault();
          onReturn();
        }}
        onClick={() => {
          // 关下拉会清空搜索框:关键字取渲染时的那份。
          onClose();
          action.onClick(query);
        }}
      >
        {action.label}
      </button>
    </div>
  );
}
