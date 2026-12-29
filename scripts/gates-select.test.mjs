import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  TREE_SCANNERS,
  collectPublicFiles,
  describeDecision,
  changedPartFiles,
  failedTestFiles,
  filesWithParts,
  findFileReaders,
  hints,
  reExportSpecifiers,
  resolveSpecifier,
  selectGates,
  specCommand,
} from "./gates-select.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

const select = (changed, extra = {}) => selectGates({ changed, ...extra });

describe("selectGates narrow selection", () => {
  it("an empty change list selects nothing and reports empty", () => {
    const decision = select([]);
    expect(decision).toMatchObject({ empty: true, full: false, typecheck: false, api: false, alignment: false });
    expect(decision.smells).toEqual([]);
    expect(decision.related).toEqual([]);
    expect(decision.tests).toEqual([]);
    expect(describeDecision(decision)).toContain("不跑任何门禁");
  });

  it("a source change smells and relates just that file", () => {
    const decision = select(["src/format.ts"]);
    expect(decision.full).toBe(false);
    expect(decision.smells).toEqual(["src/format.ts"]);
    expect(decision.related).toEqual(["src/format.ts"]);
    // 没有改动的测试;只有遍历 src 的扫描测试会被补上。
    expect(decision.tests.length).toBeGreaterThan(0);
    expect(decision.tests.every((test) => TREE_SCANNERS.some((scanner) => scanner.test === test))).toBe(true);
    expect(decision.typecheck).toBe(true);
    expect(decision.api).toBe(false);
  });

  it("a plain test change runs the test without typecheck", () => {
    const decision = select(["src/format.test.ts", "scripts/doctor.test.mjs"]);
    // src 下的测试文件也在 Tailwind 扫描范围内,会补上 tailwind-source。
    expect(decision.tests).toEqual(["src/format.test.ts", "scripts/doctor.test.mjs", "gallery/src/tailwind-source.test.ts"]);
    expect(decision.related).toEqual([]);
    expect(decision.typecheck).toBe(false);
  });

  it("test-lint gets changed tests and test helpers; the scanner or its baseline switches it to a full scan", () => {
    const decision = select(["src/format.ts", "src/format.test.ts", "src/table/row-motion-test-utils.tsx", "src/watermark/codec/test/photo.ts"]);
    expect(decision.testLint).toEqual(["src/format.test.ts", "src/table/row-motion-test-utils.tsx", "src/watermark/codec/test/photo.ts"]);
    expect(decision.testLintFull).toBe(false);
    expect(select([".test-lint-baseline.json"]).testLintFull).toBe(true);
    expect(select(["scripts/shell-mock-seams.mjs"]).testLintFull).toBe(true);
    expect(select(["scripts/test-lint-rules.mjs"]).full).toBe(false);
  });

  it("type-test files are part of the typecheck", () => {
    expect(select(["src/primitives/button.types.test.ts"]).typecheck).toBe(true);
  });

  it("gallery sources and specs typecheck and smell; only sources enter vitest related", () => {
    const decision = select(["gallery/tests/alignment.spec.ts", "gallery/src/pages/x.tsx"]);
    expect(decision.typecheck).toBe(true);
    expect(decision.smells).toEqual(["gallery/tests/alignment.spec.ts", "gallery/src/pages/x.tsx"]);
    expect(decision.related).toEqual(["gallery/src/pages/x.tsx"]);
    expect(decision.tests).not.toContain("gallery/tests/alignment.spec.ts");
  });

  it("documentation does not typecheck or run anything", () => {
    const decision = select(["README.md", "docs/GATES.md", "CHANGELOG.md"]);
    expect(decision.typecheck).toBe(false);
    expect(decision.smells).toEqual([]);
    expect(decision.related).toEqual([]);
    expect(decision.api).toBe(false);
  });
});

