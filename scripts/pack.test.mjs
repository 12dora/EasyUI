/**
 * 发布包门禁(scripts/pack.mjs)的判定逻辑单测。
 *
 * 只喂合成输入:不调 pnpm / tar,不碰磁盘。门禁写错不会报错、只会变绿,
 * 所以每一类"不该进包"和"必须在包内"的判定都要有一条会红的用例。
 */
import { describe, expect, it, vi } from "vitest";

import {
  SIZE_BUDGETS,
  classifyPackFile,
  decideOutAction,
  findUnresolvedImports,
  formatSizeTable,
  parseArgs,
  parseTarList,
  parseTarSizes,
  releaseGuardPasses,
  sizesByClass,
  tagMismatchWarning,
  validatePack,
} from "./pack.mjs";

const GOOD_FILES = [
  "package.json",
  "README.md",
  "LICENSE",
  "CHANGELOG.md",
  "api-surface.json",
  "eslint.smells.config.mjs",
  "scripts/check-smells.mjs",
  "scripts/smells-core.mjs",
  "scripts/eslint-plugin-easy-ui/index.mjs",
  "src/index.ts",
  "src/theme.css",
  "src/icons/LICENSE-lucide.txt",
  "src/primitives/button.tsx",
];

const GOOD_PKG = {
  exports: {
    ".": "./src/index.ts",
    "./theme.css": "./src/theme.css",
    "./primitives/*": "./src/primitives/*.tsx",
    "./eslint-smells": "./eslint.smells.config.mjs",
  },
  bin: { "easyui-check-smells": "./scripts/check-smells.mjs" },
  dependencies: { dayjs: "^1.11.11" },
  peerDependencies: { react: ">=19" },
};

function validate(overrides = {}) {
  return validatePack({ files: GOOD_FILES, pkg: GOOD_PKG, ...overrides });
}

describe("validatePack", () => {
  it("合格的包没有错误", () => {
    expect(validate({ sizes: { "src/index.ts": 1024 } })).toEqual([]);
  });

  it.each(["package.json", "README.md", "LICENSE", "CHANGELOG.md", "api-surface.json", "src/icons/LICENSE-lucide.txt"])(
    "缺少必需文件 %s 报错",
    (file) => {
      const errors = validate({ files: GOOD_FILES.filter((f) => f !== file) });

      expect(errors.some((e) => e.includes("缺少必需文件") && e.includes(file))).toBe(true);
    },
  );

  it("exports 目标不在包内报错", () => {
    const errors = validate({ files: GOOD_FILES.filter((f) => f !== "src/theme.css") });

    expect(errors).toContain("exports 目标在包内不存在:./src/theme.css");
  });

  it("exports 通配符至少要匹配到一个文件", () => {
    const errors = validate({ files: GOOD_FILES.filter((f) => f !== "src/primitives/button.tsx") });

    expect(errors).toContain("exports 目标在包内不存在:./src/primitives/*.tsx");
  });

  it("条件式 exports 的每个目标都要检查", () => {
    const pkg = { ...GOOD_PKG, exports: { ".": { types: "./src/index.ts", default: "./src/missing.ts" } } };

    expect(validate({ pkg })).toEqual(["exports 目标在包内不存在:./src/missing.ts"]);
  });

  it("bin 目标不在包内报错", () => {
    const errors = validate({ files: GOOD_FILES.filter((f) => f !== "scripts/check-smells.mjs") });

    expect(errors.some((e) => e.startsWith("bin 目标在包内不存在"))).toBe(true);
  });

  it("bin 允许写成字符串", () => {
    expect(validate({ pkg: { ...GOOD_PKG, bin: "./scripts/check-smells.mjs" } })).toEqual([]);
  });


  it.each(["workspace:*", "link:../x", "file:../x.tgz"])("dependencies 使用 %s 报错", (range) => {
    const pkg = { ...GOOD_PKG, dependencies: { dayjs: range } };

    expect(validate({ pkg })).toEqual([`dependencies.dayjs 不能使用本地协议:${range}`]);
  });

  it("peerDependencies 使用本地协议同样报错", () => {
    const pkg = { ...GOOD_PKG, peerDependencies: { react: "workspace:*" } };

    expect(validate({ pkg })).toEqual(["peerDependencies.react 不能使用本地协议:workspace:*"]);
  });

  it("体积刚好等于该类预算通过,超出一字节报错并带上类别与数字", () => {
    expect(validate({ sizes: { "src/index.ts": SIZE_BUDGETS.src } })).toEqual([]);

    const errors = validate({ sizes: { "src/index.ts": SIZE_BUDGETS.src + 1 } });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("src");
    expect(errors[0]).toContain(String(SIZE_BUDGETS.src + 1));
    expect(errors[0]).toContain(String(SIZE_BUDGETS.src));
  });

  it("CHANGELOG 超标不能靠 src 很瘦抵消", () => {
    const errors = validate({ sizes: { "src/index.ts": 1, "CHANGELOG.md": SIZE_BUDGETS.changelog + 1 } });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("changelog");
  });

  it("不传 sizes 就不检查体积", () => {
    expect(validate({ sizes: undefined })).toEqual([]);
  });
});

