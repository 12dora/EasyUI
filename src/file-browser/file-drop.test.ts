// @vitest-environment happy-dom
/**
 * User risk: a dropped folder loses its sub-folders (readEntries returns only the first batch), relative paths
 * are wrong, or dropping a huge / very deep tree freezes the tab instead of being rejected.
 */
import { describe, expect, it } from "vitest";

import { checkUploadLimits, expandDataTransfer, expandEntries, filesFromInput, isUploadRejection, type FsEntryLike } from "./file-drop";

function fileEntry(name: string): FsEntryLike {
  return { isFile: true, isDirectory: false, name, file: (ok) => ok(new File(["x"], name)) };
}

/** Directory whose reader hands out children in batches of `batch` (browsers cap a batch at ~100). */
function dirEntry(name: string, children: FsEntryLike[], batch = 2): FsEntryLike {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let offset = 0;
      return {
        readEntries: (ok) => {
          const slice = children.slice(offset, offset + batch);
          offset += slice.length;
          setTimeout(() => ok(slice), 0);
        },
      };
    },
  };
}

function chain(depth: number): FsEntryLike {
  let node: FsEntryLike = fileEntry("leaf.txt");
  for (let level = depth; level >= 1; level -= 1) node = dirEntry(`d${level}`, [node]);
  return node;
}

describe("expandEntries", () => {
  it("walks every batch and keeps relative folders", async () => {
    const tree = dirEntry("photos", [fileEntry("a.jpg"), fileEntry("b.jpg"), fileEntry("c.jpg"), dirEntry("2025", [fileEntry("d.jpg")])]);
    const result = await expandEntries([fileEntry("top.txt"), tree]);
    expect(isUploadRejection(result)).toBe(false);
    const flat = (result as { file: File; relativeDir: string }[]).map((item) => `${item.relativeDir}|${item.file.name}`);
    expect(flat).toEqual(["|top.txt", "photos|a.jpg", "photos|b.jpg", "photos|c.jpg", "photos/2025|d.jpg"]);
  });

  it("rejects too many files", async () => {
    const tree = dirEntry("many", [fileEntry("1"), fileEntry("2"), fileEntry("3")]);
    expect(await expandEntries([tree], { maxFiles: 2 })).toEqual({ rejected: "too_many_files" });
    expect(isUploadRejection(await expandEntries([tree], { maxFiles: 3 }))).toBe(false);
  });

  it("rejects trees deeper than maxDepth", async () => {
    expect(await expandEntries([chain(3)], { maxDepth: 2 })).toEqual({ rejected: "too_deep" });
    const ok = await expandEntries([chain(2)], { maxDepth: 2 });
    expect(ok).toEqual([{ file: expect.any(File), relativeDir: "d1/d2" }]);
  });
});

describe("expandDataTransfer", () => {
  it("captures entries from items", async () => {
    const items = [{ kind: "file", webkitGetAsEntry: () => dirEntry("docs", [fileEntry("x.md")]) }];
    const dt = { items, files: [] } as unknown as DataTransfer;
    expect(await expandDataTransfer(dt)).toEqual([{ file: expect.any(File), relativeDir: "docs" }]);
  });

  it("falls back to the flat file list without the entries API", async () => {
    const file = new File(["x"], "plain.txt");
    const dt = { items: [{ kind: "file" }], files: [file] } as unknown as DataTransfer;
    expect(await expandDataTransfer(dt)).toEqual([{ file, relativeDir: "" }]);
    expect(await expandDataTransfer(dt, { maxFiles: 0 })).toEqual({ rejected: "too_many_files" });
  });
});

describe("pickers", () => {
  it("filesFromInput derives relativeDir from webkitRelativePath", () => {
    const nested = new File(["x"], "a.jpg");
    Object.defineProperty(nested, "webkitRelativePath", { value: "photos/2025/a.jpg" });
    const plain = new File(["x"], "b.txt");
    expect(filesFromInput([nested, plain]).map((item) => item.relativeDir)).toEqual(["photos/2025", ""]);
  });

  it("checkUploadLimits applies the same guards", () => {
    const files = [{ file: new File(["x"], "a"), relativeDir: "a/b/c" }];
    expect(checkUploadLimits(files, { maxDepth: 2 })).toEqual({ rejected: "too_deep" });
    expect(checkUploadLimits(files, { maxFiles: 0 })).toEqual({ rejected: "too_many_files" });
    expect(checkUploadLimits(files)).toBeNull();
  });
});
