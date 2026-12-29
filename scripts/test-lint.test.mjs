// @vitest-environment node
// easyui-check-test-lint:预处理、四条规则、基线棘轮、CLI(内存 FsLike)。
import { describe, expect, it } from "vitest";

import { checkLegacyMocks } from "./doctor-checks-extra.mjs";
import { isShellMockSeam, SHELL_MOCK_SEAMS } from "./shell-mock-seams.mjs";
import { compareBaseline, formatBaseline, tightenBaseline } from "./test-lint-baseline.mjs";
import { DEFAULT_INCLUDE, globsToRegExp, matchesScope, resolveConfig } from "./test-lint-files.mjs";
import { lintSource } from "./test-lint-rules.mjs";
import { maskSource } from "./test-lint-source.mjs";
import { BASELINE_FILE, main, UsageError } from "./test-lint.mjs";

const EXPORTS = new Set([".", "./shell", "./testing", "./primitives/button"]);
const lint = (text, kind = "test") => lintSource(text, { kind, exports: EXPORTS });
const rules = (text, kind) => lint(text, kind).map((finding) => `${finding.line}:${finding.rule}`);

describe("maskSource", () => {
  it("blanks comments, strings, templates and regex literals but keeps offsets and lines", () => {
    const text = 'a("x"); // setTimeout(r, 9)\nconst re = /setTimeout\\(/; `t ${b("y")} u`;\n/* c */ d';
    const masked = maskSource(text);
    expect(masked.code).toHaveLength(text.length);
    expect(masked.code.split("\n")).toHaveLength(3);
    expect(masked.code).not.toMatch(/setTimeout/);
    expect(masked.code).toContain('b(" ")');
    expect(masked.strings.map((entry) => [entry.value, Boolean(entry.prefix)])).toEqual([["x", false], ["t ", true], ["y", false]]);
    expect(masked.comments.map((entry) => entry.text)).toEqual(["// setTimeout(r, 9)", "/* c */"]);
  });

  it("does not treat a JSX closing tag as a regex", () => {
    expect(maskSource("x = <div>a</div>; setTimeout(f, 5);").code).toContain("setTimeout(f, 5)");
  });
});

describe("real-wait", () => {
  it("flags positive or non-literal delays, not zero or omitted ones", () => {
    const text = [
      "await new Promise((r) => setTimeout(r, 300));",
      "window.setTimeout(done, 1_000);",
      "setTimeout(r, 0); setTimeout(r);",
      "setTimeout(r, DELAY);",
      "const ZERO = 0; setTimeout(r, ZERO);",
      "setTimeout(r, (40 + 10) / 2); setTimeout(r, 2 * 0);",
    ].join("\n");
    expect(rules(text)).toEqual(["1:real-wait", "2:real-wait", "4:real-wait", "6:real-wait"]);
    expect(lint(text)[3].message).toContain("25ms");
    expect(lint(text)[0].message).toContain("300ms");
    expect(lint(text)[2].message).toContain("非字面量延时 DELAY");
  });

  it("judges a wait helper at its call sites", () => {
    const text = [
      "const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));",
      "const settleAll = async () => { await wait(0); await wait(0); };",
      "it('x', async () => { await wait(300); await wait(LATER); });",
    ].join("\n");
    expect(lint(text, "helper").map((finding) => finding.message.split(":")[0])).toEqual(["wait(300) 等待 300ms", "wait(LATER) 等待 非字面量延时 LATER"]);
  });

  it("uses the helper's default delay and flags an uncalled (exported) helper at its definition", () => {
    expect(rules("async function settle(ms = 20) {\n  await new Promise((r) => setTimeout(r, ms));\n}\nawait settle();\nawait settle(0);", "helper")).toEqual(["4:real-wait"]);
    expect(rules("export function sleep(ms) {\n  return new Promise((r) => setTimeout(r, ms));\n}", "helper")).toEqual(["1:real-wait"]);
  });

  it("skips files on fake timers and ignores comments / strings; flags waitForTimeout", () => {
    expect(rules("vi.useFakeTimers();\nsetTimeout(r, 300);")).toEqual([]);
    expect(rules("// vi.useFakeTimers()\nsetTimeout(r, 300);")).toEqual(["2:real-wait"]);
    expect(rules('const s = "setTimeout(r, 300)"; // setTimeout(r, 300)')).toEqual([]);
    expect(rules("await page.waitForTimeout(100);")).toEqual(["1:real-wait"]);
  });
});

