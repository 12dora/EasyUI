/**
 * 体积预算 / 禁用依赖门禁的纯逻辑单测。
 *
 * 门禁写错不会报错、只会变绿,所以重点盯:入口筛选、预算缺失判定、禁用依赖匹配与豁免、
 * 重基线口径、退出码。
 */
import { describe, expect, it } from "vitest";

import {
  budgetStatus,
  buildRow,
  collectPackageImports,
  eagerInputPaths,
  entryMatches,
  exitCodeFor,
  expandWildcard,
  findForbidden,
  findForbiddenModules,
  formatTable,
  formatViolations,
  gzipKiB,
  hasRulesFor,
  matchesPattern,
  modulePrefixHit,
  packageNameOf,
  rebaseline,
  selectEntries,
  selectWildcards,
  staleBudgetKeys,
} from "./bundle-core.mjs";

const RULES = [
  { reason: "tiptap", packages: ["@tiptap/*"], entries: [".", "./primitives"] },
  { reason: "antd", packages: ["antd", "@ant-design/*", "dayjs"], entries: ["./primitives", "./shell"] },
];

describe("selectEntries", () => {
  it("只取 .ts/.tsx 与 .css 目标,跳过通配符与 .mjs", () => {
    const { js, css } = selectEntries({
      ".": "./src/index.ts",
      "./antd": "./src/antd/index.tsx",
      "./antd/*": "./src/antd/*.tsx",
      "./primitives/*": "./src/primitives/*.tsx",
      "./theme.css": "./src/theme.css",
      "./eslint-smells": "./eslint.smells.config.mjs",
    });
    expect(js.map((item) => item.key)).toEqual([".", "./antd"]);
    expect(css).toEqual([{ key: "./theme.css", file: "./src/theme.css" }]);
  });

  it("空/缺失 exports 返回空列表,非字符串目标被忽略", () => {
    expect(selectEntries(undefined)).toEqual({ js: [], css: [] });
    expect(selectEntries({ ".": { import: "./a.ts" } })).toEqual({ js: [], css: [] });
  });
});

describe("gzipKiB / budgetStatus", () => {
  it("重复内容压缩后远小于原文,返回 KiB", () => {
    const kib = gzipKiB(Buffer.from("a".repeat(10240)));
    expect(kib).toBeGreaterThan(0);
    expect(kib).toBeLessThan(1);
  });

  it("预算比较:等于预算算通过,超出算 over,没有预算算 no-budget", () => {
    expect(budgetStatus(10, 10)).toBe("ok");
    expect(budgetStatus(10.01, 10)).toBe("over");
    expect(budgetStatus(1, undefined)).toBe("no-budget");
  });
});

describe("buildRow", () => {
  const budgets = { gzipKiB: { ".": 220 }, cssGzipKiB: { "./theme.css": 16 } };

  it("入口缺预算 -> 失败并给出固定文案", () => {
    const row = buildRow({ key: "./data", kind: "js", kib: 3 }, budgets);
    expect(row).toMatchObject({ status: "no-budget", budget: null, note: "新入口缺少体积预算" });
  });

  it("入口文件缺失 -> 入口文件不存在", () => {
    const row = buildRow({ key: ".", kind: "js", kib: null, state: "missing" }, budgets);
    expect(row).toMatchObject({ status: "missing", note: "入口文件不存在", budget: 220 });
  });

  it("构建失败保留错误信息;CSS 用独立预算表", () => {
    expect(buildRow({ key: ".", kind: "js", kib: null, state: "error", message: "boom" }, budgets).note).toBe("boom");
    expect(buildRow({ key: "./theme.css", kind: "css", kib: 20 }, budgets)).toMatchObject({ status: "over", budget: 16 });
  });
});

describe("staleBudgetKeys", () => {
  it("找出预算表里已无对应入口的键", () => {
    const budgets = { gzipKiB: { ".": 1, "./gone": 2 }, cssGzipKiB: { "./old.css": 1 } };
    const measurements = [{ key: ".", kind: "js" }];
    expect(staleBudgetKeys(budgets, measurements)).toEqual(["./gone", "./old.css"]);
  });
});

