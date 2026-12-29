"use client";

import type { ReactNode } from "react";

/**
 * 字段标签:13px `text-label`(medium)、`ink-soft`。刻意**不**用 `uppercase` + `tracking`:`text-transform` / `letter-spacing`
 * 对 CJK 不产生大写效果,只是把字距拉散、更难扫读,而这套件的主力语言是中文。
 * 必填星号在标签**前**(Ant / Arco 的中文企业惯例),颜色走 `--signal-ink`(AA 对比度),与文字间隔 4px;星号对读屏隐藏
 * —— 必填由控件的 `aria-required` 表达。控件写不了 `aria-required`(勾选组、分段切换:ARIA 不允许)时,Field 传
 * `requiredText`,标签末尾补一段读屏可见、视觉隐藏的文字(组名经 `aria-labelledby` 读到它)。
 */
export function FieldLabel({ children, required, requiredText }: { children: ReactNode; required?: boolean; requiredText?: string }) {
  return (
    <span className="text-label text-ink-soft">
      {required && (
        <span aria-hidden="true" className="me-1 text-[rgb(var(--signal-ink))]" data-part="required-mark">
          *
        </span>
      )}
      {children}
      {required && requiredText ? (
        <span className="sr-only" data-part="required-text">
          {` ${requiredText}`}
        </span>
      ) : null}
    </span>
  );
}
