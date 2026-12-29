/**
 * `easyui-codemod` 的端到端用例:把夹具宿主写到临时目录,真的 spawn 一次 CLI,
 * 盯退出码、输出、默认不写文件、--write 往返、幂等、node_modules 不被触碰。转换细节见 codemod.test.mjs。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CLI = fileURLToPath(new URL("./codemod.mjs", import.meta.url));

const PAGE = `import { Button } from "@easy-enterprise/ui";

export function Page() {
  return <Button href="/go" variant="ghost" size="sm" data-test-id="go">Go</Button>;
}
`;

const FIXED_PAGE = `import { Button } from "@easy-enterprise/ui";

export function Page() {
  return <Button href="/go" variant="ghost" size="sm" testId="go">Go</Button>;
}
`;

/** 深于 7 层的 Next 路由目录里的页面(旧的 6 层遍历会漏掉)。 */
const DEEP_PATH = "apps/web/app/[locale]/(shell)/app/exams/[examId]/results/detail/page.tsx";
const DEEP_PAGE = 'import { Button } from "@easy-enterprise/ui";\nexport const d = <Button data-test-id="deep" />;\n';
const FIXED_DEEP = 'import { Button } from "@easy-enterprise/ui";\nexport const d = <Button testId="deep" />;\n';

/** <tmp>/repo/frontend 下的最小宿主:一个声明了本库的应用,外加 node_modules / vendor / 构建产物(.next / .next-demo)里的同款文件。 */
function writeHost() {
  const repo = mkdtempSync(path.join(tmpdir(), "easyui-codemod-"));
  const frontend = path.join(repo, "frontend");
  const files = {
    "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n',
    "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@easy-enterprise/ui": "file:../../vendor/ui.tgz" } }),
    "apps/web/app/page.tsx": PAGE,
    [DEEP_PATH]: DEEP_PAGE,
    "apps/web/node_modules/dep/page.tsx": PAGE,
    "vendor/page.tsx": PAGE,
    "apps/web/.next/server/page.tsx": PAGE,
    "apps/web/.next-demo/server/page.tsx": PAGE,
  };
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(frontend, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { repo, frontend, page: path.join(frontend, "apps/web/app/page.tsx") };
}

function run(args, cwd) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("预览与写入", () => {
  it("默认只预览:打印 diff、退出 0、文件不变", () => {
    const { frontend, page } = writeHost();
    const result = run(["test-id-props"], frontend);
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain("预览");
    expect(result.stdout).toContain("--- a/apps/web/app/page.tsx");
    expect(result.stdout).toContain("-  return <Button href=\"/go\" variant=\"ghost\" size=\"sm\" data-test-id=\"go\">Go</Button>;");
    expect(result.stdout).toContain("+  return <Button href=\"/go\" variant=\"ghost\" size=\"sm\" testId=\"go\">Go</Button>;");
    expect(readFileSync(page, "utf8")).toBe(PAGE);
  });

  it("--write 往返:写入、node_modules / vendor / .next / .next-demo 不被触碰、再跑一次没有改动", () => {
    const { frontend, page } = writeHost();
    const written = run(["test-id-props", "--write", "--cwd", frontend], frontend);
    expect(written.code, written.stderr).toBe(0);
    expect(written.stdout).toContain("已写入");
    expect(readFileSync(page, "utf8")).toBe(FIXED_PAGE);
    expect(readFileSync(path.join(frontend, DEEP_PATH), "utf8")).toBe(FIXED_DEEP);
    expect(readFileSync(path.join(frontend, "apps/web/node_modules/dep/page.tsx"), "utf8")).toBe(PAGE);
    expect(readFileSync(path.join(frontend, "vendor/page.tsx"), "utf8")).toBe(PAGE);
    for (const built of ["apps/web/.next/server/page.tsx", "apps/web/.next-demo/server/page.tsx"]) {
      expect(readFileSync(path.join(frontend, built), "utf8"), built).toBe(PAGE);
    }
    const again = run(["test-id-props", "--write"], frontend);
    expect(again.code).toBe(0);
    expect(again.stdout).toContain("已改 0 个文件");
    expect(readFileSync(page, "utf8")).toBe(FIXED_PAGE);
  });

  it("--json 带 files / diff / summary;从仓库根加 --app 也能找到 frontend", () => {
    const { repo } = writeHost();
    const result = run(["test-id-props", "--json", "--app", "web"], repo);
    expect(result.code, result.stderr).toBe(0);
    const json = JSON.parse(result.stdout);
    expect(json.name).toBe("test-id-props");
    expect(json.write).toBe(false);
    expect(json.files.map((entry) => entry.file).sort()).toEqual(["apps/web/app/page.tsx", DEEP_PATH].sort());
    expect(json.files.find((entry) => entry.file === "apps/web/app/page.tsx").diff).toContain("+  return <Button href=\"/go\" variant=\"ghost\" size=\"sm\" testId=\"go\">Go</Button>;");
    expect(json.summary.changed).toBe(2);
  });
});

describe("用法与退出码", () => {
  it("--list / --help 退出 0", () => {
    const list = run(["--list"], tmpdir());
    expect(list.code).toBe(0);
    expect(list.stdout).toContain("table-catalog-labels");
    expect(list.stdout).toContain("test-id-props");
    expect(list.stdout).toContain("form-span");
    expect(list.stdout).not.toContain("cache-key");
    expect(list.stdout).not.toContain("badge-tones");
    expect(run(["--help"], tmpdir()).stdout).toContain("--write");
  });

  it("未知转换名、缺转换名、未知参数、找不到 frontend 根:退出 2", () => {
    const { frontend } = writeHost();
    const unknown = run(["no-such-transform"], frontend);
    expect(unknown.code).toBe(2);
    expect(unknown.stderr).toContain("未知转换");
    expect(run([], frontend).code).toBe(2);
    expect(run(["test-id-props", "--bogus"], frontend).code).toBe(2);
    const lost = mkdtempSync(path.join(tmpdir(), "easyui-codemod-empty-"));
    expect(run(["test-id-props"], lost).code).toBe(2);
  });
});
