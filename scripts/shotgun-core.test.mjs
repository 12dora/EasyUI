/**
 * 霰弹门禁内核(shotgun-core.mjs)的判定口径:跨文件函数体克隆、判定取值集合、豁免注释、特征缓存。
 *
 * 门禁写错不会报错,只会变绿 —— 每条「该报」都配一条「不该报」。登记表与属主见 shotgun-registry.test.mjs,
 * 命令行退出码见 shotgun-cli.test.mjs。
 */
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { DEFAULT_MIN_NODES, SHOTGUN_RULES, collectProductionFiles, scanShotgun } from "./shotgun-core.mjs";
import { BASELINE_RULES } from "./smells-core.mjs";

const isTestFile = (rel) => /\.test\.[jt]sx?$/.test(rel);

function tree(files) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-"));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

function scan(root, extra = {}) {
  return scanShotgun({ ts, cwd: root, targets: ["src"], isTestFile, ...extra });
}

const rulesOf = (result, rule) => result.findings.filter((finding) => finding.rule === rule);

/** 归一化后 ≥ 40 个节点的函数体;name / 局部名 / 类型可以换,属性名与字面量不变。 */
function summarize(name, rows = "rows", total = "total", type = "Row[]") {
  return `export function ${name}(${rows}: ${type}): Summary {
  let ${total} = 0;
  let count = 0;
  for (const row of ${rows}) {
    if (row.amount > 0 && row.status !== "void") {
      ${total} += row.amount * row.rate;
      count += 1;
    }
  }
  return { total: Math.round(${total} * 100) / 100, count, average: count === 0 ? 0 : ${total} / count };
}
`;
}

describe("shotgun-clone 跨文件函数体相同", () => {
  it("局部名与类型不同、函数体相同的两个文件各报一条,指向对方", () => {
    const root = tree({ "src/a.ts": summarize("summarize"), "src/b.ts": summarize("sumUp", "items", "sum", "ReadonlyArray<Row>") });

    const clones = rulesOf(scan(root), "shotgun-clone");

    expect(clones.map((finding) => finding.file)).toEqual(["src/a.ts", "src/b.ts"]);
    expect(clones[0].message).toContain("src/a.ts:1 函数 summarize 与 src/b.ts:1 的 sumUp 函数体相同");
    expect(clones[0].message).toContain("霰弹豁免");
  });

  it("同一文件里的两份不算(只看跨文件)", () => {
    const root = tree({ "src/a.ts": `${summarize("first")}${summarize("second")}` });

    expect(scan(root).findings).toEqual([]);
  });

  it("属性名或字面量不同就不是同一函数体", () => {
    const root = tree({ "src/a.ts": summarize("a"), "src/b.ts": summarize("b").replace('"void"', '"draft"') });

    expect(scan(root).findings).toEqual([]);
  });

  it("测试文件、声明文件、generated 目录不扫", () => {
    const root = tree({
      "src/a.ts": summarize("a"),
      "src/a.test.ts": summarize("b"),
      "src/types.d.ts": summarize("c"),
      "src/generated/api.ts": summarize("d"),
    });

    expect(scan(root).findings).toEqual([]);
    expect(collectProductionFiles({ cwd: root, targets: ["src"], isTestFile }).map((abs) => path.basename(abs))).toEqual(["a.ts"]);
  });

  it("小于 minNodes 的函数不参与", () => {
    const root = tree({ "src/a.ts": "export const one = (x: number) => x + 1;\n", "src/b.ts": "export const two = (y: number) => y + 1;\n" });

    expect(scan(root).findings).toEqual([]);
    expect(rulesOf(scan(root, { minNodes: 3 }), "shotgun-clone")).toHaveLength(2);
  });

  it("外层函数整体相同时,内层箭头函数不重复计数(只报最外层)", () => {
    const outer = (name) => `export function ${name}(list: Row[]) {
  const pick = ${summarize("x").replace("export function x", "function").replace(/\n/g, "\n  ")};
  return pick(list.filter((row) => row.kind === "main"));
}
`;
    const root = tree({ "src/a.ts": outer("left"), "src/b.ts": outer("right") });

    const clones = rulesOf(scan(root), "shotgun-clone");

    expect(clones).toHaveLength(2);
    expect(clones.every((finding) => /函数 (left|right) /.test(finding.message))).toBe(true);
  });

  it("内层函数另被第三个文件单独复制时,第三个文件照报", () => {
    const outer = (name) => `export function ${name}(list: Row[]) {
  const pick = function ${summarize("x").replace("export function x", "").replace(/\n/g, "\n  ")};
  return pick(list);
}
`;
    const root = tree({ "src/a.ts": outer("left"), "src/b.ts": outer("right"), "src/c.ts": summarize("alone") });

    const clones = rulesOf(scan(root), "shotgun-clone");

    expect(clones.filter((finding) => finding.file === "src/c.ts")).toHaveLength(1);
    expect(clones.filter((finding) => finding.file === "src/a.ts")).toHaveLength(2);
  });
});

