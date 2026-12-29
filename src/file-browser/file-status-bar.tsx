"use client";

/**
 * Status bar: "已选 3 项，共 12.4 MB" / "24 项". The visible text follows every change; the polite live region
 * gets it only after it settles, so a marquee drag or held arrow key is announced once, not on every step.
 */
import { useEffect, useState } from "react";

import { formatFileSize, type SelectionTotals } from "./file-browser-model";
import { formatFileLabel, type FileBrowserLabels } from "./file-browser-labels";

export function statusText(totals: SelectionTotals, shown: number, filtered: boolean, labels: FileBrowserLabels): string {
  if (totals.selected > 0) {
    if (totals.bytes === null) return formatFileLabel(labels.countSelected, { n: totals.selected });
    return formatFileLabel(labels.countSelectedSize, { n: totals.selected, size: formatFileSize(totals.bytes) });
  }
  if (filtered) return formatFileLabel(labels.countFiltered, { n: shown });
  return formatFileLabel(labels.countItems, { n: totals.count });
}

export const STATUS_ANNOUNCE_DELAY_MS = 500;

function useSettled(text: string, delay: number): string {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(text), delay);
    return () => window.clearTimeout(timer);
  }, [text, delay]);
  return settled;
}

export interface FileStatusBarProps {
  text: string;
  loading: boolean;
  labels: FileBrowserLabels;
  testId?: string;
}

export function FileStatusBar({ text, loading, labels, testId }: FileStatusBarProps) {
  const announced = useSettled(text, STATUS_ANNOUNCE_DELAY_MS);
  return (
    <div className="flex min-h-7 items-center justify-between gap-2 border-t border-hairline px-3 text-caption text-ink-soft" data-test-id={testId}>
      <span aria-hidden="true" className="truncate tabular-nums">
        {text}
      </span>
      <span aria-live="polite" className="sr-only">
        {announced}
      </span>
      {loading ? <span className="shrink-0 text-ink-faint">{labels.loading}</span> : null}
    </div>
  );
}
