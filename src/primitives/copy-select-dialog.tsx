"use client";

import type { UiLocale } from "../label-locale";
import { useEffect, useRef } from "react";
import { useDefaultLabels } from "../use-default-labels";
import { Button } from "./button";
import { COPY_BUTTON_LABEL_CATALOG, type CopyButtonLabels } from "./copy-button-labels";
import { Dialog } from "./dialog";
import { partId } from "./test-id";

export type CopySelectLabels = Pick<CopyButtonLabels, "selectTitle" | "selectHint" | "selectHintTouch" | "selectClose">;

export interface CopySelectDialogProps {
  /** 待手动复制的文本;`null` 时关闭。 */
  text: string | null;
  onClose: () => void;
  labels?: CopySelectLabels;
  locale?: UiLocale;
  /** 文本框为 `${testId}-text`;不给则不写 test id。 */
  testId?: string;
}

/** 全选:`select()` 之外再 `setSelectionRange`,iOS WebView 只认后者。 */
function selectAll(area: HTMLTextAreaElement | null) {
  if (!area) return;
  area.select();
  area.setSelectionRange(0, area.value.length);
}

function rowsFor(text: string): number {
  return Math.min(10, Math.max(2, text.split("\n").length));
}

/** 剪贴板不可用时的兜底:只读文本框已全选,键鼠设备提示 Ctrl+C / ⌘+C,触屏设备提示长按复制。 */
export function CopySelectDialog({ text, onClose, labels, locale, testId }: CopySelectDialogProps) {
  const l = useDefaultLabels(COPY_BUTTON_LABEL_CATALOG, labels, locale);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const open = text !== null;

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => selectAll(areaRef.current));
    return () => cancelAnimationFrame(frame);
  }, [open, text]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={l.selectTitle}
      size="sm"
      locale={locale}
      initialFocusRef={areaRef}
      testId={testId}
      footer={
        <Button type="button" variant="outline" onClick={onClose} testId={partId(testId, "close-button")}>
          {l.selectClose}
        </Button>
      }
    >
      <p className="mb-2 text-caption text-ink-soft" data-part="copy-select-hint">
        <span className="[@media(pointer:coarse)]:hidden">{l.selectHint}</span>
        <span className="hidden [@media(pointer:coarse)]:inline">{l.selectHintTouch}</span>
      </p>
      <textarea
        ref={areaRef}
        readOnly
        value={text ?? ""}
        rows={rowsFor(text ?? "")}
        onFocus={(event) => selectAll(event.currentTarget)}
        className="w-full resize-none rounded-md border border-hairline bg-paper-subtle p-2 font-mono text-caption"
        data-part="copy-select-text"
        data-test-id={partId(testId, "text")}
      />
    </Dialog>
  );
}