describe("packageNameOf / matchesPattern", () => {
  it("取包名:scoped 两段、子路径归并、pnpm 路径取最后一个 node_modules", () => {
    expect(packageNameOf("antd/es/table")).toBe("antd");
    expect(packageNameOf("@tiptap/react")).toBe("@tiptap/react");
    expect(packageNameOf("../node_modules/.pnpm/antd@6.5.2/node_modules/antd/es/index.js")).toBe("antd");
  });

  it("精确包名匹配子路径,但不误伤同前缀的其它包", () => {
    expect(matchesPattern("antd", "antd")).toBe(true);
    expect(matchesPattern("antd/es/button", "antd")).toBe(true);
    expect(matchesPattern("antd-mobile", "antd")).toBe(false);
    expect(matchesPattern("dayjs/plugin/utc", "dayjs")).toBe(true);
  });

  it("scope 通配符匹配整个 scope", () => {
    expect(matchesPattern("@tiptap/starter-kit", "@tiptap/*")).toBe(true);
    expect(matchesPattern("@ant-design/cssinjs", "@ant-design/*")).toBe(true);
    expect(matchesPattern("@tiptapx/foo", "@tiptap/*")).toBe(false);
  });

  it("相对路径与绝对路径不当作包", () => {
    expect(matchesPattern("../src/antd/index.tsx", "antd")).toBe(false);
    expect(matchesPattern("/abs/antd/x.ts", "antd")).toBe(false);
  });
});

describe("collectPackageImports", () => {
  it("收集 external import 与被打进包里的 node_modules 输入", () => {
    const metafile = {
      inputs: {
        "src/index.ts": { imports: [{ path: "antd", external: true }, { path: "src/a.ts", external: false }] },
        "../node_modules/.pnpm/clsx@2/node_modules/clsx/dist/clsx.mjs": { imports: [] },
      },
      outputs: { "bundle.js": { imports: [{ path: "antd", external: true }] } },
    };
    const found = collectPackageImports(metafile);
    expect(found.map((item) => item.spec)).toEqual([
      "antd",
      "../node_modules/.pnpm/clsx@2/node_modules/clsx/dist/clsx.mjs",
    ]);
    expect(found[0].importer).toBe("src/index.ts");
  });

  it("没有 metafile 内容时返回空", () => {
    expect(collectPackageImports(undefined)).toEqual([]);
  });
});

