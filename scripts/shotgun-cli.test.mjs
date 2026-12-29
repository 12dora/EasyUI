/**
 * `easyui-check-smells` 里的霰弹门禁(真的 spawn 一次 CLI):退出码、基线纳入、硬失败。
 *
 * 钉住三件事:旧基线没纳入霰弹规则时只提示不失败(splitByAdoption);`--update` 冻结后新增一份就失败
 * 并列出具体位置;登记表 / 豁免的硬失败最先打印、退出码 1、`--update` 也不写基线。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { ESLint } from "eslint";

import { changedFiles, eslintIgnoredFiles, findRegistryRoot } from "./shotgun-smells.mjs";
import { LEGACY_BASELINE_RULES, TRACKED_RULES } from "./smells-core.mjs";

const CLI = fileURLToPath(new URL("./check-smells.mjs", import.meta.url));
const ARGS = ["--config", "eslint.config.mjs", "--targets", "src"];

const HOST_CONFIG = `export default [{ files: ["**/*.js"], languageOptions: { ecmaVersion: "latest", sourceType: "module" }, rules: { complexity: ["error", { max: 3 }] } }];\n`;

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

function fixture(files, baseline = { files: {} }) {
  const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-cli-"));
  const all = {
    "eslint.config.mjs": HOST_CONFIG,
    "src/keep.js": "export const keep = 1;\n",
    ".code-smells-baseline.json": `${JSON.stringify(baseline)}\n`,
    ...files,
  };
  for (const [rel, content] of Object.entries(all)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
  }
  return root;
}

function run(root, extra = []) {
  const env = { ...process.env, XDG_CACHE_HOME: path.join(root, ".cache") };
  const result = spawnSync(process.execPath, [CLI, ...ARGS, ...extra], { cwd: root, encoding: "utf8", env });
  return { code: result.status, output: `${result.stdout}${result.stderr}`, stderr: result.stderr };
}

const readBaseline = (root) => JSON.parse(readFileSync(path.join(root, ".code-smells-baseline.json"), "utf8"));

describe("霰弹规则纳入基线", () => {
  const clones = { "src/a.ts": summarize("a"), "src/b.ts": summarize("b") };

  it("旧基线(无 rules 字段)遇到克隆存量 -> 不失败,提示 --update", () => {
    const { code, output } = run(fixture(clones));

    expect(code).toBe(0);
    expect(output).toContain("shotgun-clone 2 条");
    expect(output).toContain("--update");
  });

  it("上一版写下的 rules 名单里没有霰弹规则 -> 同样只提示", () => {
    const { code, output } = run(fixture(clones, { rules: [...TRACKED_RULES, "file-sloc"], files: {} }));

    expect(code).toBe(0);
    expect(output).toContain("基线尚未纳入的新规则");
  });

  it("--update 冻结存量;之后再多一份就是回退,并列出具体位置", () => {
    const root = fixture(clones);

    expect(run(root, ["--update"]).code).toBe(0);
    const written = readBaseline(root);
    expect(written.rules).toEqual(expect.arrayContaining(["shotgun-clone", "shotgun-valueset", "shotgun-owner"]));
    expect(written.files["src/a.ts"]).toEqual({ "shotgun-clone": [1] });

    expect(run(root).code).toBe(0);
    writeFileSync(path.join(root, "src/c.ts"), summarize("c"));
    const { code, output } = run(root);

    expect(code).toBe(1);
    expect(output).toContain("src/c.ts [shotgun-clone]");
    expect(output).toContain("src/c.ts:1 函数 c 与 src/a.ts:1 的 a 函数体相同");
    expect(output).toContain("src/c.ts [shotgun-clone] 该文件全部霰弹位置(其中 1 条为新增)");
  });

  it("旧基线默认名单不含霰弹规则", () => {
    expect(LEGACY_BASELINE_RULES).not.toContain("shotgun-clone");
  });
});

describe("硬失败", () => {
  function gitRepo(files) {
    const root = fixture(files);
    mkdirSync(path.join(root, ".git"));
    return root;
  }

  it("登记表自检失败 -> 退出码 1,最先打印;--update 也拒绝写基线", () => {
    const root = gitRepo({ "shotgun-owners.json": '{"rules": [{"name": "x", "owner": "src/gone.ts", "desc": "x"}]}\n' });

    const checked = run(root);
    expect(checked.code).toBe(1);
    expect(checked.stderr.indexOf("霰弹门禁硬失败")).toBe(0);
    expect(checked.output).toContain("属主文件 src/gone.ts 不存在");

    const updated = run(root, ["--update"]);
    expect(updated.code).toBe(1);
    expect(updated.output).toContain("--update 拒绝执行");
    expect(readBaseline(root)).toEqual({ files: {} });
  });

  it("豁免没写理由 -> 退出码 1", () => {
    const root = fixture({ "src/a.ts": "// 霰弹豁免:\nexport const a = 1;\n" });

    const { code, output } = run(root);

    expect(code).toBe(1);
    expect(output).toContain("豁免须写理由");
  });

  it("带理由的豁免 -> 通过,摘要里有豁免数", () => {
    const root = fixture({ "src/a.ts": `// 霰弹豁免:演示\n${summarize("a")}`, "src/b.ts": `// 霰弹豁免:演示\n${summarize("b")}` });

    const { code, output } = run(root);

    expect(code).toBe(0);
    expect(output).toContain("霰弹豁免在用 2 处");
  });
});

