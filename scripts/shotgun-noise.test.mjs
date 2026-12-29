/**
 * 霰弹门禁的检测器噪声(shotgun-noise.mjs):内置噪声(每条判定都有「是噪声 / 不是噪声」两条)、
 * 测试辅助文件不扫、登记表 noise 的解析与硬失败、摘要计数。口径与 EasyFrame Python 实现相同。
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { collectProductionFiles, scanShotgun } from "./shotgun-core.mjs";
import { valueSetKey } from "./shotgun-extract.mjs";
import { builtinNoiseOf, isTestSupportFile } from "./shotgun-noise.mjs";
import { parseNoise, parseRegistry } from "./shotgun-registry.mjs";
import { reportExemptions } from "./shotgun-smells.mjs";

const isTestFile = (rel) => /\.test\.[jt]sx?$/.test(rel);

function tree(files) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-noise-"));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

function scan(root, extra = {}) {
  return scanShotgun({ ts, cwd: root, registryRoot: root, targets: ["src"], isTestFile, minNodes: 10, ...extra });
}

/** 两个文件各写一份同一判定集合。 */
function twoFiles(values) {
  const list = JSON.stringify(values);
  return {
    "src/a.ts": `export const a = (x: string) => ${list}.includes(x);\n`,
    "src/b.ts": `export const b = (y: string) => ${list}.includes(y);\n`,
  };
}

const keyOf = (values) => valueSetKey(values.map((value) => (typeof value === "string" ? `s:${value}` : `n:${value}`))).key;

const CLONE_BODY = (name) => `export function ${name}(rows: number[]): number {
  let total = 0;
  for (const row of rows) {
    if (row > 0) total += row * 2;
  }
  return total;
}
`;

describe("内置噪声:取值集合", () => {
  it.each([
    [["<", "<=", ">", ">="], "punctuation"],
    [["", "-0"], "punctuation"],
    [[".", ".."], "punctuation"],
    [["+0", "-"], "punctuation"],
    [["一", "二", "三", "四"], "chinese-numeral"],
    [["十", "两百", "〇"], "chinese-numeral"],
    [["number", "string"], "type-name"],
    [["int", "float", "str"], "type-name"],
  ])("%j 是内置噪声(%s)", (values, kind) => {
    expect(builtinNoiseOf(keyOf(values))).toBe(kind);
  });

  it.each([
    [["<", "a"]],
    [["-", "-1"]],
    [["", "0"]],
    [["一", "1"]],
    [["一", "第二"]],
    [["number", "money"]],
    [["Number", "String"]],
    [["draft", "failed"]],
  ])("%j 不是噪声", (values) => {
    expect(builtinNoiseOf(keyOf(values))).toBeNull();
  });

  it("跨文件的噪声集合不报 shotgun-valueset,并计入内置噪声(按文件数计,同一文件多处算一处)", () => {
    const files = twoFiles(["number", "string"]);
    files["src/a.ts"] += 'export const c = (z: string) => ["string", "number"].includes(z);\n';
    const result = scan(tree(files));

    expect(result.findings).toEqual([]);
    expect(result.noise).toEqual({ builtin: 2, registered: 0, warnings: [] });
  });

  it("不是噪声的集合照常报,噪声计数为 0", () => {
    const result = scan(tree(twoFiles(["draft", "failed"])));

    expect(result.findings.map((finding) => finding.rule)).toEqual(["shotgun-valueset", "shotgun-valueset"]);
    expect(result.noise).toEqual({ builtin: 0, registered: 0, warnings: [] });
  });

  it("只在一个文件里出现的噪声集合不计数", () => {
    const result = scan(tree({ "src/a.ts": twoFiles(["<", ">"])["src/a.ts"] }));

    expect(result.noise.builtin).toBe(0);
  });

  it("噪声组里的豁免不算在用", () => {
    const files = twoFiles(["<", ">"]);
    files["src/a.ts"] = `// 霰弹豁免:比较符\n${files["src/a.ts"]}`;

    expect(scan(tree(files)).exemptions).toBe(0);
  });
});

describe("内置噪声:测试辅助文件不扫", () => {
  it.each([
    "src/a.test-mocks.ts",
    "src/a.test-support.tsx",
    "src/a.test-kit.ts",
    "src/form-test-kit.ts",
    "src/a.mocks.ts",
    "src/a.fixture.mts",
    "src/a.fixtures.ts",
  ])("%s 是测试辅助文件", (rel) => {
    expect(isTestSupportFile(rel)).toBe(true);
  });

  it.each(["src/mocks.ts", "src/fixture.ts", "src/a.fixture.js", "src/a.mocks.cts", "src/testkit.ts", "src/a.fixtures/b.ts"])(
    "%s 不是测试辅助文件",
    (rel) => {
      expect(isTestSupportFile(rel)).toBe(false);
    },
  );

  it("测试辅助文件里的克隆不报,也不进生产文件", () => {
    const root = tree({ "src/a.ts": CLONE_BODY("a"), "src/a.test-kit.ts": CLONE_BODY("b"), "src/b.fixture.ts": CLONE_BODY("c") });

    expect(collectProductionFiles({ cwd: root, targets: ["src"], isTestFile }).map((abs) => path.basename(abs))).toEqual(["a.ts"]);
    expect(scan(root).findings).toEqual([]);
  });
});

