"use client";

/** Small shared pieces of one file entry: glyph, kind text, size / date text and the touch check mark. */
import { formatDateTime } from "../format-date";
import { Icon } from "../icons/icon";
import type { IconGlyph } from "../icons/glyphs";
import { cn } from "../primitives/description-list-classes";
import { fileExtension, formatFileSize } from "./file-browser-model";
import { formatFileLabel, type FileBrowserLabels } from "./file-browser-labels";
import type { FileEntry } from "./types";

const IMAGE_EXT = new Set(["PNG", "JPG", "JPEG", "GIF", "WEBP", "BMP", "SVG", "TIF", "TIFF", "HEIC", "ICO"]);
const CODE_EXT = new Set(["JS", "TS", "TSX", "JSX", "PY", "SH", "PS1", "JSON", "YAML", "YML", "XML", "HTML", "CSS", "SQL", "C", "H", "CPP", "GO", "RS", "JAVA", "CONF", "INI", "TOML"]);

export function entryGlyph(entry: FileEntry): IconGlyph {
  if (entry.kind === "dir") return "folder";
  if (entry.kind === "link") return "link";
  const ext = fileExtension(entry.name);
  if (IMAGE_EXT.has(ext)) return "image";
  if (CODE_EXT.has(ext)) return "code";
  return "file";
}

/** Folders are tinted with the accent so they stand out like in Finder; files stay ink-soft. */
export function EntryGlyph({ entry, large = false }: { entry: FileEntry; large?: boolean }) {
  const tone = entry.kind === "dir" ? "text-amber" : "text-ink-soft";
  return <Icon glyph={entryGlyph(entry)} size={large ? 20 : 16} strokeWidth={large ? 1.25 : undefined} className={cn(tone, large ? "size-10" : undefined)} />;
}

export function kindText(entry: FileEntry, labels: FileBrowserLabels): string {
  if (entry.kind === "dir") return labels.kindDir;
  if (entry.kind === "link") return labels.kindLink;
  if (entry.kind === "other") return labels.kindOther;
  const ext = fileExtension(entry.name);
  return ext ? formatFileLabel(labels.kindFileExt, { ext }) : labels.kindFile;
}

/** Size column: folders show a dash (their size is unknown without a walk). */
export function sizeText(entry: FileEntry): string {
  return entry.kind === "dir" ? "—" : formatFileSize(entry.size);
}

export function modifiedText(entry: FileEntry): string {
  return formatDateTime(entry.modified ?? null);
}

/** Phone / touch secondary line: "12.4 MB · 2026-11-18 09:30". */
export function secondaryText(entry: FileEntry): string {
  const parts = entry.kind === "dir" ? [] : [formatFileSize(entry.size)];
  if (entry.modified) parts.push(modifiedText(entry));
  return parts.join(" · ");
}

/**
 * Check mark of touch mode. A named checkbox so a screen reader can start a selection without opening the file
 * (a double-tap on the option itself opens it); the click bubbles to the option, whose handler toggles.
 */
export function TouchCheck({ checked, entry, labels }: { checked: boolean; entry: FileEntry; labels: FileBrowserLabels }) {
  return (
    <span
      role="checkbox"
      aria-checked={checked}
      aria-label={formatFileLabel(labels.selectItem, { name: entry.name })}
      data-part="file-check"
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded-sm border",
        checked ? "border-action bg-action text-on-action" : "border-hairline-strong bg-paper",
      )}
    >
      {checked ? <Icon glyph="check" size={14} /> : null}
    </span>
  );
}
