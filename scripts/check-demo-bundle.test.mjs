/**
 * `easyui-check-demo-bundle` 单测:参数解析 / 扫描 / 报告(纯函数)+ 端到端(真的 spawn 一次 CLI),
 * 门禁价值全在退出码与输出上。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { DEFAULT_MARKER, MAX_LISTED, UsageError, checkControls, formatHits, listFiles, parseArgs, scanDirs } from "./check-demo-bundle.mjs";

const CLI = fileURLToPath(new URL("./check-demo-bundle.mjs", import.meta.url));

function tempProject(files) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-demo-bundle-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}

function runCli(root, args) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("parseArgs", () => {
  it("--dir / --marker / --expect-in 可重复,--maps 是开关", () => {
    expect(parseArgs(["--dir", "a", "--dir", "b", "--marker", "x", "--expect-in", "d", "--maps"])).toEqual({
      dirs: ["a", "b"],
      markers: ["x"],
      expectIn: ["d"],
      maps: true,
      help: false,
    });
  });

  it("没有参数时全是默认(目录与标记留给 main 兜底)", () => {
    expect(parseArgs([])).toEqual({ dirs: [], markers: [], expectIn: [], maps: false, help: false });
    expect(parseArgs(["-h"]).help).toBe(true);
  });

  it("未知参数 / 缺值抛 UsageError", () => {
    expect(() => parseArgs(["--nope"])).toThrow(UsageError);
    expect(() => parseArgs(["--dir"])).toThrow("--dir 缺少参数值");
    expect(() => parseArgs(["--marker", "--maps"])).toThrow(UsageError);
    expect(() => parseArgs(["--marker", " "])).toThrow(UsageError);
  });
});

describe("listFiles / scanDirs", () => {
  const root = tempProject({
    "out/a.js": `var x="${DEFAULT_MARKER}"`,
    "out/chunks/b.css": "body{}",
    "out/chunks/deep/c.html": `<p>${DEFAULT_MARKER}</p>`,
    "out/d.js.map": `{"sourcesContent":["${DEFAULT_MARKER}"]}`,
    "out/e.woff2": DEFAULT_MARKER,
    "out/f.json": "{}",
    "out/g.TXT": "plain",
  });
  const out = path.join(root, "out");

  it("递归只收文本产物;.map 只在 --maps 时收;二进制不收", () => {
    const names = (maps) => listFiles(out, maps).map((file) => path.relative(out, file).split(path.sep).join("/"));
    expect(names(false)).toEqual(["a.js", "chunks/b.css", "chunks/deep/c.html", "f.json", "g.TXT"]);
    expect(names(true)).toContain("d.js.map");
    expect(names(true)).not.toContain("e.woff2");
  });

  it("命中的文件带上命中的标记,路径相对 cwd;多标记各自判断", () => {
    const result = scanDirs({ dirs: ["out"], markers: [DEFAULT_MARKER, "plain"], maps: false }, root);
    expect(result.scanned).toBe(5);
    expect(result.hits).toEqual([
      { file: "out/a.js", markers: [DEFAULT_MARKER] },
      { file: "out/chunks/deep/c.html", markers: [DEFAULT_MARKER] },
      { file: "out/g.TXT", markers: ["plain"] },
    ]);
  });

  it("--maps 会让源码映射里的原文被发现", () => {
    const { hits } = scanDirs({ dirs: ["out"], markers: [DEFAULT_MARKER], maps: true }, root);
    expect(hits.map((hit) => hit.file)).toContain("out/d.js.map");
  });

  it("目录不存在抛 UsageError", () => {
    expect(() => scanDirs({ dirs: ["missing"], markers: ["x"], maps: false }, root)).toThrow(UsageError);
  });
});

describe("checkControls", () => {
  const root = tempProject({ "demo/a.js": `h="${DEFAULT_MARKER}"`, "demo/b.js": "other-marker", "stripped/a.js": "nothing" });

  it("演示构建里搜得到全部标记 -> 没有失败", () => {
    expect(checkControls({ expectIn: ["demo"], markers: [DEFAULT_MARKER, "other-marker"], maps: false }, root)).toEqual([]);
  });

  it("搜不到(被摇掉 / 目录错)-> 列出目录与缺失的标记", () => {
    expect(checkControls({ expectIn: ["demo", "stripped"], markers: [DEFAULT_MARKER], maps: false }, root)).toEqual([
      { dir: "stripped", missing: [DEFAULT_MARKER] },
    ]);
    expect(checkControls({ expectIn: ["demo"], markers: ["absent"], maps: false }, root)).toEqual([{ dir: "demo", missing: ["absent"] }]);
  });
});

describe("formatHits", () => {
  it("超过上限只列前 MAX_LISTED 个并给总数", () => {
    const hits = Array.from({ length: MAX_LISTED + 3 }, (_, index) => ({ file: `f${index}.js`, markers: ["m"] }));
    const text = formatHits(hits).join("\n");
    expect(text).toContain(`${MAX_LISTED + 3} 个文件`);
    expect(text).toContain("另有 3 个文件未列出");
    expect(text).not.toContain(`f${MAX_LISTED}.js`);
  });
});

describe("CLI 端到端", () => {
  it("干净 -> 退出码 0", () => {
    const root = tempProject({ ".next/static/a.js": "console.log(1)" });
    const result = runCli(root, []);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("正式包干净");
  });

  it("含默认标记 -> 退出码 1,并列出文件", () => {
    const root = tempProject({ ".next/static/chunks/a.js": `x="${DEFAULT_MARKER}"`, ".next/static/b.js": "ok" });
    const result = runCli(root, []);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(".next/static/chunks/a.js");
    expect(result.stderr).not.toContain("b.js");
  });

  it("--marker 覆盖默认标记", () => {
    const root = tempProject({ "dist/a.js": `x="${DEFAULT_MARKER}"`, "dist/b.js": "my-marker" });
    expect(runCli(root, ["--dir", "dist", "--marker", "my-marker"]).status).toBe(1);
    expect(runCli(root, ["--dir", "dist", "--marker", "absent-marker"]).status).toBe(0);
  });

  it("目录不存在 / 目录里没有可扫文件 / 参数错误 -> 退出码 2", () => {
    const root = tempProject({ "empty/a.png": "x" });
    expect(runCli(root, []).status).toBe(2);
    expect(runCli(root, []).stderr).toContain("目录不存在");
    expect(runCli(root, ["--dir", "empty"]).stderr).toContain("没有可扫描的文本文件");
    expect(runCli(root, ["--dir", "empty"]).status).toBe(2);
    expect(runCli(root, ["--bogus"]).status).toBe(2);
  });

  it("--expect-in:演示构建里搜得到才继续扫正式构建", () => {
    const root = tempProject({ "demo/a.js": `x="${DEFAULT_MARKER}"`, "prod/a.js": "clean" });
    const result = runCli(root, ["--dir", "prod", "--expect-in", "demo"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("正式包干净");
  });

  it("--expect-in 搜不到标记 -> 门禁无效,退出码 2(即使正式构建看起来干净)", () => {
    const root = tempProject({ "demo/a.js": "stripped", "prod/a.js": "clean" });
    const result = runCli(root, ["--dir", "prod", "--expect-in", "demo"]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("门禁无效:演示构建里也找不到标记");
  });

  it("--expect-in 目录不存在 -> 退出码 2", () => {
    const root = tempProject({ "prod/a.js": "clean" });
    expect(runCli(root, ["--dir", "prod", "--expect-in", "nope"]).status).toBe(2);
  });

  it("--help 打印用法,退出码 0", () => {
    const result = runCli(tempProject({}), ["--help"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("easyui-check-demo-bundle");
  });
});