describe("登记表 noise:解析与硬失败", () => {
  const registry = (noise, extra = {}) => `{\n  "rules": [],\n  "noise": [\n${noise.map((entry) => `    ${JSON.stringify(entry)}`).join(",\n")}\n  ]${extra.tail ?? ""}\n}\n`;

  it("values / clone 两种条目,记下行号", () => {
    const parsed = parseRegistry(
      registry([
        { values: ["app", "dingtalk"], reason: "来源标识" },
        { clone: "./src/a.ts::sum", reason: "测试小工具" },
      ]),
    );

    expect(parsed.errors).toEqual([]);
    expect(parsed.noise).toEqual([
      expect.objectContaining({ kind: "values", key: keyOf(["app", "dingtalk"]), display: "{app, dingtalk}", reason: "来源标识", line: 4 }),
      expect.objectContaining({ kind: "clone", target: expect.objectContaining({ path: "src/a.ts", symbol: "sum" }), line: 5 }),
    ]);
  });

  it("没有 noise 键 = 没有登记噪声", () => {
    expect(parseRegistry('{"rules": []}').noise).toEqual([]);
    expect(parseNoise(undefined)).toEqual({ entries: [], errors: [] });
  });

  it.each([
    [{ values: ["a", "b"] }, "缺少 reason"],
    [{ values: ["a", "b"], reason: "  " }, "缺少 reason"],
    [{ values: ["a", "b"], reason: "x", why: "y" }, "有不认识的字段 why"],
    [{ reason: "x" }, "values 与 clone 必须且只能写一个"],
    [{ values: ["a", "b"], clone: "src/a.ts::f", reason: "x" }, "values 与 clone 必须且只能写一个"],
    [{ values: ["a"], reason: "x" }, "至少要有 2 个不同的值"],
    [{ values: ["a", "a"], reason: "x" }, "至少要有 2 个不同的值"],
    [{ values: ["a", null], reason: "x" }, "values 必须是字符串 / 数字数组"],
    [{ clone: "src/a.ts", reason: "x" }, "clone 缺少 ::函数名"],
    [{ clone: "../a.ts::f", reason: "x" }, "路径里不能有 .."],
    [{ clone: "src/a.json::f", reason: "x" }, "不支持的文件类型"],
    ["x", "必须是一个对象"],
  ])("%j 硬失败:%s", (entry, problem) => {
    const { errors } = parseRegistry(registry([entry]));

    expect(errors).toEqual([expect.objectContaining({ rule: "shotgun-registry", message: expect.stringContaining(problem) })]);
    expect(errors[0].message).toMatch(/^shotgun-owners\.json:\d+ 噪声登记第 1 条/);
  });

  it("noise 不是数组 → 硬失败", () => {
    const { errors } = parseRegistry('{"rules": [], "noise": {}}');

    expect(errors.map((error) => error.message)).toEqual([expect.stringContaining("noise 必须是数组")]);
  });

  it("clone 目标文件不存在 / 函数找不到 → 硬失败(陈旧登记)", () => {
    const root = tree({
      ...twoFiles(["draft", "failed"]),
      "shotgun-owners.json": registry([
        { clone: "src/gone.ts::f", reason: "x" },
        { clone: "src/a.ts::nothing", reason: "x" },
      ]),
    });

    const messages = scan(root).hardErrors.map((error) => error.message);

    expect(messages).toEqual([
      expect.stringMatching(/^shotgun-owners\.json:4 噪声登记的 clone 文件 src\/gone\.ts 不存在/),
      expect.stringMatching(/^shotgun-owners\.json:5 噪声登记的 clone src\/a\.ts::nothing 在文件里找不到 nothing/),
    ]);
  });

  it("values 与属主规则的取值集合相同 → 硬失败", () => {
    const root = tree({
      "src/status.ts": 'export function isEditable(s: string) {\n  return ["draft", "failed"].includes(s);\n}\n',
      "shotgun-owners.json": `{\n  "rules": [\n    {"name": "可编辑", "owner": "src/status.ts::isEditable", "desc": "x"}\n  ],\n  "noise": [\n    {"values": ["failed", "draft"], "reason": "x"}\n  ]\n}\n`,
    });

    expect(scan(root).hardErrors.map((error) => error.message)).toEqual([
      expect.stringMatching(/^shotgun-owners\.json:6 噪声登记的取值集合 \{draft, failed\} 是规则「可编辑」的属主取值/),
    ]);
  });
});

