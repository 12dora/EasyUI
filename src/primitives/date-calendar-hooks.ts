"use client";

import { useEffect, useRef, useState } from "react";

import type { DateCalendarRange, DateCalendarView } from "./date-calendar";

/** 显示页(网格首尾日期 + 视图)变化时通知宿主;同一范围只报一次。`enabled=false`(视图还没定)时先不报,定下来后报一次。 */
export function useRangeReport(range: DateCalendarRange, onRangeChange?: (range: DateCalendarRange) => void, enabled = true): void {
  const callback = useRef(onRangeChange);
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    callback.current = onRangeChange;
  });
  const { start, end, view } = range;
  useEffect(() => {
    if (!enabled) return;
    const key = `${view}:${start}:${end}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    callback.current?.({ start, end, view });
  }, [start, end, view, enabled]);
}

/** 跟随外部 value / view:任一变化时把显示页的锚点移回 value。 */
export function useAnchor(value: string, view: DateCalendarView): [string, (next: string) => void] {
  const [anchor, setAnchor] = useState(value);
  const [synced, setSynced] = useState({ value, view });
  if (synced.value !== value || synced.view !== view) {
    setSynced({ value, view });
    setAnchor(value);
  }
  return [anchor, setAnchor];
}
