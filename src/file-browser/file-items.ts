/**
 * Contract between the FileBrowser and its two item views (list / icons): what each option renders with
 * and which handlers it wires. Both views share the same listbox semantics and roving tabindex.
 *
 * Rows are memoised: everything a row receives is either a primitive (`selected`, `tabbable`, `index`) or part
 * of `RowShared`, which stays identical between renders (handlers read the latest state through a ref), so a
 * selection change re-renders only the rows whose state changed.
 */
import type { CSSProperties, KeyboardEvent, MouseEvent } from "react";

import type { FileBrowserLabels } from "./file-browser-labels";
import type { FileEntry, FileSort } from "./types";

export interface ItemHandlers {
  onItemClick: (event: MouseEvent<HTMLElement>, entry: FileEntry) => void;
  onItemDoubleClick: (entry: FileEntry) => void;
  onItemContextMenu: (event: MouseEvent<HTMLElement>, entry: FileEntry) => void;
  onItemFocus: (entry: FileEntry) => void;
  /** Touch mode: tapping a folder's name opens it instead of toggling. */
  onNameTap: (event: MouseEvent<HTMLElement>, entry: FileEntry) => void;
}

export interface RowShared {
  handlers: ItemHandlers;
  optionId: (index: number) => string;
  touch: boolean;
  /** Panel `disabled`: folder names lose their touch "open" affordance, taps select the row. */
  locked: boolean;
  compact: boolean;
  labels: FileBrowserLabels;
  testId?: string;
}

export interface RowProps {
  entry: FileEntry;
  index: number;
  selected: boolean;
  tabbable: boolean;
  /** Windowed views: the folder's entry count (`aria-setsize`); undefined when every entry is mounted. */
  setSize?: number;
  /** Windowed views: absolute placement in px (primitives, so memoised rows compare cheaply); left / width only for icon tiles. */
  top?: number;
  left?: number;
  width?: number;
  shared: RowShared;
}

export interface ItemPlace {
  top: number;
  left?: number;
  width?: number;
}

export interface ItemsModel {
  /** Entries in display order (sorted + filtered). */
  entries: readonly FileEntry[];
  selected: ReadonlySet<string>;
  /** The roving tab stop. */
  tabKey: string | null;
  shared: RowShared;
  onListKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
}

export interface ListHeaderModel {
  sort: FileSort;
  onSort: (key: FileSort["key"]) => void;
  allSelected: boolean;
  someSelected: boolean;
  onSelectAll: (checked: boolean) => void;
}

export function listboxProps(model: ItemsModel) {
  const { labels, testId } = model.shared;
  // 漫游 tabindex:DOM 焦点就在选项上,列表本身不取焦点,不写 aria-activedescendant。
  return {
    role: "listbox" as const,
    "aria-multiselectable": true as const,
    "aria-label": labels.listName,
    onKeyDown: model.onListKeyDown,
    "data-test-id": testId ? `${testId}-items` : undefined,
  };
}

/** Per-row props for `map`: the primitives that decide whether a memoised row re-renders. */
export function rowPropsOf(model: ItemsModel, entry: FileEntry, index: number, setSize?: number, place?: ItemPlace): RowProps {
  return { entry, index, selected: model.selected.has(entry.key), tabbable: model.tabKey === entry.key, setSize, ...place, shared: model.shared };
}

function placeStyle({ top, left, width }: RowProps): CSSProperties | undefined {
  if (top === undefined) return undefined;
  return width === undefined ? { position: "absolute", top, left: left ?? 0, right: 0 } : { position: "absolute", top, left: left ?? 0, width };
}

export function optionProps(props: RowProps) {
  const { entry, index, selected, tabbable, setSize, shared } = props;
  const { handlers, testId } = shared;
  return {
    id: shared.optionId(index),
    style: placeStyle(props),
    role: "option" as const,
    "aria-selected": selected,
    // 只挂载了一个窗口时,读屏靠这两项念出「第 n 项,共 m 项」。
    "aria-setsize": setSize,
    "aria-posinset": setSize === undefined ? undefined : index + 1,
    tabIndex: tabbable ? 0 : -1,
    "data-file-key": entry.key,
    "data-file-kind": entry.kind,
    "data-selected": selected ? "" : undefined,
    "data-test-id": testId ? `${testId}-item-${entry.key}` : undefined,
    onClick: (event: MouseEvent<HTMLElement>) => handlers.onItemClick(event, entry),
    onDoubleClick: () => handlers.onItemDoubleClick(entry),
    onContextMenu: (event: MouseEvent<HTMLElement>) => handlers.onItemContextMenu(event, entry),
    onFocus: () => handlers.onItemFocus(entry),
  };
}

/** Item surface: selected wash, hover tint (token-timed colour transition), inset focus ring — library tokens only. */
export const ITEM_STATE_CLASS =
  "cursor-default select-none outline-none transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-paper)] " +
  "hover:bg-ink/[0.04] data-[selected]:bg-action-soft " +
  "focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--amber))]/45";