describe("selectGates forces full", () => {
  it.each([
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "gallery/package.json",
    "vitest.config.ts",
    "tsconfig.json",
    "tsconfig.type-tests.json",
    "gallery/tsconfig.json",
    "eslint.config.mjs",
    "eslint.smells.config.mjs",
    ".code-smells-baseline.json",
    "scripts/check-smells.mjs",
    "scripts/smells-core.mjs",
    "scripts/eslint-plugin-easy-ui/index.mjs",
    "scripts/gates.sh",
    "scripts/gates-select.mjs",
    ".github/workflows/gates.yml",
    "gallery/vite.config.ts",
    "gallery/playwright.config.ts",
  ])("%s", (file) => {
    const decision = select([file]);
    expect(decision.full).toBe(true);
    expect(decision.reasons[0]).toContain(file);
    expect(describeDecision(decision)).toContain("强制全量");
  });

  it("a deleted source file forces full because its dependants are unknowable", () => {
    const decision = selectGates({ changed: [], deleted: ["src/primitives/old.tsx"] });
    expect(decision.full).toBe(true);
    expect(decision.reasons.join()).toContain("src/primitives/old.tsx");
  });

  it("a deleted test file does not force full", () => {
    expect(selectGates({ changed: [], deleted: ["src/old.test.ts"] }).full).toBe(false);
  });

  it("a deleted forced-full file still forces full", () => {
    expect(selectGates({ changed: [], deleted: ["vitest.config.ts"] }).full).toBe(true);
  });
});

describe("selectGates api:check", () => {
  const publicFiles = ["src/index.ts", "src/primitives/index.ts", "src/primitives/button.tsx"];

  it("runs when a public entry or a file re-exported from it changes", () => {
    for (const file of publicFiles) {
      const decision = select([file], { publicFiles });
      expect(decision.api).toBe(true);
      expect(decision.apiReasons[0]).toContain(file);
    }
  });

  it("skips for a source file that no entry re-exports", () => {
    expect(select(["src/primitives/internal.ts"], { publicFiles }).api).toBe(false);
  });

  it("skips for a public file's test", () => {
    expect(select(["src/primitives/button.test.tsx"], { publicFiles }).api).toBe(false);
  });

  it("runs for the snapshot file and its scripts", () => {
    expect(select(["api-surface.json"]).api).toBe(true);
    expect(select(["scripts/api-surface-parts.mjs"]).api).toBe(true);
  });

  it("runs when a changed production file carries data-part", () => {
    const decision = select(["src/primitives/internal.tsx"], { publicFiles, partFiles: ["src/primitives/internal.tsx"] });
    expect(decision.api).toBe(true);
    expect(decision.apiReasons[0]).toContain("data-part");
  });
});

describe("selectGates gallery alignment", () => {
  it.each([
    "gallery/src/pages/card.tsx",
    "src/primitives/card.tsx",
    "src/theme.css",
    "src/table/table.css",
    "src/tokens.ts",
    "src/tokens-base.ts",
    "src/motion-policy.tsx",
    "src/antd/select.tsx",
    "src/enterprise/topbar.tsx",
    "src/enterprise-local-accounts/create-modal.tsx",
    "src/templates/settings-page-template.tsx",
    "src/charts/line-chart.tsx",
    "src/watermark/visible-mark.tsx",
    "src/file-browser/file-browser.tsx",
    "src/pdf/pdf-viewer.tsx",
    "src/upload/upload-zone.tsx",
    "src/rich-text/editor.tsx",
    "src/compact/density.ts",
    "src/appearance/appearance-provider.tsx",
    "src/workspace/workspace-frame.tsx",
    "src/reader/document-reader.tsx",
    "src/sortable/sortable-list.tsx",
    "src/export-ui/export-chooser.tsx",
    "src/icons/icon.tsx",
    "src/search/facet-panel.tsx",
    "src/dingtalk/auth-ui.tsx",
  ])("%s suggests the alignment run", (file) => {
    const decision = select([file]);
    expect(decision.alignment).toBe(true);
    expect(describeDecision(decision)).toContain("--project=alignment");
  });

  it.each([
    "src/format.ts",
    "src/primitives/card.test.tsx",
    "src/enterprise/topbar.behavior.test.tsx",
    "src/data/query.ts",
    "src/search/pinyin-syllables.ts",
    "src/dingtalk/session.ts",
    "gallery/scripts/bundle-core.mjs",
    "gallery/src/coverage.test.ts",
    "gallery/README.md",
    "docs/GATES.md",
  ])("%s does not", (file) => {
    expect(select([file]).alignment).toBe(false);
  });
});