describe("登记表 noise:生效与计数", () => {
  const registry = (noise) => JSON.stringify({ rules: [], noise });

  it("登记的取值集合不报,计入登记噪声", () => {
    const root = tree({ ...twoFiles(["app", "dingtalk"]), "shotgun-owners.json": registry([{ values: ["dingtalk", "app"], reason: "来源" }]) });

    const result = scan(root);

    expect(result.hardErrors).toEqual([]);
    expect(result.findings).toEqual([]);
    expect(result.noise).toEqual({ builtin: 0, registered: 2, warnings: [] });
  });

  it("登记了却没出现的取值集合只提示,不硬失败", () => {
    const root = tree({ ...twoFiles(["draft", "failed"]), "shotgun-owners.json": registry([{ values: ["app", "dingtalk"], reason: "来源" }]) });

    const result = scan(root);

    expect(result.hardErrors).toEqual([]);
    expect(result.findings).toHaveLength(2);
    expect(result.noise.warnings).toEqual([expect.stringContaining("噪声登记的取值集合 {app, dingtalk} 当前在 TS 代码里没有任何出处")]);
  });

  it("只在一个文件里出现也不算陈旧(不计数)", () => {
    const root = tree({ "src/a.ts": twoFiles(["app", "dingtalk"])["src/a.ts"], "shotgun-owners.json": registry([{ values: ["app", "dingtalk"], reason: "来源" }]) });

    expect(scan(root).noise).toEqual({ builtin: 0, registered: 0, warnings: [] });
  });

  it("登记了组里一个成员:只剩一个文件,组消失", () => {
    const root = tree({
      "src/a.ts": CLONE_BODY("sumA"),
      "src/b.ts": CLONE_BODY("sumB"),
      "shotgun-owners.json": registry([{ clone: "src/a.ts::sumA", reason: "通用小工具" }]),
    });

    const result = scan(root);

    expect(result.hardErrors).toEqual([]);
    expect(result.findings).toEqual([]);
    expect(result.noise).toEqual({ builtin: 0, registered: 1, warnings: [] });
  });

  it("三个文件只登记一个:其余两个照常报", () => {
    const root = tree({
      "src/a.ts": CLONE_BODY("sumA"),
      "src/b.ts": CLONE_BODY("sumB"),
      "src/c.ts": CLONE_BODY("sumC"),
      "shotgun-owners.json": registry([{ clone: "src/a.ts::sumA", reason: "通用小工具" }]),
    });

    const result = scan(root);

    expect(result.findings.map((finding) => finding.file)).toEqual(["src/b.ts", "src/c.ts"]);
    expect(result.noise.registered).toBe(1);
  });

  it("全是数字的 values 合法,但检测器不认,只会提示没有出处", () => {
    const root = tree({ ...twoFiles(["draft", "failed"]), "shotgun-owners.json": registry([{ values: [1, 2], reason: "x" }]) });

    const result = scan(root);

    expect(result.hardErrors).toEqual([]);
    expect(result.noise.warnings).toEqual([expect.stringContaining("噪声登记的取值集合 {1, 2} 当前在 TS 代码里没有任何出处")]);
  });

  it("登记外层函数:嵌套在里面的克隆一并剔除", () => {
    const outer = (name) => `export function ${name}(rows: number[]): number {\n  ${CLONE_BODY("inner").replace("export ", "")}  return inner(rows) + rows.length * 3 - 1;\n}\n`;
    const root = tree({
      "src/a.ts": outer("outerA"),
      "src/b.ts": `${CLONE_BODY("inner")}`,
      "shotgun-owners.json": registry([{ clone: "src/a.ts::outerA", reason: "x" }]),
    });

    const result = scan(root);

    expect(result.hardErrors).toEqual([]);
    expect(result.findings).toEqual([]);
    expect(result.noise.registered).toBe(1);
  });

  it("cwd 在子目录时,clone 路径仍相对登记表目录;Class.method 也认", () => {
    const method = (cls) =>
      `export class ${cls} {\n  run(rows: number[]): number {\n    let total = 0;\n    for (const row of rows) {\n      if (row > 0) total += row * 2;\n    }\n    return total;\n  }\n}\n`;
    const root = tree({
      "frontend/src/a.ts": method("A"),
      "frontend/src/b.ts": method("B"),
      "shotgun-owners.json": registry([
        { clone: "frontend/src/a.ts::A.run", reason: "x" },
        { clone: "frontend/src/b.ts::B.run", reason: "x" },
      ]),
    });

    const result = scanShotgun({ ts, cwd: path.join(root, "frontend"), registryRoot: root, targets: ["src"], isTestFile, minNodes: 10 });

    expect(result.hardErrors).toEqual([]);
    expect(result.findings).toEqual([]);
    expect(result.noise.registered).toBe(2);
  });
});

describe("摘要", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("总打印「检测器噪声忽略 N 处(内置 a / 登记 b)」(0 也打印),陈旧登记逐条提示", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    reportExemptions({ exemptions: 0, noise: { builtin: 3, registered: 2, warnings: ["w"] } });
    reportExemptions({ exemptions: 0, noise: { builtin: 0, registered: 0, warnings: [] } });

    expect(log.mock.calls.map(([line]) => line)).toEqual(["检测器噪声忽略 5 处(内置 3 / 登记 2)。", "  提示:w", "检测器噪声忽略 0 处(内置 0 / 登记 0)。"]);
  });
});
