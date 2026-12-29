/**
 * 霰弹门禁:边界与 Python / TS 对齐口径逐条钉住。
 *
 * 指纹(一元运算符、简写键、遮蔽顶层名)、符号解析(重载 / 纯类型 / 原型名)、豁免注释(只认真注释、格式、
 * 常量赋值行)、分组与豁免的先后、登记表(desc 必填、路径规范化、扩展名、forbid 取值与 ignore、无特征属主)、
 * 字面量口径(负数、JSX 文本、对象键、超长串、构造调用)、评审候选不漏类型前缀。
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { parseExemptComment } from "./shotgun-comments.mjs";
import { scanShotgun } from "./shotgun-core.mjs";
import { hasSymbol } from "./shotgun-extract.mjs";
import { extractFeatures } from "./shotgun-features.mjs";
import { parseRegistry } from "./shotgun-registry.mjs";

const isTestFile = (rel) => /\.test\.[jt]sx?$/.test(rel);
const features = (text, fileName = "x.ts") => extractFeatures({ ts, text, fileName, minNodes: 5 });
const fingerprint = (text) => features(text).fns.find((fn) => fn[2] === "f")?.[0];

function tree(files) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-alignment-"));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

function scan(root, extra = {}) {
  return scanShotgun({ ts, cwd: root, registryRoot: root, targets: ["src"], isTestFile, minNodes: 5, ...extra });
}

const rulesOf = (result, rule) => result.findings.filter((finding) => finding.rule === rule);
const registry = (rules) => `{\n  "rules": [\n${rules.map((rule) => `    ${JSON.stringify(rule)}`).join(",\n")}\n  ]\n}\n`;

describe("函数体指纹", () => {
  it("一元运算符写进指纹:++ 与 --、! 与 - 不同", () => {
    const body = (op) => `export function f(a: number[]) { let t = 0; for (const x of a) { t${op}; } return t; }`;

    expect(fingerprint(body("++"))).not.toBe(fingerprint(body("--")));
    expect(fingerprint("export function f(a: boolean) { return !a && a; }")).not.toBe(fingerprint("export function f(a: number) { return -a && a; }"));
  });

  it("简写属性的键名写进指纹;局部名照样归一化", () => {
    const body = (key) => `export function f(rows: number[]) { const ${key} = rows.length; return { ${key}, size: rows.length + 1 }; }`;

    expect(fingerprint(body("total"))).not.toBe(fingerprint(body("count")));
    expect(fingerprint("export function f(r: number[]) { const total = r.length; return { total: total, size: 1 }; }")).toBe(
      fingerprint("export function f(q: number[]) { const total = q.length; return { total: total, size: 1 }; }"),
    );
  });

  it("与模块顶层同名的局部变量按局部换名", () => {
    const withShadow = 'import { rate } from "./r";\nexport function f(rows: number[]) { const rate = 2; return rows.map((x) => x * rate).length; }';
    const plain = 'import { rate } from "./r";\nexport function f(rows: number[]) { const k = 2; return rows.map((x) => x * k).length; }';

    expect(fingerprint(withShadow)).toBe(fingerprint(plain));
  });
});

describe("符号解析", () => {
  const source = `function f(a: string): string;
function f(a: number): number;
function f(a: unknown) { return a; }
export type Status = "a" | "b";
export const Status = { A: "已删除的客户" };
export function toString() { return "abc.def"; }
`;

  it("重载签名与纯类型声明让位给同名值声明", () => {
    const { syms } = features(source);
    const implementation = source.indexOf("function f(a: unknown)");

    expect(syms.f[0]).toBe(implementation);
    expect(syms.Status[0]).toBe(source.indexOf("Status = {"));
  });

  it("原型上的名字(constructor / hasOwnProperty)不算符号;自己声明的 toString 算", () => {
    const { syms } = features(source);

    expect(hasSymbol(syms, "constructor")).toBe(false);
    expect(hasSymbol(syms, "hasOwnProperty")).toBe(false);
    expect(hasSymbol(syms, "toString")).toBe(true);
    expect(hasSymbol(JSON.parse(JSON.stringify(syms)), "constructor")).toBe(false);
  });
});

describe("豁免注释的格式", () => {
  it.each([
    ["// 霰弹豁免:外部接口口径", { reason: "外部接口口径" }],
    ["// 霰弹豁免 ：外部接口口径", { error: "format" }],
    ["// 参见霰弹豁免规则；霰弹豁免：对外口径", { reason: "对外口径" }],
    ["// 霰弹豁免:", { error: "reason" }],
    ["// 霰弹豁免：<理由>", { error: "reason" }],
    ["// 霰弹豁免 外部接口口径", { error: "format" }],
    ["// 这里不要写霰弹豁免,先合并", null],
    ["/**\n * 霰弹豁免:多行注释里的理由\n */", { reason: "多行注释里的理由" }],
  ])("%s", (raw, expected) => {
    const parsed = parseExemptComment(raw);

    expect(parsed === null ? null : { ...(parsed.reason ? { reason: parsed.reason } : { error: parsed.error }) }).toEqual(expected);
  });

  it("字符串里的同样字样不是豁免", () => {
    const root = tree({
      "src/a.ts": 'export const tip = "霰弹豁免:不是注释";\nexport const a = (s: string) => ["x1", "x2"].includes(s);\n',
      "src/b.ts": 'export const b = (s: string) => ["x1", "x2"].includes(s);\n',
    });

    const result = scan(root);

    expect(rulesOf(result, "shotgun-valueset")).toHaveLength(2);
    expect(result.hardErrors).toEqual([]);
  });

  it("Prettier 尾逗号之后、右括号之前、空块里的注释都算", () => {
    const root = tree({
      "src/a.ts": `export function pick(s: string, t: string) {
  return [
    s,
    ["draft", "pending"].includes(t), // 霰弹豁免：调用参数
  ];
}
export function empty() {
  // 霰弹豁免:
}
`,
      "src/b.ts": 'export const b = (t: string) => ["draft", "pending"].includes(t);\n',
    });

    const result = scan(root);

    expect(result.findings).toEqual([]);
    expect(result.exemptions).toBe(1);
    expect(result.hardErrors).toEqual([expect.objectContaining({ file: "src/a.ts", line: 8 })]);
  });

  it("JSX 文本里的「// 霰弹豁免:」只是文字", () => {
    const root = tree({
      "src/a.tsx": 'export const A = ({ s }: { s: string }) => (\n  <p>\n    // 霰弹豁免:不是注释\n    {["x1", "x2"].includes(s) ? 1 : 2}\n  </p>\n);\n',
      "src/b.ts": 'export const b = (s: string) => ["x1", "x2"].includes(s);\n',
    });

    expect(rulesOf(scan(root), "shotgun-valueset")).toHaveLength(2);
  });

  it("以标记开头却没有冒号 -> 硬失败「豁免格式应为 霰弹豁免：理由」", () => {
    const root = tree({ "src/a.ts": "// 霰弹豁免 先放着\nexport const a = 1;\n" });

    expect(scan(root).hardErrors.map((error) => error.message)).toEqual([expect.stringContaining("豁免格式应为 霰弹豁免：理由")]);
  });

  it("模块常量:豁免写在赋值行上方,也管多行数组里的那一行", () => {
    const root = tree({
      "src/a.ts": '// 霰弹豁免:对外接口口径\nexport const STATES = [\n  "x1",\n  "x2",\n] as const;\n',
      "src/b.ts": 'export const OTHER_STATES = ["x1", "x2"];\n',
    });

    const result = scan(root);

    expect(result.findings).toEqual([]);
    expect(result.exemptions).toBe(1);
  });
});

