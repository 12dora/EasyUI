"use client";

/**
 * List view (Finder "as list"): sortable column headers name / size / modified / kind; on narrow containers
 * one column with name + secondary line (size · date). Touch mode adds a check mark per row and select-all.
 */
import { memo, type MouseEvent } from "react";

import { Icon } from "../icons/icon";
import { Checkbox } from "../primitives/checkbox";
import { cn } from "../primitives/description-list-classes";
import { EntryGlyph, kindText, modifiedText, secondaryText, sizeText, TouchCheck } from "./file-entry-parts";
import { ITEM_STATE_CLASS, optionProps, type ItemsModel, type ListHeaderModel, type RowProps, type RowShared } from "./file-items";
import { FileItems, type WindowFrame } from "./file-window-view";
import type { FileEntry, FileSort } from "./types";

const COLUMNS = "grid grid-cols-[minmax(0,1fr)_6rem_10.5rem_8rem] items-center gap-x-3";
const COLUMNS_TOUCH = "grid grid-cols-[1.25rem_minmax(0,1fr)_6rem_10.5rem_8rem] items-center gap-x-3";
const ROW_PAD = "px-3 py-[var(--ui-list-row-py)]";

interface HeaderProps {
  model: ItemsModel;
  header: ListHeaderModel;
}

function SortHeader({ model, header, column, label, align }: HeaderProps & { column: FileSort["key"]; label: string; align?: "end" }) {
  const active = header.sort.key === column;
  const { labels, testId } = model.shared;
  const direction = header.sort.dir === "asc" ? labels.sortAscending : labels.sortDescending;
  return (
    <div className={align === "end" ? "flex justify-end" : "flex"}>
      <button
        type="button"
        aria-label={active ? `${label} ${direction}` : label}
        aria-pressed={active}
        data-test-id={testId ? `${testId}-sort-${column}` : undefined}
        onClick={() => header.onSort(column)}
        className="easy-hit inline-flex items-center gap-1 rounded-[var(--radius-control)] text-caption text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--amber))]/45"
      >
        {label}
        {active ? <Icon glyph={header.sort.dir === "asc" ? "chevronUp" : "chevronDown"} size={14} /> : null}
      </button>
    </div>
  );
}

function SelectAll({ model, header }: HeaderProps) {
  return (
    <Checkbox
      aria-label={model.shared.labels.selectAll}
      checked={header.allSelected}
      ref={(node) => {
        if (node) node.indeterminate = header.someSelected && !header.allSelected;
      }}
      onChange={(event) => header.onSelectAll(event.currentTarget.checked)}
      testId={model.shared.testId ? `${model.shared.testId}-select-all` : undefined}
    />
  );
}

function ListHeader({ model, header }: HeaderProps) {
  const { labels, touch, compact } = model.shared;
  if (compact) {
    if (!touch) return null;
    return (
      <div className={cn("sticky top-0 z-[1] flex items-center gap-2 border-b border-hairline bg-paper", ROW_PAD)} data-file-no-marquee="" data-part="file-list-header">
        <SelectAll model={model} header={header} />
        <span className="text-caption text-ink-soft">{labels.selectAll}</span>
      </div>
    );
  }
  return (
    <div className={cn(touch ? COLUMNS_TOUCH : COLUMNS, "sticky top-0 z-[1] min-h-7 border-b border-hairline bg-paper", ROW_PAD)} data-file-no-marquee="" data-part="file-list-header">
      {touch ? <SelectAll model={model} header={header} /> : null}
      <SortHeader model={model} header={header} column="name" label={labels.colName} />
      <SortHeader model={model} header={header} column="size" label={labels.colSize} align="end" />
      <SortHeader model={model} header={header} column="modified" label={labels.colModified} />
      <div className="text-caption text-ink-soft">
        {labels.colKind}
      </div>
    </div>
  );
}

function EntryName({ shared, entry }: { shared: RowShared; entry: FileEntry }) {
  const tappable = shared.touch && !shared.locked && entry.kind === "dir";
  return (
    <span
      className={cn("min-w-0 truncate text-body text-ink", tappable ? "underline-offset-2 hover:underline" : undefined)}
      title={entry.name}
      data-part="file-name"
      onClick={tappable ? (event: MouseEvent<HTMLElement>) => shared.handlers.onNameTap(event, entry) : undefined}
    >
      {entry.name}
    </span>
  );
}

/** Windowed rows share one height, so a row without a secondary line keeps an empty one. */
function SecondaryLine({ text, reserve }: { text: string; reserve: boolean }) {
  if (text) return <span className="truncate text-caption text-ink-faint">{text}</span>;
  return reserve ? <span aria-hidden="true" className="text-caption">{"\u00a0"}</span> : null;
}

const CompactRow = memo(function CompactRow(props: RowProps) {
  const { entry, shared, selected, setSize } = props;
  return (
    <div {...optionProps(props)} className={cn("flex items-center gap-3", ROW_PAD, "min-h-11", ITEM_STATE_CLASS)}>
      {shared.touch ? <TouchCheck checked={selected} entry={entry} labels={shared.labels} /> : null}
      <EntryGlyph entry={entry} />
      <div className="flex min-w-0 flex-1 flex-col">
        <EntryName shared={shared} entry={entry} />
        <SecondaryLine text={secondaryText(entry)} reserve={setSize !== undefined} />
      </div>
    </div>
  );
});

/** Only the glyph and the name block a marquee start; the rest of the row is blank space a drag can start on. */
const WideRow = memo(function WideRow(props: RowProps) {
  const { entry, shared, selected } = props;
  return (
    <div {...optionProps(props)} className={cn(shared.touch ? COLUMNS_TOUCH : COLUMNS, ROW_PAD, "min-h-8", ITEM_STATE_CLASS)}>
      {shared.touch ? <TouchCheck checked={selected} entry={entry} labels={shared.labels} /> : null}
      <span className="flex min-w-0 items-center gap-2">
        <EntryGlyph entry={entry} />
        <EntryName shared={shared} entry={entry} />
      </span>
      <span className="truncate text-right text-body tabular-nums text-ink-soft">{sizeText(entry)}</span>
      <span className="truncate text-body tabular-nums text-ink-soft">{modifiedText(entry)}</span>
      <span className="truncate text-body text-ink-soft">{kindText(entry, shared.labels)}</span>
    </div>
  );
});

export function FileListView({ model, header, frame }: HeaderProps & { frame: WindowFrame }) {
  const Row = model.shared.compact ? CompactRow : WideRow;
  return (
    <div className="flex min-w-0 flex-col" data-file-view="list">
      <ListHeader model={model} header={header} />
      <FileItems model={model} frame={frame} mode="list" Item={Row} className="flex flex-col outline-none" windowedClassName="outline-none" />
    </div>
  );
}
