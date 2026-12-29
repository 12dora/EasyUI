"use client";

import { useState, type FocusEvent, type KeyboardEvent, type RefObject } from "react";

import { inputAutoComplete } from "../autocomplete-default";
import { CONTROL_SIZE_CLASS, CONTROL_STATE_CLASS, CONTROL_SURFACE_CLASS } from "../control-class-tokens";
import { formatNumber } from "../format";
import { Icon } from "../icons/icon";
import { Button } from "../primitives/button";
import { useEscapeCapture } from "../primitives/escape-capture";
import { isImeKeyEvent } from "../primitives/ime";
import { partId } from "../primitives/test-id";
import { formatPdfLabel } from "./pdf-model";
import type { PdfPreviewLabels } from "./pdf-preview-labels";
import type { PdfFind } from "./use-pdf-find";

/**
 * 查找框:与工具栏按钮同一 sm 档控件令牌(高 24px)。不直接用 `Input`:它连带 Field 上下文与说明浮层,
 * `./pdf` 入口不必为一个查找框背上这些体积。带 `data-size="sm"`:与原生字段一样,字号取尺寸档工具类,不继承容器。
 */
const INPUT_CLASS =
  `box-border w-56 max-w-full ${CONTROL_SIZE_CLASS.sm.field} ${CONTROL_SURFACE_CLASS} transition-colors ` +
  `placeholder:text-ink-faint ${CONTROL_STATE_CLASS.hoverBorder} ${CONTROL_STATE_CLASS.focusBorder} focus:outline-none`;

export interface PdfFindBarProps {
  labels: PdfPreviewLabels;
  testId?: string;
  find: PdfFind;
  inputRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
}

function counterText(labels: PdfPreviewLabels, find: PdfFind): string {
  if (!find.query.trim()) return "";
  if (find.total === 0) return find.searching ? labels.searching : labels.noMatches;
  const total = formatNumber(find.total);
  if (!find.revealed) return formatPdfLabel(labels.matchTotal, { total });
  return formatPdfLabel(labels.matchCounter, { current: formatNumber(find.index + 1), total });
}

/** 查找栏(工具栏下方一行):输入即找;Enter 下一个、Shift+Enter 上一个、Esc 关闭。 */
export function PdfFindBar({ labels, testId, find, inputRef, onClose }: PdfFindBarProps) {
  // Esc 走库的层栈:焦点在查找栏内(输入框或其按钮)期间本层在栈顶,Esc 只关查找栏、被消费,不会落到外面的 Dialog / SlideOver。
  const [focused, setFocused] = useState(false);
  useEscapeCapture(focused, onClose);
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) setFocused(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isImeKeyEvent(event.nativeEvent) || event.key !== "Enter") return;
    event.preventDefault();
    find.step(event.shiftKey ? -1 : 1);
  };
  const none = find.total === 0;
  return (
    <div role="search" aria-label={labels.find} className="flex flex-wrap items-center gap-1 border-b border-hairline px-2 py-1" data-part="pdf-find-bar" data-test-id={partId(testId, "find-bar")} onFocus={() => setFocused(true)} onBlur={onBlur}>
      <input
        ref={inputRef}
        type="search"
        autoComplete={inputAutoComplete(undefined, "search")}
        value={find.query}
        onChange={(event) => find.setQuery(event.target.value)}
        onKeyDown={onKeyDown}
        aria-label={labels.findInput}
        placeholder={labels.findInput}
        aria-keyshortcuts="Enter Shift+Enter Escape"
        className={INPUT_CLASS}
        data-size="sm"
        data-test-id={partId(testId, "find-input")}
      />
      <span className="min-w-14 px-1 text-center text-body tabular-nums text-ink-soft" aria-live="polite" aria-atomic="true" data-test-id={partId(testId, "find-counter")}>
        {counterText(labels, find)}
      </span>
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.prevMatch} title={labels.prevMatch} disabled={none} onClick={() => find.step(-1)} testId={partId(testId, "find-prev")}>
        <Icon glyph="chevronUp" />
      </Button>
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.nextMatch} title={labels.nextMatch} disabled={none} onClick={() => find.step(1)} testId={partId(testId, "find-next")}>
        <Icon glyph="chevronDown" />
      </Button>
      <Button iconOnly variant="ghost" size="sm" aria-label={labels.closeFind} title={labels.closeFind} onClick={onClose} testId={partId(testId, "find-close")}>
        <Icon glyph="x" />
      </Button>
    </div>
  );
}
