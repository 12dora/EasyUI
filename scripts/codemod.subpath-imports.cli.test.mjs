/**
 * `easyui-codemod subpath-imports` 端到端:临时宿主(装了缩小的 api-surface.json)里真的 spawn 一次 CLI,
 * 盯默认只预览、--write 往返、幂等、node_modules / vendor 不被触碰,以及读的是已安装包的 surface。
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { PACKAGE_TEXT, SURFACE_TEXT } from "./__fixtures__/subpath-surface.mjs";

const CLI = fileURLToPath(new URL("./codemod.mjs", import.meta.url));
const ROOT = "@easy-enterprise/ui";

const PAGE = `import { Button, type ButtonProps, DataTable, Field, EasyUIProvider } from "${ROOT}";
import { useAsyncData } from "${ROOT}/data";

export const Page = (props: ButtonProps) => <Button {...props} />;
`;

const FIXED_PAGE = `import { EasyUIProvider } from "${ROOT}";
import { Button, type ButtonProps } from "${ROOT}/primitives/button";
import { DataTable } from "${ROOT}/table";
import { Field } from "${ROOT}/primitives";
import { useAsyncData } from "${ROOT}/data";

export const Page = (props: ButtonProps) => <Button {...props} />;
`;

function writeHost() {
  const frontend = path.join(mkdtempSync(path.join(tmpdir(), "easyui-subpath-")), "frontend");
  const files = {
    "pnpm-workspace.yaml": 'packages:\n  - "apps/*"\n',
    "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { [ROOT]: "file:../../vendor/ui.tgz" } }),
    "apps/web/node_modules/@easy-enterprise/ui/package.json": PACKAGE_TEXT,
    "apps/web/node_modules/@easy-enterprise/ui/api-surface.json": SURFACE_TEXT,
    "apps/web/app/page.tsx": PAGE,
    "apps/web/app/page.test.tsx": `vi.mock("${ROOT}", () => ({}));\n`,
    "apps/web/node_modules/dep/page.tsx": PAGE,
    "vendor/page.tsx": PAGE,
  };
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(frontend, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  return { frontend, page: path.join(frontend, "apps/web/app/page.tsx") };
}

function run(args, cwd) {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8" });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

describe("subpath-imports CLI", () => {
  it("默认只预览:打印 diff 与「保留在根入口」的说明,文件不变", () => {
    const { frontend, page } = writeHost();
    const result = run(["subpath-imports"], frontend);
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain("预览");
    expect(result.stdout).toContain(`+import { DataTable } from "${ROOT}/table";`);
    expect(result.stdout).toContain("[跳过] apps/web/app/page.tsx:1: EasyUIProvider 没有对应的子路径入口");
    expect(readFileSync(page, "utf8")).toBe(PAGE);
  });

  it("--write 往返:用已安装包的 surface 改写、node_modules / vendor 不被触碰、再跑一次没有改动", () => {
    const { frontend, page } = writeHost();
    const written = run(["subpath-imports", "--write", "--cwd", frontend], frontend);
    expect(written.code, written.stderr).toBe(0);
    expect(written.stdout).toContain("已写入");
    expect(readFileSync(page, "utf8")).toBe(FIXED_PAGE);
    expect(readFileSync(path.join(frontend, "apps/web/node_modules/dep/page.tsx"), "utf8")).toBe(PAGE);
    expect(readFileSync(path.join(frontend, "vendor/page.tsx"), "utf8")).toBe(PAGE);
    const again = run(["subpath-imports", "--write"], frontend);
    expect(again.code).toBe(0);
    expect(again.stdout).toContain("已改 0 个文件");
    expect(readFileSync(page, "utf8")).toBe(FIXED_PAGE);
  });

  it("测试里 mock 了根入口：文本报告和 --json 都给出醒目警告与文件清单，mock 文件不被改写", () => {
    const { frontend } = writeHost();
    const text = run(["subpath-imports", "--write"], frontend).stdout;
    expect(text).toContain("!!! [警告] 1 个文件 mock 了根入口");
    expect(text).toContain("    - apps/web/app/page.test.tsx");
    expect(readFileSync(path.join(frontend, "apps/web/app/page.test.tsx"), "utf8")).toBe(`vi.mock("${ROOT}", () => ({}));\n`);
    const json = JSON.parse(run(["subpath-imports", "--json"], frontend).stdout);
    expect(json.warnings).toEqual([expect.objectContaining({ code: "root-mock", files: ["apps/web/app/page.test.tsx"] })]);
  });

  it("--list 带 subpath-imports", () => {
    expect(run(["--list"], tmpdir()).stdout).toContain("subpath-imports");
  });
});