describe("shotgun-valueset 同一判定取值集合", () => {
  it("includes / Set.has / || 链 / 模块顶层大写常量 都算同一集合", () => {
    const root = tree({
      "src/a.ts": 'export const editable = (s: string) => ["draft", "failed"].includes(s);\n',
      "src/b.ts": 'export const canEdit = (s: string) => new Set(["failed", "draft"] as const).has(s);\n',
      "src/c.ts": 'export const open = (row: { status: string }) => row.status === "draft" || row.status === "failed";\n',
      "src/d.ts": 'export const EDITABLE_STATES = ["draft", "failed"] as const;\n',
    });

    const sets = rulesOf(scan(root), "shotgun-valueset");

    expect(sets.map((finding) => finding.file)).toEqual(["src/a.ts", "src/b.ts", "src/c.ts", "src/d.ts"]);
    expect(sets[0].message).toContain("取值集合 {draft, failed} 在 4 个文件里各写一份(另见 src/b.ts:1)");
  });

  it("只出现在一个文件、不是判定位置、|| 链主语不同 都不报", () => {
    const root = tree({
      "src/a.ts": 'export const options = ["draft", "failed"];\nexport const ok = (s: string) => ["draft", "failed"].includes(s);\n',
      "src/b.ts": 'export const mixed = (a: string, b: string) => a === "draft" || b === "failed";\n',
      "src/c.ts": 'export const lower = ["draft", "failed"];\n',
    });

    expect(rulesOf(scan(root), "shotgun-valueset")).toEqual([]);
  });

  it("含 null / undefined / 布尔的集合不算取值集合", () => {
    const root = tree({
      "src/a.ts": 'export const a = (s: string | null) => ["draft", null].includes(s);\nexport const b = (s: unknown) => ["on", true].includes(s);\n',
      "src/b.ts": 'export const c = (s: string | null) => [null, "draft"].includes(s);\nexport const d = (s: unknown) => [true, "on"].includes(s);\n',
      "src/c.ts": 'export const e = (s?: string) => s === "draft" || s === undefined;\n',
      "src/d.ts": 'export const f = (s?: string) => s === undefined || s === "draft";\n',
    });

    expect(scan(root).findings).toEqual([]);
  });

  it("纯数字集合不算(至少一个字符串)", () => {
    const root = tree({
      "src/a.ts": "export const small = (n: number) => [1, 2].includes(n);\n",
      "src/b.ts": "export const tiny = (n: number) => [2, 1].includes(n);\n",
    });

    expect(scan(root).findings).toEqual([]);
  });
});

describe("typeof 名字的集合是语言词汇,不算取值集合(检测器噪声内置 type-name 规则)", () => {
  it("成员全是 typeof 返回值的集合(各种判定写法)不报、记作内置噪声;混入业务取值的照报", () => {
    const root = tree({
      "src/a.ts": 'export const isText = (v: unknown) => ["string", "number"].includes(typeof v);\n',
      "src/b.ts": 'export const isKey = (v: unknown) => typeof v === "string" || typeof v === "number";\n',
      "src/c.ts": 'export const PRIMITIVES = ["number", "string", "boolean"] as const;\n',
      "src/d.ts": 'export const ok = (s: string) => ["string", "draft"].includes(s);\n',
      "src/e.ts": 'export const fine = (s: string) => new Set(["draft", "string"]).has(s);\n',
    });

    const result = scan(root);
    const sets = rulesOf(result, "shotgun-valueset");

    expect(sets.map((finding) => finding.file)).toEqual(["src/d.ts", "src/e.ts"]);
    expect(sets[0].message).toContain("取值集合 {draft, string}");
    // {number, string} 在 a / b 两个文件里 = 2 处;{boolean, number, string} 只在 c 一个文件里,不计。
    expect(result.noise).toMatchObject({ builtin: 2, registered: 0 });
  });
});