describe("deep-import", () => {
  it("flags node_modules / src paths and unexported subpaths in every specifier position", () => {
    const text = [
      'import { x } from "../node_modules/@easy-enterprise/ui/src/table/data-table";',
      'vi.mock("@easy-enterprise/ui/src/primitives/button", () => ({}));',
      'const m = await vi.importActual<typeof import("@easy-enterprise/ui/internal")>("@easy-enterprise/ui/internal");',
      'export * from "../node_modules/lodash/fp";',
      'import { Button } from "@easy-enterprise/ui/primitives/button";',
      'const label = "../node_modules/@easy-enterprise/ui/src/x";',
    ].join("\n");
    expect(rules(text)).toEqual(["1:deep-import", "2:deep-import", "3:deep-import", "3:deep-import", "4:deep-import"]);
    expect(lint(text)[3].message).toContain("不在 @easy-enterprise/ui 的 exports 里");
  });

  it("allows the sanctioned shell mock seams, with or without extension", () => {
    const text = SHELL_MOCK_SEAMS.map((seam) => `vi.mock("../node_modules/@easy-enterprise/ui/${seam}", async () => ({}));`).join("\n");
    expect(rules(`${text}\nconst c = await import("../../node_modules/@easy-enterprise/ui/src/shell/nav-intent-context.tsx");`)).toEqual([]);
    expect(isShellMockSeam("@easy-enterprise/ui/src/shell/Sidebar")).toBe(true);
    expect(isShellMockSeam("../node_modules/@easy-enterprise/ui/src/shell/AppShell")).toBe(false);
    expect(isShellMockSeam("../vendor/@easy-enterprise/ui/src/shell/Sidebar")).toBe(false);
  });

  it("doctor's legacy-test-mocks fix names the same seam list", () => {
    const fs = memoryFs({ "a.test.tsx": 'vi.mock("../../packages/easy-enterprise/src/shell/Sidebar");' });
    const { fix } = checkLegacyMocks({ fs, app: { dir: "." } });
    for (const seam of SHELL_MOCK_SEAMS) expect(fix).toContain(seam);
    expect(fix).toContain("easyui-check-test-lint");
  });
});

describe("local-shell", () => {
  it("flags createRoot and local settle / flush / tick functions in test files only", () => {
    const text = [
      'import { createRoot } from "react-dom/client";',
      "const root = createRoot(host);",
      "async function settle() { await act(async () => {}); }",
      "const flush = async () => { await Promise.resolve(); };",
      "const tick = vi.fn();",
      "for (let tick = 0; tick < 3; tick += 1) {}",
      "let settle: (value: boolean) => void = () => undefined;",
    ].join("\n");
    expect(rules(text)).toEqual(["2:local-shell", "3:local-shell", "4:local-shell"]);
    expect(rules(text, "helper")).toEqual([]);
  });
});

describe("test-lint-allow", () => {
  it("suppresses on the same or the next line, optionally per rule", () => {
    const text = [
      "setTimeout(r, 300); // test-lint-allow: 真实 IndexedDB 回调",
      "// test-lint-allow real-wait: 第三方库只认墙钟",
      "setTimeout(r, 300);",
      "/* test-lint-allow deep-import: 迁移中 */",
      "setTimeout(r, 300);",
    ].join("\n");
    expect(rules(text)).toEqual(["5:real-wait"]);
  });

  it("an allow without a reason suppresses but is its own finding", () => {
    expect(rules("// test-lint-allow\nsetTimeout(r, 300);\nsetTimeout(r, 1); // test-lint-allow real-wait:")).toEqual(["1:allow-without-reason", "3:allow-without-reason"]);
  });
});

