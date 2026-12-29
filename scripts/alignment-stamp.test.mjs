/**
 * 发版印章(scripts/alignment-stamp.mjs)的判定单测:纯函数只喂合成状态;readTreeState 在临时 git 仓库里走真实 git。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { SKIP_STAMP_FLAG, SKIP_STAMP_WARNING, STAMP_DIR, alignmentStampErrors, readTreeState, stampFile } from "./alignment-stamp.mjs";

const TREE = "0123456789abcdef0123456789abcdef01234567";

describe("alignmentStampErrors", () => {
  it("干净工作区 + 有印章 → 通过", () => {
    expect(alignmentStampErrors({ tree: TREE, dirtyFiles: [], stampExists: true })).toEqual([]);
  });

  it("没有印章 → 拒绝,并指出树哈希与该跑的命令", () => {
    const [error] = alignmentStampErrors({ tree: TREE, dirtyFiles: [], stampExists: false });
    expect(error).toContain(TREE.slice(0, 12));
    expect(error).toContain("pnpm gates");
  });

  it("工作区不干净 → 拒绝,即使印章存在", () => {
    const errors = alignmentStampErrors({ tree: TREE, dirtyFiles: [" M src/a.ts", "?? b.ts"], stampExists: true });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("工作区不干净");
    expect(errors[0]).toContain("src/a.ts");
  });

  it("取不到 git 状态 → 拒绝,不当作通过", () => {
    expect(alignmentStampErrors({ tree: null, dirtyFiles: null, stampExists: false })).toHaveLength(1);
    expect(alignmentStampErrors({ tree: TREE, dirtyFiles: null, stampExists: true })).toHaveLength(1);
  });

  it("应急旗标只豁免印章:没有印章也通过", () => {
    expect(alignmentStampErrors({ tree: TREE, dirtyFiles: [], stampExists: false, skipStamp: true })).toEqual([]);
  });

  it("应急旗标不豁免脏工作区:未提交 / 未跟踪文件照样拒绝", () => {
    const errors = alignmentStampErrors({ tree: TREE, dirtyFiles: ["?? scratch.txt"], stampExists: false, skipStamp: true });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("工作区不干净");
    expect(errors[0]).toContain("scratch.txt");
  });

  it("应急旗标不豁免取不到 git 状态", () => {
    expect(alignmentStampErrors({ tree: null, dirtyFiles: null, stampExists: false, skipStamp: true })).toHaveLength(1);
  });

  it("印章文件名按树哈希", () => {
    expect(stampFile(TREE)).toBe(`alignment-${TREE}.ok`);
  });

  it("应急旗标的警告写明旗标名与后果", () => {
    expect(SKIP_STAMP_WARNING).toContain(SKIP_STAMP_FLAG);
    expect(SKIP_STAMP_WARNING).toContain("跳过了「几何巡检在当前提交上通过」的发版核对");
    expect(SKIP_STAMP_WARNING).toContain("pnpm gates");
  });
});

describe("readTreeState", () => {
  const git = (cwd, ...args) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "user.name=alice", "-c", "user.email=alice@example.com", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

  it("读到 HEAD 树哈希、脏文件与印章", () => {
    const repo = mkdtempSync(path.join(tmpdir(), "stamp-test-"));
    try {
      git(repo, "init", "-q", "-b", "main");
      writeFileSync(path.join(repo, ".gitignore"), "node_modules/\n");
      writeFileSync(path.join(repo, "a.txt"), "a\n");
      git(repo, "add", "-A");
      git(repo, "commit", "-q", "-m", "base");
      const tree = git(repo, "rev-parse", "HEAD^{tree}").trim();

      expect(readTreeState(repo)).toEqual({ tree, dirtyFiles: [], stampExists: false });

      mkdirSync(path.join(repo, STAMP_DIR), { recursive: true });
      writeFileSync(path.join(repo, STAMP_DIR, stampFile(tree)), "{}\n");
      expect(readTreeState(repo)).toEqual({ tree, dirtyFiles: [], stampExists: true });

      writeFileSync(path.join(repo, "a.txt"), "changed\n");
      expect(readTreeState(repo).dirtyFiles).toHaveLength(1);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("不是 git 仓库 → 全 null,由判定函数拒绝", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "stamp-nogit-"));
    try {
      expect(readTreeState(dir)).toEqual({ tree: null, dirtyFiles: null, stampExists: false });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
