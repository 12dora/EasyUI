"use client";

import { forwardRef, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";

import { ControlSizeProvider } from "../control-size";
import { Icon } from "../icons/icon";
import { AnchoredPopover } from "../primitives/anchored-popover";
import { Button } from "../primitives/button";
import { partId } from "../primitives/test-id";
import type { FieldSuggestion, QuerySegment, QueryTokenKind } from "./query-input-model";
import type { FieldSuggestState } from "./query-input-hooks";
import type { QueryInputLabels } from "./query-input-labels";

/**
 * 词元颜色。只换颜色与下划线,不换字重 / 字号 / 字距:覆盖层与透明文字的输入框必须逐字对齐,光标才落在字上。
 * 完整字面量,Tailwind 才扫得到。
 */
const TOKEN_CLASS: Record<QueryTokenKind, string> = {
  field: "text-amber",
  operator: "text-plum-ink",
  phrase: "text-evergreen-ink",
  paren: "text-ink-faint",
  range: "text-status-pending-ink",
  wildcard: "text-amber",
  term: "text-ink",
  invalid: "text-signal-ink",
};
const ERROR_CLASS = "underline decoration-wavy decoration-signal underline-offset-4";

/**
 * 文字排版的唯一出处:字号 / 行高只写在输入框与覆盖层**共同的父盒**上,两者都从它继承。
 * 不能把字号类直接写在 textarea 上 —— theme.css 无层的原生字段重置 `font: inherit; color: inherit` 压过分层的工具类,
 * textarea 实际继承的是容器字号(陈列页上是 16px),而覆盖层 div 照用工具类(13px),于是两层文字错位重影。
 * 触屏(`pointer: coarse`)下同一重置把原生输入框钉到 16px(防 iOS 聚焦放大),父盒同步改 16px,覆盖层随之一致。
 */
export const QUERY_TYPE_CLASS = "text-body leading-5 [@media(pointer:coarse)]:text-[16px]";

/** 输入框与覆盖层共用的盒:同一内边距(textarea 的 UA 内边距被工具类盖掉;边框两者都为 0)。 */
export const QUERY_TEXT_BOX = "px-2.5 py-1.5";

/** 输入框与覆盖层共用的换行规则(同一份内联样式,单行不换行,多行折行并预留同宽滚动条位)。 */
export function queryWrapStyle(multiline: boolean): CSSProperties {
  return multiline ? { whiteSpace: "pre-wrap", overflowWrap: "anywhere", scrollbarGutter: "stable" } : { whiteSpace: "pre", overflowWrap: "normal" };
}

export interface QueryOverlayProps {
  segments: readonly QuerySegment[];
  multiline: boolean;
  /** 右侧给展开按钮让出的位置(与输入框同一类名)。 */
  padEnd: string;
  testId?: string;
}

/** 着色覆盖层:与输入框逐字重叠、不接收指针、读屏不读(读屏读输入框本身)。 */
export const QueryOverlay = forwardRef<HTMLDivElement, QueryOverlayProps>(function QueryOverlay({ segments, multiline, padEnd, testId }, ref) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden text-ink ${QUERY_TEXT_BOX} ${padEnd}`}
      style={queryWrapStyle(multiline)}
      data-part="query-input-overlay"
      data-test-id={testId}
    >
      {segments.map((segment) => (
        <span key={segment.start} className={`${segment.kind ? TOKEN_CLASS[segment.kind] : ""} ${segment.error ? ERROR_CLASS : ""}`.trim() || undefined} data-kind={segment.kind} data-error={segment.error || undefined}>
          {segment.text}
        </span>
      ))}
      {/* 末尾换行在 pre-wrap 里不占行:补一个零宽字符,多行时覆盖层高度与输入框一致。 */}
      {"​"}
    </div>
  );
});

export interface SuggestionListProps {
  anchorRef: RefObject<HTMLElement | null>;
  listId: string;
  suggest: FieldSuggestState;
  text: QueryInputLabels;
  onPick: (suggestion: FieldSuggestion) => void;
  testId?: string;
}

/** 字段建议:`role="listbox"`,焦点留在输入框(`aria-activedescendant` 指向高亮项);鼠标按下不抢焦点。 */
export function SuggestionList({ anchorRef, listId, suggest, text, onPick, testId }: SuggestionListProps) {
  return (
    <AnchoredPopover
      open={suggest.open}
      anchorRef={anchorRef}
      onDismiss={suggest.dismiss}
      returnFocus={false}
      id={listId}
      role="listbox"
      aria-label={text.suggestions}
      className="flex min-w-48 flex-col rounded-[var(--radius-control)] border border-ink/10 bg-paper py-1"
      testId={testId}
    >
      {suggest.items.map((item, index) => (
        <div
          key={item.field.key}
          id={`${listId}-${index}`}
          role="option"
          aria-selected={index === suggest.active}
          className={`flex cursor-pointer items-baseline gap-3 px-3 py-1.5 text-body transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] ${index === suggest.active ? "bg-action-soft text-action-ink" : "text-ink hover:bg-paper-deep"}`}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => suggest.setActive(index)}
          onClick={() => onPick(item)}
          data-test-id={partId(testId, item.field.key)}
        >
          <span className="shrink-0 font-medium">{item.insert}:</span>
          <span className="min-w-0 flex-1 truncate text-caption text-ink-faint">{item.field.description ?? (item.insert === item.field.label ? item.field.key : item.field.label)}</span>
        </div>
      ))}
    </AnchoredPopover>
  );
}

export interface QueryHelpProps {
  content: ReactNode;
  text: QueryInputLabels;
  disabled?: boolean;
  testId?: string;
}

/** 语法说明:ⓘ 按钮 + 非模态浮层(打开即聚焦浮层,Esc / 点外面关闭并还焦给按钮)。 */
export function QueryHelp({ content, text, disabled, testId }: QueryHelpProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true });
  }, [open]);
  return (
    <span className="inline-flex shrink-0">
      <Button ref={anchorRef} variant="ghost" size="md" iconOnly aria-label={text.help} title={text.help} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={() => setOpen(!open)} testId={testId}>
        <Icon glyph="info" size={16} />
      </Button>
      <AnchoredPopover ref={panelRef} tabIndex={-1} open={open} anchorRef={anchorRef} placement="bottom-end" onDismiss={() => setOpen(false)} role="dialog" aria-label={text.help} className="max-w-[min(32rem,calc(100vw-2rem))] rounded-[var(--radius-control)] border border-ink/10 bg-paper p-3 text-body text-ink outline-none" testId={partId(testId, "panel")}>
        {content}
      </AnchoredPopover>
    </span>
  );
}

/** 输入盒 + 动作的那一行:单行顶对齐(动作贴在首行控件高),窄宽度时盒子满宽、动作组换到下一行。 */
export const QUERY_ROW_CLASS = "flex min-w-0 flex-wrap items-start gap-2";

/**
 * 检索 / 重置 / trailing:按钮始终 md 控件高,与单行输入盒同高;多行输入时组顶对齐停在首行。
 * 组不锁 `h-8`,窄容器里可再折行(行距 = `gap`);子项 `shrink-0` 以免被挤扁而不换行。
 */
export const QUERY_ACTIONS_CLASS = "flex max-w-full min-w-0 flex-wrap items-center gap-2 [&>*]:shrink-0";

export function QueryActions({ children }: { children: ReactNode }) {
  return (
    <ControlSizeProvider size="md">
      <div className={QUERY_ACTIONS_CLASS} data-part="query-input-actions">
        {children}
      </div>
    </ControlSizeProvider>
  );
}

export interface ExpandToggleProps {
  expanded: boolean;
  text: QueryInputLabels;
  disabled?: boolean;
  onToggle: () => void;
  testId?: string;
}

/** 框内右上角:单行 ↔ 多行。 */
export function ExpandToggle({ expanded, text, disabled, onToggle, testId }: ExpandToggleProps) {
  const label = expanded ? text.collapse : text.expand;
  return (
    <span className="absolute right-1 top-1 flex">
      <Button variant="ghost" size="xs" iconOnly aria-label={label} title={label} aria-expanded={expanded} disabled={disabled} onClick={onToggle} testId={testId}>
        <Icon glyph={expanded ? "chevronUp" : "chevronDown"} size={14} />
      </Button>
    </span>
  );
}