describe("baseline", () => {
  const found = [
    { file: "a.test.tsx", rule: "real-wait" },
    { file: "a.test.tsx", rule: "real-wait" },
    { file: "b.test.tsx", rule: "local-shell" },
  ];
  const everything = { scanned: () => true, exists: () => true };

  it("fails only above the baseline and reports what shrank", () => {
    const baseline = { "a.test.tsx": { "real-wait": 2 }, "c.test.tsx": { "local-shell": 3 } };
    const result = compareBaseline(found, baseline, { scanned: () => true, exists: (file) => file !== "c.test.tsx" });
    expect(result.regressions).toEqual([{ file: "b.test.tsx", rule: "local-shell", count: 1, baseline: 0 }]);
    expect(result.improvements).toEqual([{ file: "c.test.tsx", rule: "local-shell", count: 0, baseline: 3 }]);
  });

  it("partial scans leave unscanned existing files alone", () => {
    const result = compareBaseline([], { "x.test.tsx": { "real-wait": 1 } }, { scanned: () => false, exists: () => true });
    expect(result.improvements).toEqual([]);
  });

  it("tightening takes the minimum, drops deleted files and zeros, never raises or adds", () => {
    const baseline = { "a.test.tsx": { "real-wait": 5, "local-shell": 1 }, "gone.test.tsx": { "real-wait": 2 } };
    const { next, refused, shrunk } = tightenBaseline(found, baseline, (file) => file !== "gone.test.tsx");
    expect(next).toEqual({ "a.test.tsx": { "real-wait": 2 } });
    expect(shrunk).toBe(3);
    expect(refused).toEqual([{ file: "b.test.tsx", rule: "local-shell", count: 1, baseline: 0 }]);
    expect(compareBaseline(found, next, everything).regressions).toHaveLength(1);
  });

  it("formats sorted, stable JSON", () => {
    expect(formatBaseline({ "b.ts": { "real-wait": 1 }, "a.ts": { "real-wait": 2, "deep-import": 1, "local-shell": 0 } })).toBe(
      '{\n  "a.ts": {\n    "deep-import": 1,\n    "real-wait": 2\n  },\n  "b.ts": {\n    "real-wait": 1\n  }\n}\n',
    );
  });
});

describe("scope", () => {
  it("default globs cover tests and helpers, exclude Playwright / e2e / fixtures", () => {
    const config = resolveConfig(undefined);
    for (const file of ["a.test.tsx", "lib/x.test.ts", "c/x.test-support.tsx", "c/x.test.mocks.tsx", "c/x-test-kit.ts", "src/row-test-utils.tsx", "tests/setup.ts", "src/test/render.tsx"]) {
      expect(matchesScope(file, config), file).toBe(true);
    }
    for (const file of ["a.tsx", "tests/routes.spec.ts", "e2e/a.test.ts", "scripts/__fixtures__/a.test.ts", "node_modules/x/a.test.ts", "types/a.d.ts"]) {
      expect(matchesScope(file, config), file).toBe(false);
    }
    expect(globsToRegExp(DEFAULT_INCLUDE).test("x.test.mjs")).toBe(true);
  });

  it("package.json test-lint narrows roots and adds excludes; bad shapes throw", () => {
    const config = resolveConfig({ roots: ["components/"], exclude: ["components/legacy/**"] });
    expect(matchesScope("components/a.test.tsx", config)).toBe(true);
    expect(matchesScope("lib/a.test.tsx", config)).toBe(false);
    expect(matchesScope("components/legacy/a.test.tsx", config)).toBe(false);
    expect(() => resolveConfig({ root: ["x"] })).toThrow(/不认识 root/);
    expect(() => resolveConfig({ exclude: "x" })).toThrow(/字符串数组/);
  });
});

/** 内存 FsLike:{ 相对路径: 内容 }。 */
function memoryFs(files) {
  return {
    files,
    readFile: (file) => files[file] ?? null,
    exists: (file) => file in files,
    list(dir) {
      const prefix = dir === "." ? "" : `${dir}/`;
      const names = new Set();
      for (const file of Object.keys(files)) {
        if (!file.startsWith(prefix)) continue;
        const [head, ...rest] = file.slice(prefix.length).split("/");
        names.add(rest.length > 0 ? `${head}/` : head);
      }
      return [...names];
    },
    writeFile(file, text) {
      files[file] = text;
    },
  };
}

