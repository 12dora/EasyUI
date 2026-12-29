import type { ReactNode } from "react";

/** 拼 className:有额外类才加空格。 */
export function joinClass(base: string, extra: string | undefined): string {
  return extra ? `${base} ${extra}` : base;
}

export interface ReadableBelowProps {
  /** 外层组的 data-part(`money-group` / `quantity-group`)。 */
  group: string;
  /** 提示行的 data-part(`money-readable` / `quantity-readable`)。 */
  part: string;
  /** 次要内容(量级提示「≈12.3万」或精确值「123,456,789.50」,可含单位节点)。 */
  hint: ReactNode;
  /**
   * 次要内容是否为约数提示(`primary="exact"` 时 true):同时加 `aria-hidden="true"` 与 `select-none`,
   * 读屏与拖选复制都只取精确值。`primary="readable"` 时 false,次要内容本身就是精确值。
   */
  hintAriaHidden?: boolean;
  testId?: string;
  className?: string;
  /** 提示行之上的内容(主值,可带汇率说明等)。 */
  children: ReactNode;
}

const HINT_CLASS = "text-caption font-normal text-ink-faint tabular-nums whitespace-nowrap";

function hintClass(isApproxHint?: boolean): string {
  return isApproxHint ? `${HINT_CLASS} select-none` : HINT_CLASS;
}

/**
 * 主值 + 下方次要文字(`Money readable="below"` / `Quantity readable="below"` 共用):`inline-grid` 让各行等宽、
 * 各自按父级 text-align 对齐(表格数字列右对齐、详情字段左对齐),基线取第一行,与同行其他文字对齐。
 */
export function ReadableBelow({ group, part, hint, hintAriaHidden, testId, className, children }: ReadableBelowProps) {
  return (
    <span data-part={group} data-test-id={testId} className={joinClass("inline-grid", className)}>
      {children}
      {/* 次要行不继承外层字重(合计行 / 加粗单元格里仍是常规字重的小字)。 */}
      <span data-part={part} aria-hidden={hintAriaHidden || undefined} className={hintClass(hintAriaHidden)}>
        {hint}
      </span>
    </span>
  );
}

export interface ReadableInlineProps extends ReadableBelowProps {
  /** 悬停提示。 */
  title?: string;
}

/**
 * 主值 + 同基线次要文字(`readable="inline"`):放得下时次要文字紧跟主值同一基线,放不下才折到下一行。
 */
export function ReadableInline({ group, part, hint, hintAriaHidden, title, testId, className, children }: ReadableInlineProps) {
  return (
    <span
      data-part={group}
      data-readable="inline"
      title={title}
      data-test-id={testId}
      className={joinClass("inline-flex max-w-full flex-wrap items-baseline gap-x-1.5", className)}
    >
      {children}
      <span data-part={part} aria-hidden={hintAriaHidden || undefined} className={hintClass(hintAriaHidden)}>
        {hint}
      </span>
    </span>
  );
}
