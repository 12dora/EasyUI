/**
 * CHANGELOG 门禁的判定逻辑单测:哪些路径算公共变更、测试与 README 必须被排除、
 * CHANGELOG.md 本身在变更里时放行。
 */
import { describe, expect, it } from "vitest";

import { isAllZeroSha, isPublicChange, needsChangelog, parseArgs, publicChanges } from "./check-changelog.mjs";

describe("isPublicChange", () => {
  it.each([
    "api-surface.json",
    "src/theme.css",
    "src/layers.css",
    "src/table/table.css",
    "src/index.ts",
    "src/primitives/button.tsx",
    "src/shell/nav/deep/part.ts",
    "package.json",
    "eslint.smells.config.mjs",
    "scripts/check-smells.mjs",
    "scripts/smells-core.mjs",
    "scripts/eslint-plugin-easy-ui/index.mjs",
    "scripts/eslint-plugin-easy-ui/rules/no-adhoc-card.mjs",
  ])("%s 算公共变更", (file) => {
    expect(isPublicChange(file)).toBe(true);
  });

  it.each([
    "src/primitives/button.test.tsx",
    "src/primitives/button.behavior.test.tsx",
    "src/format.test.ts",
    "src/README.md",
    "src/primitives/README.md",
    "scripts/api-surface.mjs",
    "docs/ENTERPRISE-ROADMAP.md",
    "scripts/smells-core.test.mjs",
    "scripts/eslint-plugin-easy-ui/rules/no-adhoc-card.test.mjs",
    "scripts/api-surface.mjs",
    "gallery/package.json",
    ".github/workflows/gates.yml",
    "gallery/src/main.tsx",
  ])("%s 不算公共变更", (file) => {
    expect(isPublicChange(file)).toBe(false);
  });

  it("兼容反斜杠路径", () => {
    expect(isPublicChange("src\\primitives\\button.tsx")).toBe(true);
    expect(isPublicChange("src\\primitives\\button.test.tsx")).toBe(false);
  });

  it("名字里带 test 但不是 .test. 后缀的源码仍算公共变更", () => {
    expect(isPublicChange("src/primitives/test-id.ts")).toBe(true);
  });
});

describe("needsChangelog", () => {
  it("没有任何变更时不需要", () => {
    expect(needsChangelog([])).toBe(false);
  });

  it("只改测试 / README / 文档时不需要", () => {
    expect(needsChangelog(["src/a.test.ts", "src/README.md", "docs/x.md"])).toBe(false);
  });

  it("改了源码但没动 CHANGELOG.md 时需要", () => {
    expect(needsChangelog(["src/primitives/button.tsx"])).toBe(true);
    expect(needsChangelog(["api-surface.json", "src/a.test.ts"])).toBe(true);
  });

  it("同批改动里带 CHANGELOG.md 时放行", () => {
    expect(needsChangelog(["src/primitives/button.tsx", "CHANGELOG.md"])).toBe(false);
  });

  it("只改 CHANGELOG.md 不需要", () => {
    expect(needsChangelog(["CHANGELOG.md"])).toBe(false);
  });
});

describe("publicChanges", () => {
  it("保持原顺序只留公共变更", () => {
    expect(publicChanges(["b.md", "src/b.tsx", "src/a.test.tsx", "api-surface.json"])).toEqual([
      "src/b.tsx",
      "api-surface.json",
    ]);
  });
});

describe("isAllZeroSha", () => {
  it("只有全 0 SHA 才算无基线", () => {
    expect(isAllZeroSha("0000000000000000000000000000000000000000")).toBe(true);
    expect(isAllZeroSha("origin/main")).toBe(false);
    expect(isAllZeroSha("0000000000000000000000000000000000000001")).toBe(false);
  });
});

describe("parseArgs", () => {
  it("默认基线是 origin/main", () => {
    expect(parseArgs([])).toEqual({ base: "origin/main" });
  });

  it("--base 取下一个参数", () => {
    expect(parseArgs(["--base", "abc123"])).toEqual({ base: "abc123" });
  });

  it("缺值或未知参数直接抛错", () => {
    expect(() => parseArgs(["--base"])).toThrow();
    expect(() => parseArgs(["--base", "--other"])).toThrow();
    expect(() => parseArgs(["--nope"])).toThrow();
  });
});