function run(argv, files) {
  const out = [];
  const code = main(argv, { cwd: "/app", fs: memoryFs(files), exports: EXPORTS, write: (text) => out.push(text), now: () => 0 });
  return { code, out: out.join("\n") };
}

const app = () => ({
  "package.json": "{}",
  "components/a.test.tsx": "setTimeout(r, 300);\n",
  "components/b.test.tsx": "it('x', () => {});\n",
  "tests/routes.spec.ts": "await page.waitForTimeout(300);\n",
  "tests/helper.ts": 'import { test } from "@playwright/test";\nawait page.waitForTimeout(300);\n',
});

describe("CLI", () => {
  it("without a baseline every finding is new; --init records them; then the check passes", () => {
    const files = app();
    const first = run([], files);
    expect(first.code).toBe(1);
    expect(first.out).toContain("components/a.test.tsx:1 real-wait");
    expect(first.out).not.toContain("tests/");
    expect(run(["--init"], files).code).toBe(0);
    expect(files[BASELINE_FILE]).toBe('{\n  "components/a.test.tsx": {\n    "real-wait": 1\n  }\n}\n');
    expect(run([], files)).toMatchObject({ code: 0, out: expect.stringContaining("未超基线") });
    expect(() => run(["--init"], files)).toThrow(UsageError);
  });

  it("a new finding fails and lists only the regressed file / rule; a fix prints one tighten hint", () => {
    const files = { ...app(), [BASELINE_FILE]: '{ "components/a.test.tsx": { "real-wait": 1 } }' };
    files["components/b.test.tsx"] = 'const root = createRoot(host);\nsetTimeout(r, 300);\n';
    const failed = run([], files);
    expect(failed.code).toBe(1);
    expect(failed.out).toMatch(/2 处新增/);
    expect(failed.out).not.toContain("components/a.test.tsx");
    files["components/b.test.tsx"] = "\n";
    files["components/a.test.tsx"] = "\n";
    const passed = run(["--cwd", "."], files);
    expect(passed.code).toBe(0);
    expect(passed.out).toContain("1 项已减少,可运行 easyui-check-test-lint --update 收紧基线");
  });

  it("--update shrinks and refuses growth; --json reports totals and new flags", () => {
    const files = { ...app(), [BASELINE_FILE]: '{ "components/a.test.tsx": { "real-wait": 3 }, "gone.test.tsx": { "real-wait": 1 } }' };
    files["components/b.test.tsx"] = "setTimeout(r, 300);\n";
    const updated = run(["--update"], files);
    expect(updated.code).toBe(1);
    expect(updated.out).toContain("拒绝登记 1 项");
    expect(JSON.parse(files[BASELINE_FILE])).toEqual({ "components/a.test.tsx": { "real-wait": 1 } });
    const json = JSON.parse(run(["--json"], files).out);
    expect(json).toMatchObject({ ok: false, mode: "full", files: 2, totals: { "real-wait": 2 } });
    expect(json.findings.map((finding) => [finding.file, finding.new])).toEqual([["components/a.test.tsx", false], ["components/b.test.tsx", true]]);
  });

  it("--changed checks only the given in-scope files", () => {
    const files = app();
    expect(run(["--changed", "components/b.test.tsx", "components/missing.test.tsx", "lib/x.ts"], files)).toMatchObject({ code: 0, out: expect.stringContaining("检查 1 个改动文件") });
    expect(run(["--changed", "components/a.test.tsx"], files).code).toBe(1);
  });

  it("usage errors throw UsageError (exit 2)", () => {
    for (const argv of [["--nope"], ["--cwd"], ["--update", "--init"], ["--update", "--changed", "a.test.ts"]]) expect(() => run(argv, app()), argv.join(" ")).toThrow(UsageError);
    expect(() => run([], { ...app(), [BASELINE_FILE]: "[]" })).toThrow(/无法解析/);
    expect(() => run([], { ...app(), "package.json": '{ "test-lint": { "roots": "x" } }' })).toThrow(UsageError);
    expect(() => run([], { "a.test.ts": "" })).toThrow(/不是应用目录/);
  });
});