describe("分组与豁免的先后", () => {
  const big = (name) => `export function ${name}(list: number[]) {
  const inner = function (rows: number[]) { let t = 0; for (const r of rows) { t += r * 2; } return t; };
  return inner(list) + list.length;
}
`;

  it("豁免外层函数,这一对连同里面的嵌套函数一起清掉", () => {
    const root = tree({ "src/a.ts": `// 霰弹豁免:迁移期保留\n${big("left")}`, "src/b.ts": big("right") });

    const result = scan(root);

    expect(result.findings).toEqual([]);
    expect(result.exemptions).toBe(1);
  });

  it("没压掉任何结论的豁免不计入「在用」", () => {
    const root = tree({ "src/a.ts": "// 霰弹豁免:历史原因\nexport const one = 1;\n" });

    expect(scan(root).exemptions).toBe(0);
  });
});

describe("字面量口径", () => {
  it("负数按负数记;JSX 文本算字符串;对象键不算;超过 300 字符的串不算", () => {
    const long = "长".repeat(301);
    const lits = features(`export const a = { "键名常量很长": -1000, b: "${long}" };\nexport const C = () => <p> 合同已作废 </p>;\n`, "x.tsx").lits.map((item) => item[0]);

    expect(lits).toContain("n:-1000");
    expect(lits).not.toContain("n:1000");
    expect(lits).toContain("s:合同已作废");
    expect(lits).not.toContain("s:键名常量很长");
    expect(lits.some((value) => value.length > 300)).toBe(false);
  });

  it("new Foo() 与 Foo() 都记成调用 Foo", () => {
    expect(features("export const d = () => new Decimal(1);\nexport const e = () => Decimal(2);\n").calls.map((item) => item[0])).toEqual(["Decimal", "Decimal"]);
  });

  it("含 null / 布尔的集合不是取值集合", () => {
    expect(features('export const f = (s: unknown) => ["a", null].includes(s) || ["b", true].includes(s);\n').colls).toEqual([]);
  });

  it("模块顶层常量名可以带前导下划线", () => {
    expect(features('const _EDITABLE = ["draft", "failed"];\nconst editable = ["draft", "failed"];\n').colls.map((item) => item[4])).toEqual([1, 0]);
  });

  it("标签映射的展示不带类型前缀", () => {
    const [map] = features('export const M = { a: "甲", b: 2, c: true };\n').maps;

    expect(map[1]).toBe("{a=甲, b=2, c=true}");
  });
});