describe("selectGates gallery specs", () => {
  it("a changed spec prints its own Playwright command instead of the generic alignment hint", () => {
    const decision = select(["gallery/tests/layers.spec.ts"]);
    expect(decision.specs).toEqual(["gallery/tests/layers.spec.ts"]);
    expect(decision.alignment).toBe(false);
    expect(hints(decision)).toEqual([expect.stringContaining("pnpm --dir gallery exec playwright test tests/layers.spec.ts")]);
    expect(describeDecision(decision)).toContain("playwright test tests/layers.spec.ts");
  });

  it("several specs share one command; non-spec files under gallery/tests are not specs", () => {
    expect(specCommand(["gallery/tests/a.spec.ts", "gallery/tests/b.spec.ts"])).toBe("pnpm --dir gallery exec playwright test tests/a.spec.ts tests/b.spec.ts");
    expect(select(["gallery/tests/__screenshots__/linux/x.png"]).specs).toEqual([]);
  });

  it("a visual source change alongside a spec prints both hints", () => {
    expect(hints(select(["src/primitives/card.tsx", "gallery/tests/motion.spec.ts"]))).toHaveLength(2);
  });

  it("nothing visual means no hints", () => {
    expect(hints(select(["src/format.ts"]))).toEqual([]);
  });
});

describe("selectGates tree scanners", () => {
  const scannerTests = (decision) => decision.tests.filter((test) => TREE_SCANNERS.some((scanner) => scanner.test === test)).sort();
  const names = (tests) => tests.map((test) => path.posix.basename(test)).sort();

  it("a production tsx pulls every scanner that walks src without importing the file", () => {
    const decision = select(["src/primitives/button.tsx"]);
    expect(names(scannerTests(decision))).toEqual(
      ["api-surface.test.mjs", "breakpoints.test.ts", "coverage.test.ts", "entry-fanout.test.mjs", "layer-tiers.test.ts", "runtime-regex-syntax.test.ts", "tailwind-source.test.ts", "typography.behavior.test.tsx", "unknown-class-rules.test.mjs"].sort(),
    );
    expect(decision.related).toEqual(["src/primitives/button.tsx"]);
  });

  it("a css file skips the ts-only scanners but still runs the class registry, breakpoints, typography and tailwind scanners", () => {
    expect(names(scannerTests(select(["src/table/table.css"])))).toEqual(
      ["breakpoints.test.ts", "tailwind-source.test.ts", "typography.behavior.test.tsx", "unknown-class-rules.test.mjs"].sort(),
    );
  });

  it("a test file under src is scanned by tailwind too, but no other scanner follows it", () => {
    expect(names(scannerTests(select(["src/format.test.ts"])))).toEqual(["tailwind-source.test.ts"]);
  });

  it("a src/table ts file runs the codemod test that reads it by a built path", () => {
    expect(names(scannerTests(select(["src/table/table-labels.ts"])))).toContain("codemod.test.mjs");
    expect(names(scannerTests(select(["src/table/table.css"])))).not.toContain("codemod.test.mjs");
  });

  it("the fan-out budget runs the fan-out ratchet", () => {
    expect(names(scannerTests(select(["scripts/entry-fanout-budget.json"])))).toEqual(["entry-fanout.test.mjs"]);
  });

  it("api-surface.json runs the gallery coverage scanner", () => {
    expect(names(scannerTests(select(["api-surface.json"])))).toEqual(["coverage.test.ts"]);
  });

  it("a testing-playwright mjs runs the data-part scanner and the breakpoints scanner", () => {
    expect(names(scannerTests(select(["src/testing-playwright/audits-page.mjs"])))).toEqual(["api-surface.test.mjs", "breakpoints.test.ts", "tailwind-source.test.ts"].sort());
  });

  it("a gallery page tsx runs the class registry, data-part and copy scanners only", () => {
    expect(names(scannerTests(select(["gallery/src/pages/card.tsx"])))).toEqual(["api-surface.test.mjs", "demo-copy.test.ts", "unknown-class-rules.test.mjs"]);
  });

  it("a deleted test file and unrelated files pull nothing", () => {
    expect(scannerTests(selectGates({ changed: [], deleted: ["scripts/old.test.mjs"] }))).toEqual([]);
    expect(scannerTests(select(["scripts/doctor.mjs", "docs/COMPONENTS.md", "README.md"]))).toEqual([]);
  });

  it("changed tests and scanner tests are merged without duplicates", () => {
    const decision = select(["src/breakpoints.test.ts", "src/primitives/layer-tiers.test.ts", "src/format.ts", "src/primitives/button.tsx"]);
    expect(decision.tests.filter((test) => test === "src/breakpoints.test.ts")).toHaveLength(1);
    expect(decision.tests).toEqual(expect.arrayContaining(["src/breakpoints.test.ts", "src/primitives/layer-tiers.test.ts", "gallery/src/coverage.test.ts"]));
  });

  it("every scanner test exists, and every test that walks the repo tree with readdirSync is registered", () => {
    const registered = new Set(TREE_SCANNERS.map((scanner) => scanner.test));
    for (const test of registered) expect(existsSync(path.join(ROOT, test)), test).toBe(true);
    const walkers = [];
    const visit = (dir) => {
      for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) visit(rel);
        else if (/\.test\.(ts|tsx|mjs)$/.test(entry.name)) {
          const text = readFileSync(path.join(ROOT, rel), "utf8");
          // 只遍历临时目录的测试不在此列:真正扫仓库树的测试都会用 import.meta 定位仓库。
          if (/readdirSync\(/.test(text) && /import\.meta\.(dirname|url)/.test(text) && !rel.startsWith("scripts/gates-")) walkers.push(rel);
        }
      }
    };
    for (const dir of ["src", "scripts", "gallery/src", "gallery/scripts"]) visit(dir);
    expect(walkers.filter((test) => !registered.has(test))).toEqual([]);
  });
});

