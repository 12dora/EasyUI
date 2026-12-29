/**
 * 霰弹门禁的属主登记表(shotgun-owners.json):属主特征外流(shotgun-owner)与登记表自检(shotgun-registry)。
 *
 * 自检失败是硬失败(不进基线),每一类错误都要有一条会红的用例;属主特征的每一类(F1 取值集合、F2 正则、
 * F4 有辨识度的常量、F5 函数体、forbid 显式项)都要有「属主外报、属主 / 镜像里不报」的用例。
 */
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import { scanShotgun } from "./shotgun-core.mjs";
import { isDistinctiveString } from "./shotgun-owners.mjs";
import { parseRegistry } from "./shotgun-registry.mjs";

const isTestFile = (rel) => /\.test\.[jt]sx?$/.test(rel);

const OWNER_SOURCE = `export function isEditable(status: string, code: string): boolean {
  const pattern = /^D-\\d{4}$/;
  if (!pattern.test(code)) throw new Error("仅草稿可编辑");
  return ["draft", "failed"].includes(status);
}
`;

const BASE_FILES = {
  "frontend/src/status.ts": OWNER_SOURCE,
  "frontend/src/units.ts": "export const KG_PER_TON = 1000;\n",
  "frontend/src/status.test.ts": 'import fixture from "../../fixtures/status.json";\n',
  "backend/tests/test_status.py": 'FIXTURE = "fixtures/status.json"\n',
  "backend/status.py": "def is_editable(status):\n    return status in ('draft', 'failed')\n",
  "fixtures/status.json": "[]\n",
};

const STATUS_RULE = {
  name: "可编辑状态",
  owner: "frontend/src/status.ts::isEditable",
  mirror: ["backend/status.py::is_editable"],
  fixture: "fixtures/status.json",
  desc: "草稿与失败可编辑",
};
const UNITS_RULE = {
  name: "公斤换吨",
  owner: "frontend/src/units.ts::KG_PER_TON",
  forbid: { values: [1000], calls: ["toFixed"], regex: ["^\\d+$"] },
  desc: "换算只在 units",
};