describe("validatePack: 禁止进包的文件", () => {
  const FORBIDDEN = [
    "src/button.test.ts",
    "src/button.test.tsx",
    "src/button.behavior.test.tsx",
    "scripts/pack.test.mjs",
    "src/enterprise/behavior-test-utils.tsx",
    "src/data/use-async-data.test-support.tsx",
    "src/enterprise/notification-settings-fixtures.tsx",
    "src/table/__snapshots__/a.snap",
    "src/table/__fixtures__/rows.ts",
    "gallery/src/main.tsx",
    "docs/GATES.md",
    ".github/workflows/gates.yml",
    ".code-smells-baseline.json",
    "vitest.config.ts",
    "eslint.config.mjs",
    "pnpm-workspace.yaml",
    "pnpm-lock.yaml",
    "tsconfig.json",
    "node_modules/dayjs/index.js",
    "easy-enterprise-ui-0.2.0.tgz",
    "src/README.md",
    "src/appearance/README.md",
    "src/appearance/cvd.ts",
    "src/watermark/codec/perceptual.ts",
    "src/watermark/codec/visibility.ts",
  ];

  it.each(FORBIDDEN)("%s 报错", (file) => {
    const errors = validate({ files: [...GOOD_FILES, file] });

    expect(errors.some((e) => e.includes("包内不应出现") && e.includes(file))).toBe(true);
  });

  it("同类文件合并成一条,只列前几个示例", () => {
    const tests = Array.from({ length: 12 }, (_, i) => `src/a${i}.test.ts`);
    const errors = validate({ files: [...GOOD_FILES, ...tests] });

    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("共 12 个");
    expect(errors[0]).toContain("等");
    expect(errors[0]).not.toContain("src/a11.test.ts");
  });

  it("eslint.smells.config.mjs 不会被误判成 eslint.config.mjs", () => {
    expect(validate()).toEqual([]);
  });
});