describe("登记表口径", () => {
  const base = { name: "r", owner: "src/owner.ts::RULE", desc: "说明" };
  const parse = (rules) => parseRegistry(registry(rules));

  it("desc 必填", () => {
    const { errors } = parse([{ name: "r", owner: "src/owner.ts" }]);

    expect(errors.map((error) => error.message)).toEqual([expect.stringContaining("缺少 desc")]);
    expect(errors[0].message).toContain('格式:{"rules"');
  });

  it("路径规范化:./ 去掉后再查重;拒绝 ..、绝对路径、:: 后空符号、不支持的扩展名", () => {
    expect(parse([base, { ...base, name: "r2", owner: "./src/owner.ts::RULE" }]).errors).toEqual([
      expect.objectContaining({ message: expect.stringContaining("属主都是") }),
    ]);
    for (const [owner, text] of [
      ["../x.ts", ".."],
      ["/abs/x.ts", "绝对路径"],
      ["src/x.ts::", "缺少符号名"],
      ["src/x.rb", "不支持的文件类型"],
    ]) {
      expect(parse([{ ...base, owner }]).errors[0].message).toContain(text);
    }
  });

  it("forbid.values 只收字符串 / 数字;forbid.ignore 收字符串或取值数组", () => {
    expect(parse([{ ...base, forbid: { values: [null] } }]).errors[0].message).toContain("forbid.values 只能是字符串或数字");
    expect(parse([{ ...base, forbid: { values: [true] } }]).errors).toHaveLength(1);
    expect(parse([{ ...base, forbid: { ignore: ["x", ["a", 1]] } }]).errors).toEqual([]);
    expect(parse([{ ...base, forbid: { ignore: [{}] } }]).errors).toHaveLength(1);
  });

  it("负数 forbid.values 只匹配负数;forbid.ignore 去掉自动特征;构造调用也算 calls", () => {
    const root = tree({
      "shotgun-owners.json": registry([
        { ...base, owner: "src/owner.ts::RULE", forbid: { values: [-1000], calls: ["Decimal"], ignore: ["已作废的单据", ["draft", "void"]] } },
      ]),
      "src/owner.ts": 'export const RULE = { a: "已作废的单据", b: ["draft", "void"], c: "已删除的客户" };\n',
      "src/a.ts": 'export const a = 1000;\nexport const b = -1000;\nexport const c = new Decimal(1);\nexport const d = "已作废的单据";\nexport const e = (s: string) => ["draft", "void"].includes(s);\nexport const f = "已删除的客户";\n',
    });

    expect(rulesOf(scan(root), "shotgun-owner").map((finding) => finding.line)).toEqual([2, 3, 6]);
  });

  it("带符号的属主取不出特征又没写 forbid -> 硬失败", () => {
    const root = tree({
      "shotgun-owners.json": registry([{ ...base, owner: "src/owner.ts::RULE" }]),
      "src/owner.ts": "export const RULE = 1;\n",
    });

    expect(scan(root).hardErrors.map((error) => error.message)).toEqual([
      expect.stringContaining("属主里没有可提取的特征，请在 forbid 里写明"),
    ]);
  });
});
