/**
 * `@easy-enterprise/ui/file-browser` — Finder-like file manager surface (list / icon views, Finder selection,
 * path bar, search-in-folder, context menu, drag-and-drop upload with folder expansion). The host owns I/O.
 */
export { FileBrowser } from "./file-browser";
export type {
  DroppedFile,
  FileBrowserAction,
  FileBrowserCrumb,
  FileBrowserProps,
  FileBrowserView,
  FileEntry,
  FileEntryKind,
  FileSort,
  FileSortKey,
  UploadLimits,
  FileBrowserUploadRejection,
} from "./types";
export { FILE_BROWSER_LABEL_CATALOG, uploadRejectionText, type FileBrowserLabels } from "./file-browser-labels";
export {
  checkUploadLimits,
  expandDataTransfer,
  expandEntries,
  filesFromInput,
  isUploadRejection,
  type ExpandResult,
  type FsEntryLike,
  type UploadRejectionResult,
} from "./file-drop";
export { filterEntries, formatFileSize, sortEntries } from "./file-browser-model";