describe("selectGates file readers", () => {
  const sources = {
    "src/theme-fonts.test.ts": 'readFileSync(new URL("./theme.css", import.meta.url))',
    "src/table/table-expandable-root.behavior.test.tsx": 'readFileSync(resolve(import.meta.dirname, "table.css"))',
    "src/design-spec.test.ts": 'new URL("../docs/DESIGN-SPEC.md", import.meta.url)',
    "src/format.test.ts": "format()",
  };

  it("css and docs files map to the tests that mention their file name", () => {
    expect(findFileReaders(["src/theme.css"], () => sources)).toEqual(["src/theme-fonts.test.ts"]);
    expect(findFileReaders(["src/table/table.css", "docs/DESIGN-SPEC.md"], () => sources)).toEqual([
      "src/table/table-expandable-root.behavior.test.tsx",
      "src/design-spec.test.ts",
    ]);
  });

  it("root docs, config and test files never load the test sources; unmentioned files match nothing", () => {
    const load = () => {
      throw new Error("should not load");
    };
    expect(findFileReaders(["README.md", "CHANGELOG.md", "src/format.test.ts", "scripts/doctor.cli.test.mjs", "api-surface.json"], load)).toEqual([]);
    expect(findFileReaders(["src/other.css", "src/primitives/button.tsx"], () => sources)).toEqual([]);
  });

  it("UI-RULES.md, spawned scripts and source files read as text map to the tests naming them", () => {
    const readers = {
      "scripts/doctor.rules.test.mjs": 'readFileSync(UI_RULES_PATH) // UI-RULES.md',
      "scripts/doctor.cli.test.mjs": 'fileURLToPath(new URL("./doctor.mjs", import.meta.url))',
      "src/demo/data-kit.test.ts": 'new URL("../../scripts/check-demo-bundle.mjs", import.meta.url)',
      "src/templates/settings-geometry.test.ts": 'readFileSync(join(__dirname, "settings-group.tsx"), "utf8")',
      "src/format.test.ts": "format()",
    };
    expect(findFileReaders(["UI-RULES.md"], () => readers)).toEqual(["scripts/doctor.rules.test.mjs"]);
    expect(findFileReaders(["scripts/doctor.mjs"], () => readers)).toEqual(["scripts/doctor.cli.test.mjs"]);
    expect(findFileReaders(["scripts/check-demo-bundle.mjs"], () => readers)).toEqual(["src/demo/data-kit.test.ts"]);
    expect(findFileReaders(["src/templates/settings-group.tsx"], () => readers)).toEqual(["src/templates/settings-geometry.test.ts"]);
  });

  it("readerTests join the selected tests", () => {
    const decision = selectGates({ changed: ["src/theme.css"], readerTests: ["src/theme-fonts.test.ts"] });
    expect(decision.tests).toContain("src/theme-fonts.test.ts");
  });
});

describe("failedTestFiles", () => {
  it("lists failed files relative to the root, sorted and de-duplicated", () => {
    const report = {
      testResults: [
        { name: "/repo/src/b.test.ts", status: "failed" },
        { name: "/repo/src/a.test.ts", status: "passed" },
        { name: "/repo/scripts/c.test.mjs", status: "failed" },
        { name: "/repo/src/b.test.ts", status: "failed" },
      ],
    };
    expect(failedTestFiles(report, "/repo")).toEqual(["scripts/c.test.mjs", "src/b.test.ts"]);
  });

  it("a report without failures or without testResults yields nothing", () => {
    expect(failedTestFiles({ testResults: [{ name: "/repo/src/a.test.ts", status: "passed" }] }, "/repo")).toEqual([]);
    expect(failedTestFiles({}, "/repo")).toEqual([]);
  });
});