describe("findUnresolvedImports", () => {
  function find(contents) {
    return findUnresolvedImports({
      files: Object.keys(contents),
      readFile: (file) => contents[file],
    });
  }

  it("TS 的省略扩展名与目录 index 引用都能解析", () => {
    const errors = find({
      "src/index.ts": 'export * from "./primitives";\nimport { a } from "./util";\nexport type { B } from "./types";',
      "src/primitives/index.ts": 'export * from "./button";',
      "src/primitives/button.tsx": 'import { a } from "../util";',
      "src/util.ts": "export const a = 1;",
      "src/types.tsx": "export type B = 1;",
    });

    expect(errors).toEqual([]);
  });

  it("引用不存在的相对文件报错,并指出文件与引用", () => {
    const errors = find({ "src/index.ts": 'import { a } from "./gone";' });

    expect(errors).toEqual(['src/index.ts:相对引用 "./gone" 在包内无法解析']);
  });

  it("多行 import、副作用 import、动态 import 都要检查", () => {
    const errors = find({
      "src/a.tsx": 'import {\n  x,\n  y,\n} from "./m1";\nimport "./m2.css";\nconst p = import("./m3");',
    });

    expect(errors.map((e) => e.match(/"(.+)"/)?.[1])).toEqual(["./m1", "./m2.css", "./m3"]);
  });

  it("CSS 的 @import 与 import 'x.css' 都要在包内", () => {
    const ok = find({
      "src/theme.css": '@import "./layers.css";\n@import url("./extra.css");',
      "src/layers.css": "",
      "src/extra.css": "",
    });
    const bad = find({ "src/theme.css": '@import "./nope.css";' });

    expect(ok).toEqual([]);
    expect(bad).toEqual(['src/theme.css:相对引用 "./nope.css" 在包内无法解析']);
  });

  it(".mjs 的相对引用同样检查", () => {
    const errors = find({
      "scripts/check-smells.mjs": 'import { a } from "./smells-core.mjs";\nimport { b } from "./missing.mjs";',
      "scripts/smells-core.mjs": "export const a = 1;",
    });

    expect(errors).toEqual(['scripts/check-smells.mjs:相对引用 "./missing.mjs" 在包内无法解析']);
  });

  it("TS 里写成 .js 的引用指向 .ts 源文件", () => {
    expect(find({ "src/a.ts": 'import { b } from "./b.js";', "src/b.ts": "" })).toEqual([]);
  });

  it("带 ?query 的引用按文件名解析", () => {
    expect(find({ "src/a.ts": 'import css from "./x.css?inline";', "src/x.css": "" })).toEqual([]);
  });

  it("引用逃出包根目录报错", () => {
    const errors = find({ "src/a.ts": 'import { x } from "../../outside";' });

    expect(errors).toHaveLength(1);
  });

  it("包名引用不检查", () => {
    expect(find({ "src/a.ts": 'import dayjs from "dayjs";\nimport "tailwindcss";' })).toEqual([]);
  });

  it("注释里的示例 import 不算", () => {
    const source = '// import base from "./eslint.config.base.mjs";\n/* import x from "./nope" */\nexport const a = 1;';

    expect(find({ "eslint.smells.config.mjs": source })).toEqual([]);
  });

  it("字符串里的 glob 不会被当成块注释吞掉后面的 import", () => {
    const source = 'const g = "**/*.ts";\nimport { a } from "./gone.mjs";\nconst h = "x/*.js";';

    expect(find({ "scripts/a.mjs": source })).toEqual(['scripts/a.mjs:相对引用 "./gone.mjs" 在包内无法解析']);
  });

  it("不在扫描范围的文件(README、src 外的 .ts)不读取", () => {
    const errors = findUnresolvedImports({
      files: ["README.md", "other/a.ts"],
      readFile: () => {
        throw new Error("不应被读取");
      },
    });

    expect(errors).toEqual([]);
  });
});

describe("体积分类", () => {
  it("json 优先于目录,CHANGELOG 单独一类", () => {
    expect(classifyPackFile("src/antd/region-china-counties.json")).toBe("json");
    expect(classifyPackFile("api-surface.json")).toBe("json");
    expect(classifyPackFile("package.json")).toBe("json");
    expect(classifyPackFile("src/theme.css")).toBe("src");
    expect(classifyPackFile("scripts/doctor.mjs")).toBe("scripts");
    expect(classifyPackFile("dist-tools/shotgun-check.mjs")).toBe("scripts");
    expect(classifyPackFile("eslint.smells.config.mjs")).toBe("scripts");
    expect(classifyPackFile("README.md")).toBe("docs");
    expect(classifyPackFile("UI-RULES.md")).toBe("docs");
    expect(classifyPackFile("LICENSE")).toBe("docs");
    expect(classifyPackFile("CHANGELOG.md")).toBe("changelog");
    expect(classifyPackFile("mystery.bin")).toBe("other");
  });

  it("sizesByClass 按类加总,缺的类为 0", () => {
    expect(sizesByClass({ "src/a.ts": 10, "CHANGELOG.md": 3, "api-surface.json": 4 })).toEqual({
      src: 10,
      scripts: 0,
      json: 4,
      docs: 0,
      changelog: 3,
      other: 0,
    });
  });

  it("formatSizeTable 含每一类的实测与预算", () => {
    const text = formatSizeTable(sizesByClass({ "src/a.ts": SIZE_BUDGETS.src }));

    expect(text).toContain("src");
    expect(text).toContain("changelog");
    expect(text).toContain("100%");
  });
});

describe("tar 输出解析", () => {
  it("parseTarList 去掉 package/ 前缀并忽略目录条目", () => {
    const text = "package/package.json\npackage/src/\npackage/src/index.ts\n";

    expect(parseTarList(text)).toEqual(["package.json", "src/index.ts"]);
  });

  it("parseTarSizes 解析 GNU tar 格式", () => {
    const text = [
      "-rw-r--r-- 0/0            1234 1985-10-26 08:15 package/package.json",
      "-rw-r--r-- root/root     42000 2026-10-17 12:00:01 package/src/index.ts",
      "drwxr-xr-x 0/0               0 1985-10-26 08:15 package/src/",
    ].join("\n");

    expect(parseTarSizes(text)).toEqual({ "package.json": 1234, "src/index.ts": 42000 });
  });

  it("parseTarSizes 解析 bsdtar 格式", () => {
    const text = [
      "-rw-r--r--  0 0      0        1234 Oct 26  1985 package/package.json",
      "-rw-r--r--  0 0      0       42000 Oct 17 12:00 package/src/index.ts",
    ].join("\n");

    expect(parseTarSizes(text)).toEqual({ "package.json": 1234, "src/index.ts": 42000 });
  });
});