function repo(files, registry) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-owner-"));
  const all = { ...BASE_FILES, ...files };
  if (registry !== undefined) all["shotgun-owners.json"] = typeof registry === "string" ? registry : registryText(registry);
  for (const [rel, content] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

/** 一条规则一行(登记表的推荐写法),行号才能对上。 */
function registryText(rules) {
  return `{\n  "rules": [\n${rules.map((rule) => `    ${JSON.stringify(rule)}`).join(",\n")}\n  ]\n}\n`;
}

function scan(root, extra = {}) {
  return scanShotgun({ ts, cwd: path.join(root, "frontend"), repoRoot: root, targets: ["src"], isTestFile, minNodes: 10, ...extra });
}

const owned = (result) => result.findings.filter((finding) => finding.rule === "shotgun-owner");

describe("shotgun-owner 属主特征外流", () => {
  it("F1 取值集合(换成 || 链也算)报 shotgun-owner,不再报 shotgun-valueset", () => {
    const root = repo({ "frontend/src/a.ts": 'export const ok = (s: string) => s === "draft" || s === "failed";\n' }, [STATUS_RULE]);

    const result = scan(root);

    expect(owned(result)).toEqual([expect.objectContaining({ file: "src/a.ts", line: 1 })]);
    expect(owned(result)[0].message).toBe(
      "src/a.ts:1 用到了规则「可编辑状态」的取值集合 {draft, failed},该规则的属主是 frontend/src/status.ts::isEditable" +
        "——请改为调用属主;确属不同口径写「霰弹豁免：<理由>」",
    );
    expect(result.findings.filter((finding) => finding.rule === "shotgun-valueset")).toEqual([]);
  });

  it("F2 正则、F4 有辨识度的常量各报一条", () => {
    const root = repo(
      { "frontend/src/a.ts": 'export const code = /^D-\\d{4}$/;\nexport const hint = "仅草稿可编辑";\nexport const word = "draft";\n' },
      [STATUS_RULE],
    );

    const messages = owned(scan(root)).map((finding) => finding.message);

    expect(messages).toHaveLength(2);
    expect(messages[0]).toContain("的正则 /^D-\\d{4}$/");
    expect(messages[1]).toContain('的常量 "仅草稿可编辑"');
  });

  it("F5 属主函数体的拷贝报 shotgun-owner,不报 shotgun-clone", () => {
    const root = repo({ "frontend/src/copy.ts": OWNER_SOURCE.replace("isEditable", "canEdit") }, [STATUS_RULE]);

    const result = scan(root);

    expect(result.findings.filter((finding) => finding.rule === "shotgun-clone")).toEqual([]);
    expect(owned(result).some((finding) => finding.message.includes("函数体(与属主里的函数相同)"))).toBe(true);
  });

  it("forbid 的 values / calls / regex 在属主外各报一条(同一特征一个文件只报一次)", () => {
    const root = repo(
      { "frontend/src/weights.ts": "export const tons = (kg: number) => (kg / 1000).toFixed(2);\nexport const digits = /^\\d+$/;\n" },
      [UNITS_RULE],
    );

    expect(owned(scan(root)).map((finding) => [finding.line, /常量 1000|调用 toFixed|正则/.exec(finding.message)?.[0]])).toEqual([
      [1, "常量 1000"],
      [1, "调用 toFixed"],
      [2, "正则"],
    ]);
  });

  it("同一特征在一个文件里多处 -> 只报一条,报在第一处没被豁免的行", () => {
    const root = repo(
      {
        "frontend/src/a.ts":
          '// 霰弹豁免:导入旧数据专用\nexport const x = "仅草稿可编辑";\nexport const y = "仅草稿可编辑";\nexport const z = "仅草稿可编辑";\n',
      },
      [STATUS_RULE],
    );

    expect(owned(scan(root)).map((finding) => finding.line)).toEqual([3]);
  });

  it("new RegExp(\"…\") 的模式串只按正则报,不再按字符串常量重复报", () => {
    const rule = { ...UNITS_RULE, forbid: { regex: ["^D-[0-9]{4}-x$"], values: ["^D-[0-9]{4}-x$"] } };
    const root = repo({ "frontend/src/a.ts": 'export const re = new RegExp("^D-[0-9]{4}-x$");\n' }, [rule]);

    expect(owned(scan(root)).map((finding) => /的(正则|常量)/.exec(finding.message)?.[1])).toEqual(["正则"]);
  });

  it("属主文件本身与镜像文件不报", () => {
    const mirror = { ...STATUS_RULE, mirror: ["frontend/src/mirror.ts"] };
    const root = repo({ "frontend/src/mirror.ts": 'export const same = (s: string) => ["draft", "failed"].includes(s);\n' }, [mirror]);

    expect(owned(scan(root))).toEqual([]);
  });

  it("符号范围之外的同文件内容不是属主特征", () => {
    const rule = { ...STATUS_RULE, owner: "frontend/src/status.ts::OTHER" };
    const root = repo(
      {
        "frontend/src/status.ts": `${OWNER_SOURCE}export const OTHER = 1;\n`,
        "frontend/src/a.ts": 'export const hint = "仅草稿可编辑";\n',
      },
      [rule],
    );

    expect(owned(scan(root))).toEqual([]);
  });

  it("没有登记表 -> 只跑 clone / valueset", () => {
    const root = repo({ "frontend/src/a.ts": 'export const hint = "仅草稿可编辑";\n' });

    expect(scan(root)).toMatchObject({ findings: [], hardErrors: [] });
  });
});

describe("登记表顶层 exclude:演示站之类整体不扫", () => {
  const FILES = {
    "frontend/src/a.ts": 'export const editable = (s: string) => ["draft", "failed"].includes(s);\n',
    "frontend/src/gallery/b.ts": 'export const canEdit = (s: string) => ["failed", "draft"].includes(s);\n',
    "frontend/src/galleryish.ts": 'export const open = (s: string) => ["draft", "failed"].includes(s);\n',
  };

  it("路径含片段的文件不参与;只匹配整段目录名,galleryish.ts 照扫", () => {
    const withExclude = repo(FILES, '{"exclude": ["/gallery/"], "rules": []}\n');
    const without = repo(FILES, '{"rules": []}\n');

    expect(scan(withExclude).findings.map((finding) => finding.file)).toEqual(["src/a.ts", "src/galleryish.ts", "src/status.ts"]);
    expect(scan(without).findings.map((finding) => finding.file)).toEqual(["src/a.ts", "src/gallery/b.ts", "src/galleryish.ts", "src/status.ts"]);
  });

  it("exclude 必须是字符串数组,写错是硬失败", () => {
    const result = scan(repo(FILES, '{"exclude": "gallery", "rules": []}\n'));

    expect(result.hardErrors.map((error) => error.message)).toEqual([expect.stringContaining("顶层 exclude 必须是路径片段字符串数组")]);
  });

  it("exclude 与 noise 并存:排除的文件不扫,登记的噪声取值集合照常忽略并计数", () => {
    const registry = '{"exclude": ["/gallery/"], "noise": [{"values": ["draft", "failed"], "reason": "演示用状态"}], "rules": []}\n';
    const result = scan(repo(FILES, registry));

    expect(result.hardErrors).toEqual([]);
    // 没有 exclude 时报 a / gallery/b / galleryish / status 四个文件;排除 gallery 后其余 3 个文件都是登记的噪声。
    expect(result.findings).toEqual([]);
    expect(result.noise).toMatchObject({ builtin: 0, registered: 3, warnings: [] });
  });
});

describe("F4 有辨识度的字符串与嵌套属性符号", () => {
  it("纯标识符不论多长都不自动当特征;带点的码、路径、格式串、≥ 2 个汉字才算", () => {
    expect(isDistinctiveString("active")).toBe(false);
    expect(isDistinctiveString("deleted")).toBe(false);
    expect(isDistinctiveString("pending_approval")).toBe(false);
    expect(isDistinctiveString("PENDING_APPROVAL_LONG_CODE")).toBe(false);
    expect(isDistinctiveString("platform.totp.enroll")).toBe(true);
    expect(isDistinctiveString("/api/orders")).toBe(true);
    expect(isDistinctiveString("a-b-c-d")).toBe(true);
    expect(isDistinctiveString("a.b")).toBe(false);
    expect(isDistinctiveString("作废")).toBe(true);
  });

  it("属主里的长状态码不外流成特征,带点的权限码会", () => {
    const root = repo(
      {
        "frontend/src/codes.ts": 'export const CODES = { approval: "pending_approval", totp: "platform.totp.enroll" };\n',
        "frontend/src/a.ts": 'export const s = "pending_approval";\nexport const p = "platform.totp.enroll";\n',
      },
      [{ name: "权限码", owner: "frontend/src/codes.ts::CODES", desc: "权限码" }],
    );

    expect(owned(scan(root)).map((finding) => finding.line)).toEqual([2]);
  });

  it("::A.b.c 解析顶层对象任意层级的属性", () => {
    const root = repo(
      {
        "frontend/src/copy.ts": 'const zh = { form: { hint: "需要权限请联系管理员" }, other: "其他文案内容" };\nexport default zh;\n',
        "frontend/src/a.ts": 'export const x = "需要权限请联系管理员";\nexport const y = "其他文案内容";\n',
      },
      [{ name: "权限提示", owner: "frontend/src/copy.ts::zh.form.hint", desc: "提示" }],
    );

    const result = scan(root);

    expect(result.hardErrors).toEqual([]);
    expect(owned(result).map((finding) => finding.line)).toEqual([1]);
    expect(scan(repo({}, [{ name: "x", owner: "frontend/src/status.ts::isEditable.nope.deeper", desc: "x" }])).hardErrors).toHaveLength(1);
  });
});

describe("shotgun-registry 登记表自检(硬失败)", () => {
  const errorsOf = (files, registry) => scan(repo(files, registry)).hardErrors.map((error) => error.message);

  it("登记正确(含镜像 + 两边测试都读的夹具)没有硬失败", () => {
    expect(errorsOf({}, [STATUS_RULE, UNITS_RULE])).toEqual([]);
  });

  it("不是合法 JSON:报出行号", () => {
    const [message] = errorsOf({}, '{\n  "rules": [\n    {"name": "x",}\n  ]\n}\n');

    expect(message).toMatch(/^shotgun-owners\.json:3 不是合法的 JSON/);
  });

  it("顶层与规则里的未知字段", () => {
    const text = `{\n  "rules": [\n    ${JSON.stringify({ ...UNITS_RULE, owners: "x" })}\n  ],\n  "extra": 1\n}\n`;

    const messages = errorsOf({}, text);

    expect(messages).toEqual([
      expect.stringContaining("顶层有不认识的字段 extra"),
      expect.stringMatching(/^shotgun-owners\.json:3 规则「公斤换吨」有不认识的字段 owners/),
    ]);
  });

  it("规则名重复、属主重复", () => {
    const messages = errorsOf({}, [UNITS_RULE, { ...UNITS_RULE, owner: "frontend/src/status.ts" }, { ...STATUS_RULE, name: "另一条", owner: UNITS_RULE.owner }]);

    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^shotgun-owners\.json:4 规则名「公斤换吨」重复登记/),
        expect.stringMatching(/^shotgun-owners\.json:5 规则「另一条」与「公斤换吨」的属主都是/),
      ]),
    );
  });

  it("属主文件不存在 / 符号找不到(改名或删除)", () => {
    const messages = errorsOf({}, [
      { ...UNITS_RULE, owner: "frontend/src/gone.ts::KG_PER_TON" },
      { ...STATUS_RULE, name: "改名", owner: "frontend/src/status.ts::isEditableOld" },
    ]);

    expect(messages).toEqual([
      expect.stringContaining("属主文件 frontend/src/gone.ts 不存在——属主已改名或删除，请更新登记"),
      expect.stringContaining("在文件里找不到 isEditableOld——属主已改名或删除，请更新登记"),
    ]);
  });

  it("镜像不存在、镜像缺夹具、夹具不存在", () => {
    const messages = errorsOf({}, [
      { ...STATUS_RULE, mirror: ["backend/missing.py"] },
      { ...UNITS_RULE, mirror: ["backend/status.py"] },
      { name: "夹具丢了", owner: "frontend/src/status.ts", mirror: ["backend/status.py"], fixture: "fixtures/none.json", desc: "x" },
    ]);

    expect(messages).toEqual([
      expect.stringContaining("镜像文件 backend/missing.py 不存在"),
      expect.stringContaining("登记了 mirror 但没有 fixture"),
      expect.stringContaining("fixture fixtures/none.json 不存在"),
    ]);
  });

  it("夹具没被任何 TS 测试读到(只有 Python 测试读)-> 硬失败", () => {
    const messages = errorsOf({ "frontend/src/status.test.ts": "export {};\n" }, [STATUS_RULE]);

    expect(messages).toEqual([expect.stringContaining("夹具 status.json 没有被任何 TS 测试")]);
  });

  it("Python 属主同样查文件是否存在(两个扫描器都查),唯一性照查", () => {
    const pyRule = { name: "后端规则", owner: "backend/status.py::is_editable", desc: "后端" };

    expect(errorsOf({}, [pyRule])).toEqual([]);
    expect(errorsOf({}, [{ ...pyRule, owner: "backend/nowhere.py::f" }])).toEqual([expect.stringContaining("属主文件 backend/nowhere.py 不存在")]);
    expect(errorsOf({}, [pyRule, { ...pyRule, owner: "backend/other.py" }])).toEqual(
      expect.arrayContaining([expect.stringContaining("重复登记")]),
    );
  });

  it("parseRegistry 记下每条规则的行号", () => {
    const { rules, errors } = parseRegistry(registryText([STATUS_RULE, UNITS_RULE]));

    expect(errors).toEqual([]);
    expect(rules.map((rule) => [rule.name, rule.line, rule.owner.symbol])).toEqual([
      ["可编辑状态", 3, "isEditable"],
      ["公斤换吨", 4, "KG_PER_TON"],
    ]);
  });
});