describe("public surface closure", () => {
  const files = {
    "src/index.ts": 'export * from "./primitives";\nexport type { A } from "./types";\nexport { b } from "./b.ts";\nimport x from "./not-an-export";',
    "src/primitives/index.ts": 'export {\n  Button,\n  type ButtonProps,\n} from "./button";\nexport * as ns from "../ns";',
    "src/primitives/button.tsx": 'export { z } from "./deep/z";',
    "src/types.ts": "export type A = 1;",
    "src/b.ts.ts": "export const b = 1;",
    "src/ns.ts": 'export * from "pkg";',
    "src/primitives/deep/z.ts": "export const z = 1;",
    "src/orphan.ts": "export const o = 1;",
  };
  const read = (file) => files[file] ?? null;
  const exists = (file) => file in files;

  it("extracts only relative re-export specifiers, including multi-line braces", () => {
    expect(reExportSpecifiers(files["src/index.ts"])).toEqual(["./primitives", "./types", "./b.ts"]);
    expect(reExportSpecifiers(files["src/primitives/index.ts"])).toEqual(["./button", "../ns"]);
    expect(reExportSpecifiers(files["src/ns.ts"])).toEqual([]);
  });

  it("resolves a specifier to a file, a .ts/.tsx file or an index file", () => {
    expect(resolveSpecifier("src/index.ts", "./primitives", exists)).toBe("src/primitives/index.ts");
    expect(resolveSpecifier("src/primitives/index.ts", "./button", exists)).toBe("src/primitives/button.tsx");
    expect(resolveSpecifier("src/index.ts", "./b.ts", exists)).toBe("src/b.ts.ts");
    expect(resolveSpecifier("src/index.ts", "./missing", exists)).toBeNull();
  });

  it("collects the transitive re-export closure and leaves unrelated files out", () => {
    const result = collectPublicFiles(["src/index.ts"], read, exists);
    expect([...result].sort()).toEqual(
      ["src/b.ts.ts", "src/index.ts", "src/ns.ts", "src/primitives/button.tsx", "src/primitives/deep/z.ts", "src/primitives/index.ts", "src/types.ts"].sort(),
    );
    expect(result.has("src/orphan.ts")).toBe(false);
  });

  it("survives re-export cycles", () => {
    const cyclic = { "src/a.ts": 'export * from "./b";', "src/b.ts": 'export * from "./a";' };
    const result = collectPublicFiles(["src/a.ts"], (f) => cyclic[f] ?? null, (f) => f in cyclic);
    expect([...result].sort()).toEqual(["src/a.ts", "src/b.ts"]);
  });

  it("finds production files that write data-part, conservatively matching any `part =` / `part:` form", () => {
    const sources = {
      "src/a.tsx": '<div data-part="card" />',
      "src/b.tsx": '<Region part="header" />',
      "src/c.ts": 'const slots = { part: "footer" };',
      "src/d.tsx": "const slots = { part: kind ? 'a' : 'b' };",
      "src/e.tsx": "const unrelated = 1;",
      "src/a.test.tsx": '<div data-part="card" />',
      "gallery/src/x.tsx": '<div data-part="card" />',
    };
    expect(filesWithParts(Object.keys(sources), (f) => sources[f])).toEqual(["src/a.tsx", "src/b.tsx", "src/c.ts", "src/d.tsx"]);
  });

  it("also flags a file whose last data-part was removed (base had one, current has none)", () => {
    const base = { "src/primitives/internal.tsx": '<i data-part="sep" />', "src/primitives/other.tsx": "const x = 1;" };
    const current = { "src/primitives/internal.tsx": "<i />", "src/primitives/other.tsx": "const x = 2;", "src/primitives/new.tsx": '<i data-part="n" />' };
    const files = Object.keys(current);
    const result = changedPartFiles(files, (f) => current[f] ?? null, (f) => base[f] ?? null);
    expect(result).toEqual(["src/primitives/internal.tsx", "src/primitives/new.tsx"]);
    const decision = select(["src/primitives/internal.tsx"], { partFiles: result });
    expect(decision.api).toBe(true);
  });
});