describe("parseArgs", () => {
  it("--check", () => {
    expect(parseArgs(["--check"])).toEqual({ check: true, out: null, error: null });
  });

  it("--out 带目录", () => {
    expect(parseArgs(["--out", "dist-pack"])).toEqual({ check: false, out: "dist-pack", error: null });
  });

  it("没有参数、未知参数都报错", () => {
    expect(parseArgs([]).error).toContain("用法");
    expect(parseArgs(["--nope"]).error).toContain("未知参数");
  });

  it("--out 缺目录报专门的错误,后面跟着别的选项也算缺", () => {
    expect(parseArgs(["--out"]).error).toBe("--out 需要目录参数");
    expect(parseArgs(["--out", "--check"]).error).toBe("--out 需要目录参数");
    expect(parseArgs(["--check", "--out"]).error).toBe("--out 需要目录参数");
  });

  it("--skip-alignment-stamp 只是附加旗标,不改变其余字段;缺省时不带这个键", () => {
    expect(parseArgs(["--out", "d", "--skip-alignment-stamp"])).toEqual({ check: false, out: "d", error: null, skipAlignmentStamp: true });
    expect(parseArgs(["--out", "d"]).skipAlignmentStamp).toBeUndefined();
  });

  it("--check 与 --out 可以同时给", () => {
    expect(parseArgs(["--check", "--out", "d"])).toEqual({ check: true, out: "d", error: null });
  });
});

describe("decideOutAction", () => {
  it("目标不存在就写入", () => {
    expect(decideOutAction({ existingSha256: null, newSha256: "aa" })).toBe("write");
  });

  it("内容一致算 unchanged,不覆盖", () => {
    expect(decideOutAction({ existingSha256: "aa", newSha256: "aa" })).toBe("unchanged");
  });

  it("同名但内容不同拒绝覆盖", () => {
    expect(decideOutAction({ existingSha256: "aa", newSha256: "bb" })).toBe("conflict");
  });
});

describe("tagMismatchWarning", () => {
  it("标签恰好是 v{version} 时不提示", () => {
    expect(tagMismatchWarning({ tag: "v0.3.0", version: "0.3.0" })).toBeNull();
  });

  it("标签不同时提示实际标签与期望标签", () => {
    const warning = tagMismatchWarning({ tag: "v0.2.0", version: "0.3.0" });

    expect(warning).toContain("v0.2.0");
    expect(warning).toContain("v0.3.0");
  });

  it("没有标签(或没有 git)时同样提示", () => {
    expect(tagMismatchWarning({ tag: null, version: "0.3.0" })).toContain("没有标签");
  });
});

describe("releaseGuardPasses", () => {
  const TREE = "0123456789abcdef0123456789abcdef01234567";
  const clean = { tree: TREE, dirtyFiles: [], stampExists: false };
  const quiet = () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  };

  it("没有 --out(只校验不发包)不查守卫", () => {
    expect(releaseGuardPasses({ out: null }, () => { throw new Error("不该读 git"); })).toBe(true);
  });

  it("--out 且没有印章 → 拒绝", () => {
    quiet();
    expect(releaseGuardPasses({ out: "d" }, () => clean)).toBe(false);
    vi.restoreAllMocks();
  });

  it("--skip-alignment-stamp 且干净的树 → 放行并警告", () => {
    quiet();
    expect(releaseGuardPasses({ out: "d", skipAlignmentStamp: true }, () => clean)).toBe(true);
    expect(console.warn).toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("--skip-alignment-stamp 仍拒绝脏工作区与取不到 git", () => {
    quiet();
    expect(releaseGuardPasses({ out: "d", skipAlignmentStamp: true }, () => ({ ...clean, dirtyFiles: [" M src/a.ts"] }))).toBe(false);
    expect(releaseGuardPasses({ out: "d", skipAlignmentStamp: true }, () => ({ tree: null, dirtyFiles: null, stampExists: false }))).toBe(false);
    vi.restoreAllMocks();
  });
});
