/**
 * Public types of the FileBrowser (pure data, server-safe).
 * The component is data-source agnostic: the host owns listing, upload and download I/O.
 */
import type { ReactNode } from "react";

import type { IconGlyph } from "../icons/glyphs";
import type { UiLocale } from "../label-locale";
import type { FileBrowserLabels } from "./file-browser-labels";

export type FileEntryKind = "dir" | "file" | "link" | "other";

export interface FileEntry {
  /** Stable key, unique inside one directory listing (usually the full path). */
  key: string;
  name: string;
  kind: FileEntryKind;
  /** Full pinyin of `name` (e.g. `caiwubaobiao`) for in-folder search; the host supplies it, there is no client dictionary. */
  namePinyin?: string | null;
  /** Pinyin initials of `name` (e.g. `cwbb`). */
  namePinyinInitials?: string | null;
  /** Bytes; `null` / missing = unknown (folders usually have none). */
  size?: number | null;
  modified?: string | Date | null;
  /** Host extras shown nowhere by default. */
  meta?: Record<string, unknown>;
}

export interface FileBrowserCrumb {
  label: string;
  path: string;
}

export interface FileBrowserAction {
  key: string;
  label: string;
  icon?: IconGlyph;
  /** Shown as a toolbar button; the others go into the toolbar "more" menu. */
  primary?: boolean;
  danger?: boolean;
  /** Enabled for this selection; a string = disabled with that reason (shown via blockedReason). Missing = always enabled. */
  enabled?: (selection: readonly FileEntry[]) => boolean | string;
  onRun: (selection: readonly FileEntry[]) => void | Promise<void>;
  /** Also show in the row context menu (default true). */
  context?: boolean;
}

export interface DroppedFile {
  file: File;
  /** Relative dir inside the dropped / picked folder, "" for top-level files, e.g. "photos/2025". */
  relativeDir: string;
}

export type FileBrowserView = "list" | "icons";

/** `read_failed`: a dropped entry could not be read (revoked permission, file vanished); nothing is uploaded. */
export type FileBrowserUploadRejection = "too_many_files" | "too_deep" | "read_failed";

export interface UploadLimits {
  /** Max files after folder expansion (default 5000). */
  maxFiles?: number;
  /** Max folder depth below the dropped item (default 32). */
  maxDepth?: number;
}

export type FileSortKey = "name" | "size" | "modified";

export interface FileSort {
  key: FileSortKey;
  dir: "asc" | "desc";
}

export interface FileBrowserProps {
  path: string;
  crumbs: readonly FileBrowserCrumb[];
  entries: readonly FileEntry[];
  loading?: boolean;
  /**
   * Panel locked (e.g. while the host's listing request is in flight): navigation (crumbs, open folder, up, history),
   * opening files, drop / upload and the search box are inert; selection and host actions stay available.
   */
  disabled?: boolean;
  error?: ReactNode;
  truncatedNotice?: ReactNode;
  emptyText?: ReactNode;
  /** Crumbs, opening a folder, up and history all go through here. */
  onNavigate: (path: string) => void;
  /** Enables the "up" button, Backspace and Cmd+Up. */
  parentPath?: string | null;
  /** Controlled selection; omit for uncontrolled. */
  selectedKeys?: readonly string[];
  onSelectionChange?: (keys: string[]) => void;
  /** Toolbar (primary ones as buttons, rest in a "more" ActionMenu) + context menu. */
  actions?: readonly FileBrowserAction[];
  /** Double-click / Enter on a file or link; in touch mode a tap on a file while nothing is selected. */
  onOpenFile?: (entry: FileEntry) => void;
  /** Enables the upload buttons and the drop zone overlay. */
  onUpload?: (files: DroppedFile[]) => void;
  uploadLimits?: UploadLimits;
  /** Upload refused before anything was sent; without it the browser shows `uploadRejectionText` as an error toast. */
  onUploadRejected?: (reason: FileBrowserUploadRejection) => void;
  onRefresh?: () => void;
  onCreateFolder?: () => void;
  /** Controlled view; default list (uncontrolled ok). */
  view?: FileBrowserView;
  onViewChange?: (view: FileBrowserView) => void;
  /** Body scroll area height; default fills the parent (flex). */
  height?: number | string;
  /**
   * Touch mode (checkbox per row + select-all). Tapping the check mark, or any row once something is selected, toggles;
   * with nothing selected a tap opens a file (`onOpenFile`) and a folder's name opens the folder. Default follows `(pointer: coarse)`.
   * Hosts and tests may force it.
   */
  touch?: boolean;
  testId?: string;
  labels?: Partial<FileBrowserLabels>;
  locale?: UiLocale;
  className?: string;
}