describe("findForbidden", () => {
  const imports = [
    { spec: "antd", importer: "src/primitives/week-picker.tsx" },
    { spec: "antd/es/table", importer: "src/primitives/week-picker.tsx" },
    { spec: "@tiptap/react", importer: "src/rich-text/x.tsx" },
    { spec: "react", importer: "src/a.tsx" },
  ];

  it("命中规则的包按入口报告,同包同来源只报一次", () => {
    const found = findForbidden({ entry: "./primitives", imports, rules: RULES, allow: {} });
    expect(found.map((item) => item.pkg)).toEqual(["@tiptap/react", "antd"]);
    expect(found.find((item) => item.pkg === "antd")?.importer).toBe("src/primitives/week-picker.tsx");
  });

  it("规则未覆盖的入口不检查", () => {
    expect(findForbidden({ entry: "./table", imports, rules: RULES, allow: {} })).toEqual([]);
  });

  it("allow 按入口 + importer 豁免(antd 豁免不影响 tiptap)", () => {
    const allow = { "./primitives": [{ pkg: "antd", importer: "src/primitives/week-picker.tsx", reason: "r" }] };
    const found = findForbidden({ entry: "./primitives", imports, rules: RULES, allow });
    expect(found.map((item) => item.pkg)).toEqual(["@tiptap/react"]);
  });

  it("importer 作用域:同一个包经其它文件进来仍然违规", () => {
    const allow = { ".": [{ pkg: "antd", importer: "src/enterprise/hairline-grid.tsx", reason: "r" }] };
    const rules = [{ reason: "antd", packages: ["antd"], entries: ["."] }];
    const viaGrid = [{ spec: "antd", importer: "src/enterprise/hairline-grid.tsx" }];
    const viaOther = [{ spec: "antd/es/table", importer: "src/enterprise/other.tsx" }];
    expect(findForbidden({ entry: ".", imports: viaGrid, rules, allow })).toEqual([]);
    const found = findForbidden({ entry: ".", imports: [...viaGrid, ...viaOther], rules, allow });
    expect(found).toEqual([expect.objectContaining({ pkg: "antd", importer: "src/enterprise/other.tsx" })]);
  });

  it("豁免项没写 importer 时,该入口内任意来源都放行;只对声明的入口生效", () => {
    const allow = { "./shell": [{ pkg: "antd", reason: "r" }] };
    expect(findForbidden({ entry: "./shell", imports, rules: RULES, allow })).toEqual([]);
    expect(findForbidden({ entry: "./primitives", imports, rules: RULES, allow })).not.toEqual([]);
  });

  it("importer 路径分隔符统一后比较", () => {
    const allow = { ".": [{ pkg: "antd", importer: "src\\enterprise\\hairline-grid.tsx" }] };
    const rules = [{ packages: ["antd"], entries: ["."] }];
    const items = [{ spec: "antd", importer: "src/enterprise/hairline-grid.tsx" }];
    expect(findForbidden({ entry: ".", imports: items, rules, allow })).toEqual([]);
  });

  it("规则入口可用 /* 覆盖深层入口,不覆盖其父入口", () => {
    const rules = [{ packages: ["antd"], entries: ["./primitives/*"] }];
    const items = [{ spec: "antd", importer: "src/primitives/x.tsx" }];
    expect(findForbidden({ entry: "./primitives/x", imports: items, rules, allow: {} })).toHaveLength(1);
    expect(findForbidden({ entry: "./primitives", imports: items, rules, allow: {} })).toEqual([]);
  });

  it("深层 week-picker 按入口豁免 antd/dayjs,别的深层入口仍违规", () => {
    const rules = [{ packages: ["antd", "dayjs"], entries: ["./primitives/*"] }];
    const allow = { "./primitives/week-picker": [{ pkg: "antd", reason: "r" }, { pkg: "dayjs", reason: "r" }] };
    const items = [{ spec: "antd/locale/en_US", importer: "a.ts" }, { spec: "dayjs", importer: "b.ts" }];
    expect(findForbidden({ entry: "./primitives/week-picker", imports: items, rules, allow })).toEqual([]);
    expect(findForbidden({ entry: "./primitives/badge", imports: items, rules, allow })).toHaveLength(2);
  });

  it("没有规则时返回空", () => {
    expect(findForbidden({ entry: ".", imports, rules: undefined, allow: undefined })).toEqual([]);
  });
});

describe("rebaseline", () => {
  const budgets = {
    _comment: "keep",
    gzipKiB: { ".": 220, "./data": 30 },
    cssGzipKiB: { "./theme.css": 16 },
    allow: { ".": ["antd"] },
    forbidden: [],
  };

  it("已测入口写成 ceil(实测 x 1.15),缺失/失败入口保持原值,其余字段原样保留", () => {
    const next = rebaseline(budgets, [
      { key: ".", kind: "js", kib: 100 },
      { key: "./data", kind: "js", kib: null, state: "missing" },
      { key: "./theme.css", kind: "css", kib: 12.2 },
      { key: "./new", kind: "js", kib: 0.1 },
    ]);
    expect(next.gzipKiB).toEqual({ ".": 115, "./data": 30, "./new": 1 });
    expect(next.cssGzipKiB).toEqual({ "./theme.css": 15 });
    expect(next._comment).toBe("keep");
    expect(next.allow).toEqual(budgets.allow);
  });

  it("深层入口不进预算表", () => {
    const next = rebaseline(budgets, [{ key: "./primitives/badge", kind: "deep", kib: 2 }]);
    expect(next.gzipKiB).toEqual(budgets.gzipKiB);
  });

  it("不修改传入对象", () => {
    rebaseline(budgets, [{ key: ".", kind: "js", kib: 1 }]);
    expect(budgets.gzipKiB["."]).toBe(220);
  });

  it("forbiddenModules 原样保留", () => {
    const withModules = { ...budgets, forbiddenModules: { "./watermark": ["src/watermark/decoder/"] } };
    const next = rebaseline(withModules, [{ key: ".", kind: "js", kib: 1 }]);
    expect(next.forbiddenModules).toEqual(withModules.forbiddenModules);
  });
});