describe("豁免注释", () => {
  const sets = (comment) => ({
    "src/a.ts": `${comment}\nexport const a = (s: string) => ["x1", "x2"].includes(s);\n`,
    "src/b.ts": 'export const b = (s: string) => ["x1", "x2"].includes(s);\n',
  });

  it("上一行写了带理由的豁免 -> 这一处在分组前就剔除,另一份也不再成组;计入豁免数", () => {
    const result = scan(tree(sets("// 霰弹豁免:对账口径与列表口径不同")));

    expect(rulesOf(result, "shotgun-valueset")).toEqual([]);
    expect(result.exemptions).toBe(1);
    expect(result.hardErrors).toEqual([]);
  });

  it("全角冒号、同一行尾注释同样生效", () => {
    const root = tree({
      "src/a.ts": 'export const a = (s: string) => ["x1", "x2"].includes(s); // 霰弹豁免：外部接口口径\n',
      "src/b.ts": 'export const b = (s: string) => ["x1", "x2"].includes(s);\n',
    });

    expect(rulesOf(scan(root), "shotgun-valueset")).toEqual([]);
  });

  it("三份里豁免一份,其余两份照报", () => {
    const root = tree({
      ...sets("// 霰弹豁免:外部接口口径"),
      "src/c.ts": 'export const c = (s: string) => ["x1", "x2"].includes(s);\n',
    });

    expect(rulesOf(scan(root), "shotgun-valueset").map((finding) => finding.file)).toEqual(["src/b.ts", "src/c.ts"]);
  });

  it("函数克隆豁免一份,另一份不再报", () => {
    const root = tree({ "src/a.ts": `// 霰弹豁免:历史接口,下线前保留\n${summarize("a")}`, "src/b.ts": summarize("b") });

    const result = scan(root);

    expect(result.findings).toEqual([]);
    expect(result.exemptions).toBe(1);
  });

  it("JSX 注释 {/* 霰弹豁免:理由 */} 同样生效", () => {
    const root = tree({
      "src/a.tsx": `export const A = ({ s }: { s: string }) => (
  <div>
    {/* 霰弹豁免:仅展示用 */}
    {["x1", "x2"].includes(s) ? "yes" : "no"}
  </div>
);
`,
      "src/b.ts": 'export const b = (s: string) => ["x1", "x2"].includes(s);\n',
    });

    const result = scan(root);

    expect(rulesOf(result, "shotgun-valueset")).toEqual([]);
    expect(result.hardErrors).toEqual([]);
  });

  it("豁免没写理由 -> 硬失败,且不豁免", () => {
    const result = scan(tree(sets("// 霰弹豁免:")));

    expect(result.hardErrors).toEqual([expect.objectContaining({ file: "src/a.ts", line: 1, rule: "shotgun-registry" })]);
    expect(result.hardErrors[0].message).toContain("豁免须写理由");
    expect(rulesOf(result, "shotgun-valueset")).toHaveLength(2);
  });

  it("JSX 注释里没写理由同样是硬失败", () => {
    const root = tree({ "src/a.tsx": "export const A = () => (\n  <div>\n    {/* 霰弹豁免: */}\n  </div>\n);\n" });

    expect(scan(root).hardErrors).toHaveLength(1);
  });
});

describe("特征缓存", () => {
  it("第二次全部命中缓存;改动的文件重新提取;结论一致", () => {
    const root = tree({ "src/a.ts": summarize("a"), "src/b.ts": summarize("b") });
    const cachePath = path.join(root, "cache", "shotgun.json");

    const first = scan(root, { cachePath });
    const second = scan(root, { cachePath });

    expect(first.stats).toMatchObject({ hits: 0, misses: 2 });
    expect(second.stats).toMatchObject({ hits: 2, misses: 0 });
    expect(second.findings).toEqual(first.findings);

    writeFileSync(path.join(root, "src/b.ts"), summarize("b").replace('"void"', '"draft"'));
    const future = new Date(Date.now() + 5000);
    utimesSync(path.join(root, "src/b.ts"), future, future);
    const third = scan(root, { cachePath });

    expect(third.stats).toMatchObject({ hits: 1, misses: 1 });
    expect(third.findings).toEqual([]);
  });

  it("缓存文件坏了 -> 静默重建", () => {
    const root = tree({ "src/a.ts": summarize("a"), "src/b.ts": summarize("b") });
    const cachePath = path.join(root, "shotgun.json");
    writeFileSync(cachePath, "{not json");

    const result = scan(root, { cachePath });

    expect(result.stats).toMatchObject({ misses: 2 });
    expect(rulesOf(result, "shotgun-clone")).toHaveLength(2);
    expect(Object.keys(JSON.parse(readFileSync(cachePath, "utf8")).files)).toContain(path.join(root, "src/a.ts"));
  });

  it("minNodes 不同不共用缓存", () => {
    const root = tree({ "src/a.ts": "export const one = (x: number) => x + 1;\n", "src/b.ts": "export const two = (y: number) => y + 1;\n" });
    const cachePath = path.join(root, "shotgun.json");

    scan(root, { cachePath });

    expect(rulesOf(scan(root, { cachePath, minNodes: 3 }), "shotgun-clone")).toHaveLength(2);
  });
});

describe("评审候选(仅供评审)", () => {
  const comparisons = Object.fromEntries(
    ["a", "b", "c", "d", "e"].map((name) => [`src/${name}.ts`, `export const ${name} = (row: { kind: string }) => row.kind === "export";\n`]),
  );

  it("只列与改动文件有关的条目;没有改动文件就不出", () => {
    const root = tree(comparisons);

    expect(scan(root, { changedFiles: [] }).report).toEqual([]);
    expect(scan(root, { changedFiles: null }).report).toEqual([]);
    const [line] = scan(root, { changedFiles: [path.join(root, "src/c.ts")] }).report;
    expect(line).toContain('.kind === "export" 出现在 5 个文件(本次改动:src/c.ts:1)');
  });

  it("候选不进 findings", () => {
    expect(scan(tree(comparisons), { changedFiles: [] }).findings).toEqual([]);
  });
});

describe("与基线的接口", () => {
  it("三条规则都在 BASELINE_RULES 里(--update 写入后按棘轮判)", () => {
    expect(BASELINE_RULES).toEqual(expect.arrayContaining(SHOTGUN_RULES));
    expect(DEFAULT_MIN_NODES).toBe(40);
  });
});
