"use client";

/** Icon view (Finder "as icons"): a wrapping grid of large glyph tiles with a two-line name. */
import { memo } from "react";

import { cn } from "../primitives/description-list-classes";
import { EntryGlyph, TouchCheck } from "./file-entry-parts";
import { ITEM_STATE_CLASS, optionProps, type ItemsModel, type RowProps } from "./file-items";
import { FileItems, type WindowFrame } from "./file-window-view";

const GRID_CLASS = "grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] content-start gap-1 p-2 outline-none";

/** In a windowed grid every row has one height, so each name reserves its two lines. */
const Tile = memo(function Tile(props: RowProps) {
  const { entry, shared, selected, setSize } = props;
  const tappable = shared.touch && !shared.locked && entry.kind === "dir";
  return (
    <div
      {...optionProps(props)}
      className={cn("relative flex flex-col items-center gap-1 rounded-[var(--radius-control)] px-1 pb-2 pt-3", ITEM_STATE_CLASS)}
    >
      {shared.touch ? (
        <span className="absolute left-1 top-1">
          <TouchCheck checked={selected} entry={entry} labels={shared.labels} />
        </span>
      ) : null}
      <EntryGlyph entry={entry} large />
      <span
        className={cn("line-clamp-2 w-full break-all text-center text-caption text-ink", setSize === undefined ? undefined : "min-h-[2lh]")}
        title={entry.name}
        data-part="file-name"
        onClick={tappable ? (event) => shared.handlers.onNameTap(event, entry) : undefined}
      >
        {entry.name}
      </span>
    </div>
  );
});

export function FileIconView({ model, frame }: { model: ItemsModel; frame: WindowFrame }) {
  return <FileItems model={model} frame={frame} mode="icons" Item={Tile} className={GRID_CLASS} windowedClassName="gap-1 p-2 outline-none" viewAttr="icons" />;
}

/** Items per grid row: the windowed grid states it, otherwise measured from layout (1 when nothing is laid out). */
export function gridColumns(list: HTMLElement | null): number {
  const stated = Number(list?.dataset.fileColumns);
  if (stated > 0) return stated;
  const items = list?.querySelectorAll<HTMLElement>("[data-file-key]");
  if (!items?.length) return 1;
  const top = items[0]!.offsetTop;
  let columns = 0;
  for (const item of items) {
    if (item.offsetTop !== top) break;
    columns += 1;
  }
  return Math.max(1, columns);
}
