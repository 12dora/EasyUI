/**
 * `easyui-check-message-keys` 单测:纯函数(拍平 / 差集 / 忽略 / 参数解析 / 报告)+ 端到端
 * (真的 spawn 一次 CLI,在临时目录的 JSON / 模块文案上跑),门禁价值全在退出码与输出上。
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { MAX_LISTED, checkPairs, diffKeys, flattenKeys, formatDiff, isIgnored, parseArgs, parsePair, toCatalogue } from "./check-message-keys.mjs";

const CLI = fileURLToPath(new URL("./check-message-keys.mjs", import.meta.url));

describe("flattenKeys", () => {
  it("嵌套对象拍平成点分 key,结果排序", () => {
    expect(flattenKeys({ b: { y: "1", x: "2" }, a: "3" })).toEqual(["a", "b.x", "b.y"]);
  });

  it("数组按下标,数组里的对象继续展开", () => {
    expect(flattenKeys({ list: ["a", { k: "v" }] })).toEqual(["list.0", "list.1.k"]);
  });

  it("函数 / null / 数字 / 布尔都是叶子", () => {
    expect(flattenKeys({ f: () => "x", n: null, c: 3, b: false })).toEqual(["b", "c", "f", "n"]);
  });

  it("空对象 / 空数组本身算叶子,根上的空对象没有 key", () => {
    expect(flattenKeys({ a: {}, b: [] })).toEqual(["a", "b"]);
    expect(flattenKeys({})).toEqual([]);
  });

  it("可以带前缀", () => {
    expect(flattenKeys({ a: 1 }, "root")).toEqual(["root.a"]);
  });
});

describe("toCatalogue", () => {
  const source = { file: "m.mjs", exportName: "m", locale: "en" };

  it("await Promise、解开 default,返回普通对象", async () => {
    expect(await toCatalogue(Promise.resolve({ a: 1 }), source)).toEqual({ a: 1 });
    expect(await toCatalogue({ default: { a: 1 } }, source)).toEqual({ a: 1 });
    expect(await toCatalogue(Promise.resolve({ default: Promise.resolve({ a: 1 }) }), source)).toEqual({ a: 1 });
    const namespace = Object.defineProperty({ default: { a: 1 }, b: 2 }, Symbol.toStringTag, { value: "Module" });
    expect(await toCatalogue(namespace, source)).toEqual({ a: 1 });
  });

  it("有别的键时 default 只是普通 key,不解包", async () => {
    expect(await toCatalogue({ default: "默认", other: "x" }, source)).toEqual({ default: "默认", other: "x" });
  });

  it("非普通对象 / 空目录 -> 抛带数据源名的错", async () => {
    for (const bad of [undefined, null, new Map(), () => 1, ["a"], "text", 3, {}, { default: undefined }, Object.create({ inherited: 1 })]) {
      await expect(toCatalogue(bad, source)).rejects.toThrow("m.mjs#m:en");
    }
  });
});

describe("diffKeys", () => {
  it("两边各自独有的 key,排序返回", () => {
    expect(diffKeys(["a", "c", "b"], ["b", "e", "d"])).toEqual({ onlyA: ["a", "c"], onlyB: ["d", "e"] });
  });

  it("相同时都为空;接受 Set", () => {
    expect(diffKeys(new Set(["a"]), ["a"])).toEqual({ onlyA: [], onlyB: [] });
  });
});

describe("isIgnored", () => {
  it("前缀同时忽略自身与子孙,不误伤同前缀的兄弟", () => {
    expect(isIgnored("legal", ["legal"])).toBe(true);
    expect(isIgnored("legal.terms.title", ["legal"])).toBe(true);
    expect(isIgnored("legalese", ["legal"])).toBe(false);
  });

  it("尾部的点不影响", () => {
    expect(isIgnored("legal.terms", ["legal."])).toBe(true);
  });

  it("* 只匹配一段,** 匹配任意", () => {
    expect(isIgnored("pages.draft", ["*.draft"])).toBe(true);
    expect(isIgnored("pages.a.draft", ["*.draft"])).toBe(false);
    expect(isIgnored("pages.a.draft", ["**.draft"])).toBe(true);
  });

  it("没有任何模式时不忽略", () => {
    expect(isIgnored("a", [])).toBe(false);
  });
});

describe("parsePair / parseArgs", () => {
  it("两个 JSON 文件", () => {
    expect(parsePair("messages/zh-CN.json,messages/en.json")).toEqual([{ file: "messages/zh-CN.json" }, { file: "messages/en.json" }]);
  });

  it("同一模块取两个 locale", () => {
    expect(parsePair("lib/messages.ts#messages:zh-CN,en")).toEqual([
      { file: "lib/messages.ts", exportName: "messages", locale: "zh-CN" },
      { file: "lib/messages.ts", exportName: "messages", locale: "en" },
    ]);
  });

  it("两个模块各写各的导出与 locale", () => {
    expect(parsePair("a.ts#m:zh-CN,b.ts#m:en")).toEqual([
      { file: "a.ts", exportName: "m", locale: "zh-CN" },
      { file: "b.ts", exportName: "m", locale: "en" },
    ]);
  });

  it("导出名不带 locale 时就是文案对象本身", () => {
    expect(parsePair("a.ts#zh,b.ts#en")).toEqual([
      { file: "a.ts", exportName: "zh" },
      { file: "b.ts", exportName: "en" },
    ]);
  });

  it("不是恰好两个数据源 -> 抛错", () => {
    expect(() => parsePair("only.json")).toThrow("恰好两个");
    expect(() => parsePair("a.json,b.json,c.json")).toThrow("恰好两个");
    expect(() => parsePair("a.json,")).toThrow("恰好两个");
  });

  it("多个 --pair / --ignore 累积", () => {
    const options = parseArgs(["--pair", "a.json,b.json", "--ignore", "x", "--pair", "c.json,d.json", "--ignore", "y.*"]);
    expect(options.pairs).toHaveLength(2);
    expect(options.ignore).toEqual(["x", "y.*"]);
  });

  it("未知参数 / 悬空参数 -> 抛错,不静默", () => {
    expect(() => parseArgs(["--pairs", "a,b"])).toThrow("未知参数");
    expect(() => parseArgs(["--pair"])).toThrow("缺少参数值");
    expect(() => parseArgs(["--ignore", "--pair"])).toThrow("缺少参数值");
  });
});

describe("formatDiff", () => {
  const left = { file: "zh.json" };
  const right = { file: "en.json" };

  it("无差异返回空", () => {
    expect(formatDiff({ left, right, diff: { onlyA: [], onlyB: [] } })).toEqual([]);
  });

  it("两边分别列出并带条数", () => {
    const lines = formatDiff({ left, right, diff: { onlyA: ["a"], onlyB: ["b", "c"] } });
    expect(lines).toEqual(["只在 zh.json 里有(1 个):", "  a", "只在 en.json 里有(2 个):", "  b", "  c"]);
  });

  it(`每边最多列 ${MAX_LISTED} 行,其余只给条数`, () => {
    const keys = Array.from({ length: MAX_LISTED + 7 }, (_, index) => `k${index}`);
    const lines = formatDiff({ left, right, diff: { onlyA: keys, onlyB: [] } });
    expect(lines).toHaveLength(1 + MAX_LISTED + 1);
    expect(lines.at(-1)).toContain("另有 7 个未列出");
    expect(lines[0]).toContain(`${MAX_LISTED + 7} 个`);
  });
});

function fixture(files) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-message-keys-"));
  for (const [rel, content] of Object.entries(files)) {
    writeFileSync(path.join(root, rel), typeof content === "string" ? content : JSON.stringify(content));
  }
  return root;
}

function run(root, args) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: "utf8" });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

const zh = { app: { title: "标题", nav: ["首页", "设置"] }, save: "保存" };

describe("端到端:JSON", () => {

  it("key 完全一致 -> 退出码 0", () => {
    const root = fixture({ "zh.json": zh, "en.json": { app: { title: "Title", nav: ["Home", "Settings"] }, save: "Save" } });
    const { code, output } = run(root, ["--pair", "zh.json,en.json"]);
    expect(code).toBe(0);
    expect(output).toContain("对齐");
  });

  it("两边各有独有 key -> 退出码 1,逐边列出", () => {
    const root = fixture({ "zh.json": zh, "en.json": { app: { title: "Title" }, save: "Save", extra: "x" } });
    const { code, output } = run(root, ["--pair", "zh.json,en.json"]);
    expect(code).toBe(1);
    expect(output).toContain("只在 zh.json 里有(2 个)");
    expect(output).toContain("app.nav.0");
    expect(output).toContain("只在 en.json 里有(1 个)");
    expect(output).toContain("extra");
  });

  it("--ignore 忽略前缀后可以通过", () => {
    const root = fixture({ "zh.json": { ...zh, legal: { a: "1" } }, "en.json": { ...zh, legal: {} } });
    expect(run(root, ["--pair", "zh.json,en.json"]).code).toBe(1);
    expect(run(root, ["--pair", "zh.json,en.json", "--ignore", "legal"]).code).toBe(0);
  });

  it("多个 --pair 任一不齐就失败", () => {
    const root = fixture({ "a.json": { k: 1 }, "b.json": { k: 1 }, "c.json": { k: 1 }, "d.json": { other: 1 } });
    expect(run(root, ["--pair", "a.json,b.json", "--pair", "c.json,d.json"]).code).toBe(1);
  });

});

describe("端到端:模块与错误", () => {
  it("模块导出函数 fn(locale) / 对象 obj[locale]", () => {
    const root = fixture({
      "messages.mjs": `export const messages = (locale) => (locale === "en" ? { a: "A", b: "B" } : { a: "甲", b: "乙" });
export const table = { "zh-CN": { a: 1 }, en: { a: 1, extra: 2 } };`,
    });
    expect(run(root, ["--pair", "messages.mjs#messages:zh-CN,en"]).code).toBe(0);
    const { code, output } = run(root, ["--pair", "messages.mjs#table:zh-CN,en"]);
    expect(code).toBe(1);
    expect(output).toContain("extra");
  });

  it.runIf(process.features.typescript)("TypeScript 模块(Node 类型剥离)", () => {
    const root = fixture({
      "messages.ts": `type Locale = "zh-CN" | "en";
export function messages(locale: Locale): Record<string, string> {
  return locale === "en" ? { a: "A" } : { a: "甲", only: "仅中文" };
}`,
    });
    const { code, output } = run(root, ["--pair", "messages.ts#messages:zh-CN,en"]);
    expect(code).toBe(1);
    expect(output).toContain("only");
  });

  it("文件不存在 / 导出不存在 / 缺 --pair -> 退出码 2", () => {
    const root = fixture({ "zh.json": zh, "messages.mjs": "export const m = {};" });
    expect(run(root, ["--pair", "zh.json,missing.json"]).code).toBe(2);
    expect(run(root, ["--pair", "messages.mjs#nope:zh,en"]).code).toBe(2);
    expect(run(root, []).code).toBe(2);
    expect(run(root, ["--bogus"]).code).toBe(2);
  });

  it("异步加载器(返回 Promise / 模块 default)会被 await 后再比对", () => {
    const root = fixture({
      "messages.mjs": `export const loader = async (locale) => ({ default: locale === "en" ? { a: "A" } : { a: "甲", only: "仅中文" } });
export const plain = (locale) => Promise.resolve(locale === "en" ? { a: "A" } : { a: "甲" });`,
    });
    const bad = run(root, ["--pair", "messages.mjs#loader:zh-CN,en"]);
    expect(bad.code).toBe(1);
    expect(bad.output).toContain("only");
    expect(run(root, ["--pair", "messages.mjs#plain:zh-CN,en"]).code).toBe(0);
  });

  it("取不到文案对象(Map / 函数 / 数组 / 拼错导出名 / 空目录)-> 退出码 2,而不是「对齐」", () => {
    const root = fixture({
      "messages.mjs": `export const asMap = () => new Map([["a", 1]]);
export const fn = () => () => "x";
export const list = () => ["a"];
export const empty = () => ({});
export const table = { "zh-CN": { a: 1 }, en: { a: 1 } };`,
      "a.json": { k: 1 },
      "b.json": { k: 1 },
      "e.json": {},
    });
    for (const exportName of ["asMap", "fn", "list", "empty"]) {
      const { code, output } = run(root, ["--pair", `messages.mjs#${exportName}:zh-CN,en`]);
      expect(code, exportName).toBe(2);
      expect(output).toContain(exportName);
    }
    expect(run(root, ["--pair", "a.json#mesages,b.json#mesages"]).code).toBe(2);
    expect(run(root, ["--pair", "a.json,e.json"]).code).toBe(2);
    expect(run(root, ["--pair", "messages.mjs#table:zh-CN,en"]).code).toBe(0);
  });

  it("checkPairs 可以编程调用", async () => {
    const root = fixture({ "a.json": { k: 1 }, "b.json": { k: 2, z: 3 } });
    const result = await checkPairs({ pairs: [parsePair("a.json,b.json")], ignore: [] }, root);
    expect(result.failed).toBe(true);
    expect(result.lines.join("\n")).toContain("z");
  });
});