describe("格式化与退出码", () => {
  const rows = [
    { entry: ".", kind: "js", kib: 123.456, budget: 220, status: "ok", note: "" },
    { entry: "./data", kind: "js", kib: null, budget: null, status: "missing", note: "入口文件不存在" },
  ];

  it("表格含入口、体积、预算、状态与失败备注", () => {
    const text = formatTable(rows);
    expect(text).toContain("123.5");
    expect(text).toContain("通过");
    expect(text).toMatch(/\.\/data\s+-\s+-\s+入口缺失\s+入口文件不存在/);
  });

  it("违规清单为空时返回空串,否则带入口/包/来源", () => {
    expect(formatViolations([])).toBe("");
    const text = formatViolations([{ entry: ".", pkg: "antd", importer: "a.tsx", reason: "r" }]);
    expect(text).toContain("antd");
    expect(text).toContain("a.tsx");
  });

  it("首屏模块违规单独成段", () => {
    const text = formatViolations([
      { entry: "./watermark/settings", kind: "module", module: "src/watermark/codec/decode.ts", reason: "r" },
    ]);
    expect(text).toContain("首屏模块违规");
    expect(text).toContain("src/watermark/codec/decode.ts");
    expect(text).not.toContain("禁用依赖违规");
  });

  it("全部通过且无违规 -> 0;任一非 ok 行或有违规 -> 1", () => {
    expect(exitCodeFor([rows[0]], [])).toBe(0);
    expect(exitCodeFor(rows, [])).toBe(1);
    expect(exitCodeFor([rows[0]], [{ entry: "." }])).toBe(1);
  });
});

describe("entryMatches / hasRulesFor", () => {
  it("精确或 /* 前缀匹配", () => {
    expect(entryMatches(".", ".")).toBe(true);
    expect(entryMatches("./primitives/*", "./primitives/badge")).toBe(true);
    expect(entryMatches("./primitives/*", "./primitives")).toBe(false);
    expect(entryMatches("./shell", "./shell/x")).toBe(false);
  });

  it("没有规则覆盖的深层入口(如 ./antd/*)不需要检查", () => {
    expect(hasRulesFor("./primitives/badge", RULES.map((r) => ({ ...r, entries: ["./primitives/*"] })))).toBe(true);
    expect(hasRulesFor("./antd/provider-zh", RULES)).toBe(false);
    expect(hasRulesFor(".", undefined)).toBe(false);
  });
});

// 首屏图 / forbiddenModules 的夹具
const EAGER_RULES = {
  "./watermark": ["src/watermark/decoder/", "src/watermark/codec/decode"],
  "./watermark/settings": ["src/watermark/decoder/", "src/watermark/codec/decode"],
};

const DYNAMIC_ONLY_GRAPH = {
  outputs: {
    "out/entry.js": {
      entryPoint: "src/watermark/settings/index.ts",
      imports: [
        { path: "out/shared.js", kind: "import-statement" },
        { path: "out/decoder.js", kind: "dynamic-import" },
      ],
      inputs: { "src/watermark/settings/index.ts": { bytesInOutput: 1 } },
    },
    "out/shared.js": {
      imports: [],
      inputs: { "src/watermark/codec/field.ts": { bytesInOutput: 1 } },
    },
    "out/decoder.js": {
      imports: [],
      inputs: {
        "src/watermark/decoder/index.ts": { bytesInOutput: 1 },
        "src/watermark/codec/decode.ts": { bytesInOutput: 1 },
      },
    },
  },
};

const EAGER_HIT_GRAPH = {
  outputs: {
    "out/entry.js": {
      entryPoint: "src/watermark/index.ts",
      imports: [{ path: "out/decode.js", kind: "import-statement" }],
      inputs: { "src/watermark/index.ts": { bytesInOutput: 1 } },
    },
    "out/decode.js": {
      imports: [],
      inputs: {
        "src/watermark/codec/decode.ts": { bytesInOutput: 1 },
        "src/watermark/decoder/index.ts": { bytesInOutput: 1 },
      },
    },
  },
};

