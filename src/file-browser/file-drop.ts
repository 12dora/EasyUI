/**
 * Turning a drop (DataTransfer) or a file picker (FileList) into a flat `DroppedFile[]` with relative folders.
 *
 * Folder drops use the File and Directory Entries API (`webkitGetAsEntry`): directories are read with
 * `readEntries` in batches until an empty batch (browsers return at most ~100 per call). Expansion is guarded
 * by `maxFiles` / `maxDepth` so a dropped home folder cannot freeze the tab.
 */
import type { DroppedFile, UploadLimits, FileBrowserUploadRejection } from "./types";

const DEFAULT_UPLOAD_MAX_FILES = 5000;
const DEFAULT_UPLOAD_MAX_DEPTH = 32;

export interface UploadRejectionResult {
  rejected: FileBrowserUploadRejection;
}

export type ExpandResult = DroppedFile[] | UploadRejectionResult;

export function isUploadRejection(result: ExpandResult): result is UploadRejectionResult {
  return !Array.isArray(result);
}

/** Minimal structural view of FileSystemEntry (keeps the helper testable with fake trees). */
export interface FsEntryLike {
  readonly isFile: boolean;
  readonly isDirectory: boolean;
  readonly name: string;
  file?: (success: (file: File) => void, failure?: (error: unknown) => void) => void;
  createReader?: () => { readEntries: (success: (entries: FsEntryLike[]) => void, failure?: (error: unknown) => void) => void };
}

interface ResolvedLimits {
  maxFiles: number;
  maxDepth: number;
}

function resolveLimits(limits: UploadLimits | undefined): ResolvedLimits {
  return { maxFiles: limits?.maxFiles ?? DEFAULT_UPLOAD_MAX_FILES, maxDepth: limits?.maxDepth ?? DEFAULT_UPLOAD_MAX_DEPTH };
}

class LimitExceeded extends Error {
  constructor(readonly reason: FileBrowserUploadRejection) {
    super(reason);
  }
}

function joinDir(dir: string, name: string): string {
  return dir ? `${dir}/${name}` : name;
}

function readFile(entry: FsEntryLike): Promise<File> {
  return new Promise((resolve, reject) => {
    if (!entry.file) reject(new Error("not a file entry"));
    else entry.file(resolve, reject);
  });
}

/** All children of a directory: `readEntries` is called until it returns an empty batch. */
async function readAllChildren(entry: FsEntryLike): Promise<FsEntryLike[]> {
  const reader = entry.createReader?.();
  if (!reader) return [];
  const children: FsEntryLike[] = [];
  for (;;) {
    const batch = await new Promise<FsEntryLike[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return children;
    children.push(...batch);
  }
}

interface WalkContext {
  limits: ResolvedLimits;
  out: DroppedFile[];
  /** 放弃这次展开(卸载 / 又一次落下):下一步读取前抛出,不再继续遍历。 */
  signal?: AbortSignal;
}

async function walk(entry: FsEntryLike, dir: string, depth: number, ctx: WalkContext): Promise<void> {
  ctx.signal?.throwIfAborted();
  if (entry.isFile) {
    if (ctx.out.length >= ctx.limits.maxFiles) throw new LimitExceeded("too_many_files");
    ctx.out.push({ file: await readFile(entry), relativeDir: dir });
    return;
  }
  if (!entry.isDirectory) return;
  if (depth > ctx.limits.maxDepth) throw new LimitExceeded("too_deep");
  const inner = joinDir(dir, entry.name);
  for (const child of await readAllChildren(entry)) await walk(child, inner, depth + 1, ctx);
}

/** Expands already-captured top-level entries (exported for tests and for hosts with their own drop targets). */
export async function expandEntries(entries: readonly FsEntryLike[], limits?: UploadLimits, signal?: AbortSignal): Promise<ExpandResult> {
  const ctx: WalkContext = { limits: resolveLimits(limits), out: [], signal };
  try {
    for (const entry of entries) await walk(entry, "", 1, ctx);
  } catch (error) {
    if (error instanceof LimitExceeded) return { rejected: error.reason };
    throw error;
  }
  return ctx.out;
}

/** `webkitGetAsEntry` seen structurally (the DOM typings return FileSystemEntry; tests pass fakes). */
interface EntryGetter {
  webkitGetAsEntry?: () => FsEntryLike | null;
}

/**
 * Captures the entries synchronously (the DataTransfer is emptied once the drop handler returns), then expands
 * folders. Browsers without the entries API fall back to the flat `files` list.
 * `signal` abandons the walk (rejects with the abort reason) between reads.
 */
export function expandDataTransfer(dt: DataTransfer, limits?: UploadLimits, signal?: AbortSignal): Promise<ExpandResult> {
  const items = Array.from(dt.items ?? []).filter((item) => item.kind === "file");
  const entries = items.map((item) => (item as unknown as EntryGetter).webkitGetAsEntry?.() ?? null);
  if (items.length && entries.every((entry): entry is FsEntryLike => entry !== null)) return expandEntries(entries, limits, signal);
  const files = Array.from(dt.files ?? []).map((file) => ({ file, relativeDir: "" }));
  return Promise.resolve(checkUploadLimits(files, limits) ?? files);
}

/** File inputs (incl. `webkitdirectory`): `webkitRelativePath` "photos/2025/a.jpg" → relativeDir "photos/2025". */
export function filesFromInput(files: FileList | readonly File[]): DroppedFile[] {
  return Array.from(files).map((file) => {
    const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
    const slash = relative.lastIndexOf("/");
    return { file, relativeDir: slash > 0 ? relative.slice(0, slash) : "" };
  });
}

/** The same guards for picker results (folder depth counts the picked folder itself as level 1). */
export function checkUploadLimits(files: readonly DroppedFile[], limits?: UploadLimits): UploadRejectionResult | null {
  const { maxFiles, maxDepth } = resolveLimits(limits);
  if (files.length > maxFiles) return { rejected: "too_many_files" };
  const deepest = files.reduce((max, item) => Math.max(max, item.relativeDir ? item.relativeDir.split("/").length : 0), 0);
  return deepest > maxDepth ? { rejected: "too_deep" } : null;
}
