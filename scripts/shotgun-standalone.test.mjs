/**
 * 霰弹门禁独立版:打包产物(dist-tools/shotgun-check.mjs)真的 spawn 一次,在临时夹具上报出克隆;
 * 另钉住打包口径(只 import node 内置模块、头部 sha 与正文一致、已提交的产物没过期)与基线 / 参数的纯逻辑。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

import {
  bodySha256,
  bundleIsIntact,
  buildShotgunBundle,
  foreignImports,
  parseBundle,
} from "./build-shotgun-standalone.mjs";
import { DEFAULT_BASELINE, judge, parseArgs } from "./shotgun-standalone.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** 归一化后 ≥ 40 个节点的函数体。 */
function summarize(name) {
  return `export function ${name}(rows: Row[]): Summary {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    if (row.amount > 0 && row.status !== "void") {
      total += row.amount * row.rate;
      count += 1;
    }
  }
  return { total: Math.round(total * 100) / 100, count, average: count === 0 ? 0 : total / count };
}
`;
}

let built;
let bundleDir;

beforeAll(async () => {
  built = await buildShotgunBundle();
  bundleDir = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-bundle-"));
  writeFileSync(path.join(bundleDir, "shotgun-check.mjs"), built.text);
});

/** 夹具:自带 `.git`(仓库根 = 夹具)、node_modules 链到本仓(typescript 取宿主的)。 */
function fixture(files, { withTypescript = true } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-standalone-"));
  mkdirSync(path.join(root, ".git"));
  if (withTypescript) symlinkSync(path.join(ROOT, "node_modules"), path.join(root, "node_modules"));
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

function run(root, args) {
  const env = { ...process.env, XDG_CACHE_HOME: path.join(root, ".cache") };
  const result = spawnSync(process.execPath, [path.join(bundleDir, "shotgun-check.mjs"), ...args], { cwd: root, encoding: "utf8", env });
  return { code: result.status, output: `${result.stdout}${result.stderr}`, stdout: result.stdout };
}

const readBaseline = (root) => JSON.parse(readFileSync(path.join(root, DEFAULT_BASELINE), "utf8"));

describe("打包产物", () => {
  it("只 import node 内置模块,头部 sha 与正文一致", () => {
    expect(foreignImports(built.text)).toEqual([]);
    expect(bundleIsIntact(built.text)).toBe(true);
    const parsed = parseBundle(built.text);
    expect(parsed.sha256).toBe(bodySha256(parsed.body));
    expect(parsed.version).toBe(JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version);
  });

  it("手改正文后核对失败", () => {
    expect(bundleIsIntact(`${built.text}\n// 手改`)).toBe(false);
    expect(parseBundle("// 别人的文件\n")).toBeNull();
  });

  it("已提交的 dist-tools/shotgun-check.mjs 与源码一致(过期就跑 pnpm build:shotgun)", () => {
    const committed = readFileSync(path.join(ROOT, "dist-tools/shotgun-check.mjs"), "utf8");
    expect(committed === built.text).toBe(true);
  });

  it("foreignImports 认出非内置依赖", () => {
    expect(foreignImports('import a from "node:fs";\nimport("typescript");\nimport x from "lodash";')).toEqual(["typescript", "lodash"]);
  });
});

describe("独立 CLI 跑在临时夹具上", () => {
  it("缺基线退出 2;--update 冻结克隆;再多一份就失败并列出位置", () => {
    const root = fixture({ "app/a.ts": summarize("summarize"), "lib/b.ts": summarize("sumUp") });

    const missing = run(root, ["--targets", "app", "lib"]);
    expect(missing.code).toBe(2);
    expect(missing.output).toContain("缺少基线文件");
    expect(missing.output).toContain("--update");

    const update = run(root, ["--targets", "app", "lib", "--update"]);
    expect(update.code).toBe(0);
    const baseline = readBaseline(root);
    expect(baseline.rules).toEqual(["shotgun-clone", "shotgun-valueset", "shotgun-owner"]);
    expect(baseline.files).toEqual({ "app/a.ts": { "shotgun-clone": [1] }, "lib/b.ts": { "shotgun-clone": [1] } });

    expect(run(root, ["--targets", "app", "lib"]).code).toBe(0);

    writeFileSync(path.join(root, "app/c.ts"), summarize("third"));
    const regression = run(root, ["--targets", "app", "lib"]);
    expect(regression.code).toBe(1);
    expect(regression.output).toContain("app/c.ts [shotgun-clone]");
    expect(regression.output).toContain("函数体相同");
    expect(regression.output).toContain("霰弹豁免");
  });

  it("克隆修掉后提示可收紧,--update 收紧基线", () => {
    const root = fixture({ "app/a.ts": summarize("summarize"), "lib/b.ts": summarize("sumUp") });
    run(root, ["--targets", "app", "lib", "--update"]);
    writeFileSync(path.join(root, "lib/b.ts"), "export const keep = 1;\n");

    const check = run(root, ["--targets", "app", "lib"]);
    expect(check.code).toBe(0);
    expect(check.output).toContain("优于基线");

    expect(run(root, ["--targets", "app", "lib", "--update"]).code).toBe(0);
    expect(readBaseline(root).files).toEqual({});
  });

});

describe("独立 CLI 的 --exclude", () => {
  it("--exclude:相对路径里含这一段的文件不扫", () => {
    const root = fixture({ "app/a.ts": summarize("summarize"), "app/vendor/b.ts": summarize("sumUp") });

    run(root, ["--targets", "app", "--exclude", "app/vendor/", "--update"]);

    expect(readBaseline(root).files).toEqual({});
    expect(parseArgs(["--targets", "a", "--exclude", "x", "--exclude", "y"]).excludes).toEqual(["x", "y"]);
  });
});

describe("独立 CLI 的测试文件判定", () => {

  it("测试文件默认不扫,--test-pattern 可追加", () => {
    const root = fixture({
      "app/a.ts": summarize("summarize"),
      "app/a.test.ts": summarize("inTest"),
      "app/__tests__/b.ts": summarize("inTests"),
      "app/legacy/c.ts": summarize("legacy"),
    });
    run(root, ["--targets", "app", "--update"]);
    expect(readBaseline(root).files).toEqual({ "app/legacy/c.ts": { "shotgun-clone": [1] }, "app/a.ts": { "shotgun-clone": [1] } });

    const root2 = fixture({ "app/a.ts": summarize("summarize"), "app/legacy/c.ts": summarize("legacy") });
    run(root2, ["--targets", "app", "--update", "--test-pattern", "/legacy/"]);
    expect(readBaseline(root2).files).toEqual({});
  });

  it("没写理由的豁免是硬失败:退出 1,--update 也不写基线", () => {
    const root = fixture({ "app/a.ts": "// 霰弹豁免:\nexport const a = 1;\n", "app/b.ts": "export const b = 2;\n" });
    const result = run(root, ["--targets", "app", "--update"]);
    expect(result.code).toBe(1);
    expect(result.output).toContain("霰弹门禁硬失败");
    expect(result.output).toContain("--update 拒绝执行");
  });

  it("登记表自检失败是硬失败", () => {
    const root = fixture({
      "app/a.ts": "export const a = 1;\n",
      "shotgun-owners.json": JSON.stringify({ rules: [{ name: "x", owner: "app/missing.ts::f", desc: "d" }] }),
    });
    const result = run(root, ["--targets", "app", "--update"]);
    expect(result.code).toBe(1);
    expect(result.output).toContain("霰弹门禁硬失败");
  });

  it("宿主没有 typescript:退出 2,中文提示", () => {
    const root = fixture({ "app/a.ts": "export const a = 1;\n" }, { withTypescript: false });
    const result = run(root, ["--targets", "app"]);
    expect(result.code).toBe(2);
    expect(result.output).toContain("找不到 typescript");
  });

  it("targets 不存在 / 扫出 0 个文件 / 基线管着别的规则:都退出 2", () => {
    const root = fixture({ "app/a.ts": "export const a = 1;\n", "empty/readme.md": "x\n" });
    expect(run(root, ["--targets", "nope"]).output).toContain("不存在");
    expect(run(root, ["--targets", "empty"]).code).toBe(2);

    writeFileSync(path.join(root, DEFAULT_BASELINE), JSON.stringify({ rules: ["complexity"], files: {} }));
    const foreign = run(root, ["--targets", "app"]);
    expect(foreign.code).toBe(2);
    expect(foreign.output).toContain("别的规则");
  });
});

describe("参数与基线判定", () => {
  it("parseArgs:targets 收到下一个开关为止;缺值、缺 targets、未知开关报错", () => {
    const options = parseArgs(["--targets", "a", "b", "--baseline", "x.json", "--test-pattern", "foo", "--no-cache", "--update"]);
    expect(options).toMatchObject({ targets: ["a", "b"], baseline: "x.json", cache: false, update: true });
    expect(options.testPatterns[0].test("foo")).toBe(true);
    expect(parseArgs(["--targets", "a"]).baseline).toBe(DEFAULT_BASELINE);
    expect(() => parseArgs(["--baseline"])).toThrow("缺少值");
    expect(() => parseArgs(["--baseline", "--targets", "a"])).toThrow("缺少值");
    expect(() => parseArgs(["--update"])).toThrow("--targets");
    expect(() => parseArgs(["--targets", "a", "--bogus"])).toThrow("无法识别");
    expect(() => parseArgs(["--targets", "a", "--test-pattern", "("])).toThrow("正则");
  });

  it("judge:多一条回退、少一条改善、没纳入的规则只计数、死 key 只提示", () => {
    const baseline = { rules: ["shotgun-clone"], files: { "a.ts": { "shotgun-clone": [1, 1] }, "gone.ts": { "shotgun-clone": [1] } } };
    const found = {
      "a.ts": { "shotgun-clone": [1], "shotgun-valueset": [1] },
      "b.ts": { "shotgun-clone": [1] },
    };
    const verdict = judge(found, baseline, (rel) => rel !== "gone.ts");
    expect(verdict.regressions).toEqual([expect.stringContaining("b.ts [shotgun-clone]")]);
    expect(verdict.improvements).toEqual(["a.ts [shotgun-clone] 2 -> 1 条", expect.stringContaining("gone.ts")]);
    expect(verdict.pending).toEqual({ "shotgun-valueset": 1 });
  });
});