describe("eager graph / forbiddenModules", () => {
  it("modulePrefixHit:目录前缀、文件前缀,不误伤 decode vs decoder", () => {
    expect(modulePrefixHit("src/watermark/decoder/index.ts", "src/watermark/decoder/")).toBe(true);
    expect(modulePrefixHit("src/watermark/codec/decode.ts", "src/watermark/codec/decode")).toBe(true);
    expect(modulePrefixHit("src/watermark/codec/decode.ts", "src/watermark/codec/decode.ts")).toBe(true);
    expect(modulePrefixHit("src/watermark/codec/decoder.ts", "src/watermark/codec/decode")).toBe(false);
    expect(modulePrefixHit("src/watermark/codec/field.ts", "src/watermark/codec/decode")).toBe(false);
  });

  it("动态 import 才到达的解码模块不报", () => {
    expect(
      findForbiddenModules({ entry: "./watermark/settings", inputs: eagerInputPaths(DYNAMIC_ONLY_GRAPH), rules: EAGER_RULES }),
    ).toEqual([]);
  });

  it("首屏静态图命中 forbiddenModules 报", () => {
    const found = findForbiddenModules({ entry: "./watermark", inputs: eagerInputPaths(EAGER_HIT_GRAPH), rules: EAGER_RULES });
    expect(found.map((item) => item.module).sort()).toEqual([
      "src/watermark/codec/decode.ts",
      "src/watermark/decoder/index.ts",
    ]);
    expect(found[0]).toMatchObject({ entry: "./watermark", kind: "module", importer: "eager" });
  });

  it("`!` 例外前缀放行:除白名单外整个 codec/ 都不得进首屏", () => {
    const allowList = { "./watermark": ["src/watermark/decoder/", "src/watermark/codec/", "!src/watermark/codec/constants.ts", "!src/watermark/codec/style.ts"] };
    const inputs = [
      "src/watermark/codec/constants.ts",
      "src/watermark/codec/style.ts",
      "src/watermark/codec/field.ts",
      "src/watermark/codec/perceptual.ts",
      "src/watermark/decoder/index.ts",
      "src/watermark/index.ts",
    ];
    expect(findForbiddenModules({ entry: "./watermark", inputs, rules: allowList }).map((item) => item.module).sort()).toEqual([
      "src/watermark/codec/field.ts",
      "src/watermark/codec/perceptual.ts",
      "src/watermark/decoder/index.ts",
    ]);
  });

  it("未配置的入口不检查", () => {
    expect(findForbiddenModules({ entry: "./antd", inputs: eagerInputPaths(EAGER_HIT_GRAPH), rules: EAGER_RULES })).toEqual([]);
    expect(findForbiddenModules({ entry: "./watermark", inputs: ["src/watermark/codec/decode.ts"], rules: undefined })).toEqual([]);
  });
});

describe("eager graph:分割出的 import() chunk 也带 entryPoint", () => {
  const SPLIT_GRAPH = {
    outputs: {
      "out/lazy.js": { entryPoint: "src/lazy-part.tsx", imports: [], inputs: { "src/lazy-part.tsx": { bytesInOutput: 1 } } },
      "out/index.js": {
        entryPoint: "src/index.ts",
        imports: [{ path: "out/lazy.js", kind: "dynamic-import" }],
        inputs: { "src/index.ts": { bytesInOutput: 1 } },
      },
    },
  };

  it("按给定入口取首屏图,不把排在前面的 import() chunk 当入口", () => {
    expect(eagerInputPaths(SPLIT_GRAPH, "./src/index.ts")).toEqual(["src/index.ts"]);
  });
});

describe("selectWildcards / expandWildcard", () => {
  it("只取指向 ts/tsx 的通配符导出", () => {
    expect(
      selectWildcards({ ".": "./src/index.ts", "./primitives/*": "./src/primitives/*.tsx", "./x/*": "./x/*.json" }),
    ).toEqual([{ key: "./primitives/*", target: "./src/primitives/*.tsx" }]);
  });

  it("按目录文件名展开为深层入口,排除测试与 .d.ts 与非匹配后缀", () => {
    const entries = expandWildcard({
      key: "./primitives/*",
      target: "./src/primitives/*.tsx",
      fileNames: ["badge.tsx", "badge.behavior.test.tsx", "button.tsx", "index.ts", "iso-week.ts", "x.d.ts", "week-picker.tsx"],
    });
    expect(entries).toEqual([
      { key: "./primitives/badge", file: "./src/primitives/badge.tsx", deep: true },
      { key: "./primitives/button", file: "./src/primitives/button.tsx", deep: true },
      { key: "./primitives/week-picker", file: "./src/primitives/week-picker.tsx", deep: true },
    ]);
  });

  it("空目录展开为空", () => {
    expect(expandWildcard({ key: "./antd/*", target: "./src/antd/*.tsx", fileNames: [] })).toEqual([]);
  });
});
