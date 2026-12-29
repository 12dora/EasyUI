/**
 * `easyui-doctor` 的端到端用例:把夹具宿主写到临时目录,真的 spawn 一次 CLI,只盯退出码与输出。
 * 检查逻辑本身见 doctor.test.mjs。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { goodHost, withChanges } from "./__fixtures__/doctor-host.mjs";

const CLI = fileURLToPath(new URL("./doctor.mjs", import.meta.url));

/** 在 <tmp>/repo/frontend 下写出宿主文件,返回仓库根与 frontend 根。 */
function writeHost(files) {
  const repo = mkdtempSync(path.join(tmpdir(), "easyui-doctor-"));
  const frontend = path.join(repo, "frontend");
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(frontend, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { repo, frontend };
}

function run(args, cwd) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("退出码", () => {
  it("金样宿主:从 frontend 根和仓库根都是 0", () => {
    const { repo, frontend } = writeHost(goodHost());
    const fromFrontend = run([], frontend);
    expect(fromFrontend.code, fromFrontend.stdout).toBe(0);
    expect(fromFrontend.stdout).toContain("接入正常");
    expect(run([], repo).code).toBe(0);
    expect(run(["--cwd", frontend, "--app", "web"], repo).code).toBe(0);
  });

  it("有失败项是 1,输出里点名检查和修复", () => {
    const files = withChanges({ "apps/web/vitest.config.ts": 'export default { esbuild: { jsx: "automatic" } };' });
    const { frontend } = writeHost(files);
    const result = run([], frontend);
    expect(result.code).toBe(1);
    expect(result.stdout).toContain("[失败] vitest-inline apps/web/vitest.config.ts");
    expect(result.stdout).toContain("修复:");
  });

  it("只有警告仍是 0", () => {
    const { frontend } = writeHost(withChanges({ "apps/web/eslint.smells.config.mjs": "export default [];\n" }));
    const result = run([], frontend);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("[警告] smells-wiring");
  });

  it("找不到 frontend 根是 2", () => {
    const empty = mkdtempSync(path.join(tmpdir(), "easyui-doctor-empty-"));
    const result = run(["--cwd", empty], empty);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("pnpm-workspace.yaml");
  });

  it("未知参数、缺值、未知应用都是 2", () => {
    const { frontend } = writeHost(goodHost());
    expect(run(["--bogus"], frontend).code).toBe(2);
    expect(run(["--cwd"], frontend).code).toBe(2);
    const ghost = run(["--app", "ghost"], frontend);
    expect(ghost.code).toBe(2);
    expect(ghost.stderr).toContain("apps/web");
  });

  it("--help 是 0 并列出用法", () => {
    const result = run(["--help"], tmpdir());
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("easyui-doctor");
  });
});

describe("--json", () => {
  it("stdout 是可解析的 JSON,失败时退出码仍是 1", () => {
    const files = withChanges({ "package.json": "{}" });
    const { frontend } = writeHost(files);
    const result = run(["--json"], frontend);
    expect(result.code).toBe(1);
    const json = JSON.parse(result.stdout);
    expect(json.ok).toBe(false);
    expect(realpathSync(json.root)).toBe(realpathSync(frontend));
    const failure = json.checks.find((check) => check.id === "package-manager");
    expect(failure).toMatchObject({ status: "fail", file: "package.json" });
    expect(failure.fix).not.toBe("");
  });
});

describe("--suggest", () => {
  const withSource = () => writeHost(withChanges({ "apps/web/components/orders.tsx": 'import { useAsyncData } from "@easy-enterprise/ui/data";\nconst q = useAsyncData(load, true, { cacheKey });\n' }));

  it("金样宿主加 --suggest 仍是 0,多出一条扫描汇总", () => {
    const { frontend } = writeHost(goodHost());
    const result = run(["--suggest"], frontend);
    expect(result.code, result.stdout).toBe(0);
    expect(result.stdout).toContain("[通过] suggest-scan");
  });

  it("有建议项也是 0:文本是 file:line,JSON 带 line 与 replacement", () => {
    const { frontend } = withSource();
    const text = run(["--suggest"], frontend);
    expect(text.code).toBe(0);
    expect(text.stdout).toContain("[警告] suggest-cache-key apps/web/components/orders.tsx:2:");
    const json = run(["--suggest", "--json"], frontend);
    expect(json.code).toBe(0);
    const row = JSON.parse(json.stdout).checks.find((check) => check.id === "suggest-cache-key");
    expect(row).toMatchObject({ status: "warn", file: "apps/web/components/orders.tsx", line: 2, replacement: "key: cacheKey" });
  });

  it("不加 --suggest 时输出不含 suggest-*", () => {
    const { frontend } = withSource();
    expect(run([], frontend).stdout).not.toContain("suggest-");
  });

  it("--help 列出 --suggest", () => {
    expect(run(["--help"], tmpdir()).stdout).toContain("--suggest");
  });
});
