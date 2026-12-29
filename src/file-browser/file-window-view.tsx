"use client";

/**
 * The listbox of both item views. Small folders mount every option in flow; above `FILE_WINDOW_THRESHOLD` the same
 * element windows them (see `file-window.ts`). Both modes render the same listbox element with options as direct
 * children keyed by entry, so crossing the threshold (a refresh adding the 101st entry) keeps the focused option.
 */
import { useLayoutEffect, useRef, type ComponentType, type RefObject } from "react";

import { listboxProps, rowPropsOf, type ItemPlace, type ItemsModel, type RowProps } from "./file-items";
import {
  FILE_WINDOW_THRESHOLD,
  fallbackItemHeight,
  mountedRows,
  useWindowMetrics,
  visibleRows,
  windowBoxes,
  windowLayout,
  type GeometryRef,
  type WindowLayout,
  type WindowMetrics,
  type WindowMode,
} from "./file-window";
import type { FileEntry } from "./types";

/** What the views need from the browser body to window: the scroller and the marquee geometry slot. */
export interface WindowFrame {
  bodyRef: RefObject<HTMLElement | null>;
  geometryRef: GeometryRef;
}

interface FileItemsProps {
  model: ItemsModel;
  frame: WindowFrame;
  mode: WindowMode;
  Item: ComponentType<RowProps>;
  /** Listbox class in flow (small folders) and while windowed. */
  className: string;
  windowedClassName: string;
  viewAttr?: string;
}

/** Absolute box of one option: list rows span the width, icon tiles sit in their grid cell. */
function itemPlace(index: number, layout: WindowLayout, mode: WindowMode): ItemPlace {
  const row = Math.floor(index / layout.columns);
  const top = layout.pad + row * layout.stride;
  if (mode === "list") return { top };
  const column = index % layout.columns;
  return { top, left: layout.pad + column * (layout.columnWidth + layout.gap), width: layout.columnWidth };
}

/** Mounted entry indexes, ascending: whole rows of the window plus the row of the roving tab stop. */
function mountedIndexes(rows: readonly number[], columns: number, count: number): number[] {
  const indexes: number[] = [];
  for (const row of rows) for (let index = row * columns; index < Math.min(count, (row + 1) * columns); index += 1) indexes.push(index);
  return indexes;
}

/** Keeps the marquee's geometry slot pointing at the latest layout (null in flow: the marquee measures the DOM). */
function useGeometry(ref: GeometryRef, windowed: boolean, entries: readonly FileEntry[], metrics: WindowMetrics, layout: WindowLayout): void {
  useLayoutEffect(() => {
    ref.current = windowed ? () => windowBoxes(entries.map((entry) => entry.key), metrics, layout) : null;
  });
  useLayoutEffect(
    () => () => {
      ref.current = null;
    },
    [ref],
  );
}

function windowedIndexes(model: ItemsModel, metrics: WindowMetrics, layout: WindowLayout): number[] {
  const { entries } = model;
  const pinned = model.tabKey === null ? -1 : entries.findIndex((entry) => entry.key === model.tabKey);
  const rows = mountedRows(visibleRows(metrics, layout), pinned < 0 ? -1 : Math.floor(pinned / layout.columns));
  return mountedIndexes(rows, layout.columns, entries.length);
}

export function FileItems({ model, frame, mode, Item, className, windowedClassName, viewAttr }: FileItemsProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const { entries } = model;
  const windowed = entries.length > FILE_WINDOW_THRESHOLD;
  const metrics = useWindowMetrics({ active: windowed, mode, bodyRef: frame.bodyRef, listRef });
  const layout = windowLayout(metrics, entries.length, mode, fallbackItemHeight(mode, model.shared.compact));
  useGeometry(frame.geometryRef, windowed, entries, metrics, layout);
  return (
    <div
      ref={listRef}
      {...listboxProps(model)}
      className={windowed ? windowedClassName : className}
      style={windowed ? { position: "relative", height: layout.height } : undefined}
      data-file-view={viewAttr}
      data-file-window={windowed ? "" : undefined}
      data-file-columns={windowed ? layout.columns : undefined}
    >
      {windowed
        ? windowedIndexes(model, metrics, layout).map((index) => (
            <Item key={entries[index]!.key} {...rowPropsOf(model, entries[index]!, index, entries.length, itemPlace(index, layout, mode))} />
          ))
        : entries.map((entry, index) => <Item key={entry.key} {...rowPropsOf(model, entry, index)} />)}
    </div>
  );
}
