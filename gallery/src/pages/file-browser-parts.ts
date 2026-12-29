import type { DroppedFile, FileBrowserCrumb, FileEntry } from "@easy-enterprise/ui/file-browser";

/*
 * In-memory file tree for the FileBrowser gallery page: paths are keys, a folder's children are the nodes whose
 * parent is that path. Upload creates the intermediate folders of `relativeDir`.
 */

export interface FakeNode extends FileEntry {
  parent: string | null;
}

export type FakeTree = Readonly<Record<string, FakeNode>>;

export const ROOT = "/";

function joinPath(dir: string, name: string): string {
  return dir === ROOT ? `/${name}` : `${dir}/${name}`;
}

function node(parent: string, name: string, kind: FileEntry["kind"], size?: number, modified = "2026-11-12 09:30"): FakeNode {
  return { key: joinPath(parent, name), name, kind, size, modified, parent };
}

const SEED: FakeNode[] = [
  { key: ROOT, name: "根目录", kind: "dir", parent: null },
  node(ROOT, "etc", "dir"),
  node(ROOT, "home", "dir"),
  node(ROOT, "usr", "dir"),
  node(ROOT, "var", "dir"),
  node(ROOT, "readme.txt", "file", 2_310),
  node("/etc", "nginx", "dir"),
  node("/etc", "hosts", "file", 412),
  node("/etc/nginx", "nginx.conf", "file", 3_120),
  node("/home", "ops", "dir"),
  node("/home/ops", "备份-2026-11.tar.gz", "file", 482_113_024, "2026-11-01 02:10"),
  { ...node("/home/ops", "部署记录.md", "file", 18_340), namePinyin: "bushujilu", namePinyinInitials: "bsjl" },
  node("/home/ops", "截图1.png", "file", 1_204_000),
  node("/home/ops", "截图10.png", "file", 990_120),
  node("/home/ops", "截图2.png", "file", 1_002_000),
  node("/home/ops", "current", "link"),
  node("/var", "log", "dir"),
  node("/usr", "lib", "dir"),
  // Large folder: the views window their rows above 100 entries.
  ...Array.from({ length: 2000 }, (_, i) => node("/usr/lib", `lib${["ssl", "z", "curl", "xml2", "png"][i % 5]}-${i + 1}.so`, "file", 8_192 + i * 64)),
  ...Array.from({ length: 40 }, (_, i) => node("/var/log", `app-${i + 1}.log`, "file", 4_096 * (i + 1), `2026-11-${String((i % 18) + 1).padStart(2, "0")} 08:00`)),
];

export const SEED_TREE: FakeTree = Object.fromEntries(SEED.map((item) => [item.key, item]));

export function childrenOf(tree: FakeTree, path: string): FileEntry[] {
  return Object.values(tree).filter((item) => item.parent === path);
}

export function crumbsOf(tree: FakeTree, path: string): FileBrowserCrumb[] {
  const crumbs: FileBrowserCrumb[] = [];
  for (let at: string | null = path; at !== null; at = tree[at]?.parent ?? null) crumbs.unshift({ label: tree[at]?.name ?? at, path: at });
  return crumbs;
}

/** Removes the given keys and everything below them. */
export function removeKeys(tree: FakeTree, keys: readonly string[]): FakeTree {
  const gone = (key: string) => keys.some((root) => key === root || key.startsWith(`${root}/`));
  return Object.fromEntries(Object.entries(tree).filter(([key]) => !gone(key)));
}

export function addFolder(tree: FakeTree, parent: string): FakeTree {
  let name = "新建文件夹";
  for (let n = 2; tree[joinPath(parent, name)]; n += 1) name = `新建文件夹 ${n}`;
  const folder = node(parent, name, "dir", undefined, "2026-11-18 10:00");
  return { ...tree, [folder.key]: folder };
}

function ensureDirs(tree: Record<string, FakeNode>, parent: string, relativeDir: string): string {
  let at = parent;
  for (const part of relativeDir.split("/").filter(Boolean)) {
    const next = joinPath(at, part);
    if (!tree[next]) tree[next] = node(at, part, "dir", undefined, "2026-11-18 10:00");
    at = next;
  }
  return at;
}

export function addUploads(tree: FakeTree, parent: string, files: readonly DroppedFile[]): FakeTree {
  const next: Record<string, FakeNode> = { ...tree };
  for (const { file, relativeDir } of files) {
    const dir = ensureDirs(next, parent, relativeDir);
    const created = node(dir, file.name, "file", file.size, "2026-11-18 10:00");
    next[created.key] = created;
  }
  return next;
}