describe("shotgun-registry forbid.attrs(仅解析与校验)", () => {
  const errorsOf = (files, registry) => scan(repo(files, registry)).hardErrors.map((error) => error.message);

  it("forbid.attrs 接受共享登记表的属性运算定义并校验结构(TS 侧不匹配)", () => {
    const valid = {
      name: "应收逾期",
      owner: "backend/status.py::is_editable",
      forbid: { attrs: [{ name: "due_date", ops: ["<", "-"] }] },
      desc: "应收逾期",
    };
    const parsed = parseRegistry(registryText([valid]));
    expect(parsed.errors).toEqual([]);
    expect(parsed.rules[0].forbid.attrs).toEqual([{ name: "due_date", ops: ["<", "-"] }]);
    expect(errorsOf({}, [valid])).toEqual([]);

    for (const badAttrs of [
      "due_date",
      [{ name: "due_date" }],
      [{ name: "", ops: ["<"] }],
      [{ name: "due-date", ops: ["<"] }],
      [{ name: " due_date", ops: ["<"] }],
      [{ name: "1due", ops: ["<"] }],
      [{ name: "a.b", ops: ["<"] }],
      [{ name: "due_date", ops: [] }],
      [{ name: "due_date", ops: ["lt"] }],
      [{ name: "due_date", ops: ["<"], extra: 1 }],
    ]) {
      const bad = parseRegistry(registryText([{ ...valid, forbid: { attrs: badAttrs } }]));
      expect(bad.errors).toHaveLength(1);
      expect(bad.errors[0].message).toContain("forbid.attrs");
    }
  });
});