describe("接线口径", () => {
  it("宿主 eslint config 的 ignores 命中的文件不扫;只是没配到 config 的 .ts 照扫", () => {
    const ignoring = HOST_CONFIG.replace("export default [", 'export default [{ ignores: ["src/legacy/**"] }, ');
    const root = fixture({ "eslint.config.mjs": ignoring, "src/a.ts": summarize("a"), "src/legacy/b.ts": summarize("b"), "src/c.ts": summarize("c") });

    const { output } = run(root);

    expect(output).toContain("shotgun-clone 2 条");
  });

  it("相对的 --cwd 按当前目录解析", () => {
    const root = fixture({ "src/a.ts": summarize("a"), "src/b.ts": summarize("b") });
    const env = { ...process.env, XDG_CACHE_HOME: path.join(root, ".cache") };
    const result = spawnSync(process.execPath, [CLI, ...ARGS, "--cwd", path.basename(root)], { cwd: path.dirname(root), encoding: "utf8", env });

    expect(result.status).toBe(0);
    expect(`${result.stdout}${result.stderr}`).toContain("shotgun-clone 2 条");
  });

  it("基线里有 shotgun-owner 存量、却找不到登记表 -> 硬失败;留一份空登记表即可", () => {
    const root = fixture({}, { rules: [...TRACKED_RULES, "file-sloc", "shotgun-clone", "shotgun-valueset", "shotgun-owner"], files: { "src/a.ts": { "shotgun-owner": [1] } } });
    mkdirSync(path.join(root, ".git"));

    const missing = run(root);
    expect(missing.code).toBe(1);
    expect(missing.output).toContain("找不到 shotgun-owners.json");

    writeFileSync(path.join(root, "shotgun-owners.json"), '{"rules": []}\n');
    expect(run(root).code).toBe(0);
  });

  it("没有 .git 的源码树也能往上找到登记表", () => {
    const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-nogit-"));
    mkdirSync(path.join(root, "apps", "web"), { recursive: true });
    writeFileSync(path.join(root, "shotgun-owners.json"), '{"rules": []}\n');

    expect(findRegistryRoot(path.join(root, "apps", "web"))).toBe(root);
    mkdirSync(path.join(root, "apps", ".git"));
    expect(findRegistryRoot(path.join(root, "apps", "web"))).toBeNull();
  });

  it("改动文件:中文文件名原样拿到;没有 main 时退回 HEAD", () => {
    const root = mkdtempSync(path.join(tmpdir(), "easyui-shotgun-git-"));
    const git = (...args) => spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: root, encoding: "utf8" });
    git("init", "-q", "-b", "trunk");
    writeFileSync(path.join(root, "a.ts"), "export const a = 1;\n");
    git("add", ".");
    git("commit", "-q", "-m", "init");
    writeFileSync(path.join(root, "客户 列表.ts"), "export const b = 1;\n");

    expect(changedFiles(root)).toEqual([path.join(root, "客户 列表.ts")]);
  });
});

describe("eslint ignores 的认法(不看提示文案)", () => {
  function eslintFixture(config) {
    const root = fixture({ "eslint.config.mjs": config, "src/a.ts": "export const a = 1;\n", "src/legacy/b.ts": "export const b = 1;\n" });
    return { root, options: { cwd: root, overrideConfigFile: path.join(root, "eslint.config.mjs") } };
  }

  it("只配了 .js 的宿主:.ts 没有匹配的 config,照扫;ignores 命中的才跳过", async () => {
    const { root, options } = eslintFixture(HOST_CONFIG.replace("export default [", 'export default [{ ignores: ["src/legacy/**"] }, '));
    const files = [path.join(root, "src/a.ts"), path.join(root, "src/legacy/b.ts")];

    expect([...(await eslintIgnoredFiles(ESLint, options, files))]).toEqual([path.join(root, "src/legacy/b.ts")]);
  });

  it("API 不可用或出错 -> 一个都不丢", async () => {
    const files = ["/x/a.ts"];
    class NoApi {}
    class Throws {
      constructor() {
        throw new Error("boom");
      }
    }

    expect((await eslintIgnoredFiles(NoApi, {}, files)).size).toBe(0);
    expect((await eslintIgnoredFiles(Throws, {}, files)).size).toBe(0);
    expect((await eslintIgnoredFiles(null, {}, files)).size).toBe(0);
  });
});
