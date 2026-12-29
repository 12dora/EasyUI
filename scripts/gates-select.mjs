#!/usr/bin/env node
// `gates.sh --changed` 的选择逻辑:由改动文件列表决定跑哪些门禁、哪些文件。
//
// selectGates({ changed, deleted, publicFiles, partFiles }) 是纯函数,不读文件系统也不跑命令,
// 由 gates-select.test.mjs 覆盖。路径一律是包根(仓库根)相对路径。
//   - publicFiles:公共入口(package.json#exports)及其 `export … from` 传递闭包里的源文件;
//   - partFiles:改动前或改动后写过 `data-part` / `part` 的生产源码(它们进 api-surface.json 的词表,删掉最后一个也算变化)。
// 这两个集合要读源码才算得出,由命令行入口负责,纯函数只比对。
//
// 命令行:node scripts/gates-select.mjs <输出目录> [REF] < 改动清单(REF 缺省 HEAD,读改动前的版本用)
//   清单每行 `<状态>\t<路径>`,状态 D = 删除,其余 = 新增/修改/未跟踪。
//   写出 decision.json 与 smells.txt / testlint.txt / related.txt / tests.txt / hints.txt(每行一个路径或提示),并把人读的决策打印到 stdout。
//   node scripts/gates-select.mjs --failed <vitest JSON 报告>:每行打印报告里失败的测试文件(包根相对路径),供 gates.sh --failed 重跑。
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// 这些文件一变,局部选择不再可靠(依赖、配置、门禁自身),直接全量。
const FORCE_FULL = [
  [/^(package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|gallery\/package\.json)$/, "依赖清单"],
  [/^vitest\.config\.ts$/, "vitest 配置"],
  [/^(tsconfig[^/]*\.json|gallery\/tsconfig\.json)$/, "tsconfig"],
  [/^eslint[^/]*\.mjs$/, "eslint 配置"],
  [/^\.code-smells-baseline\.json$/, "坏味道基线"],
  [/^scripts\/(check-smells|smells-core|shotgun-[a-z-]+)\.mjs$/, "坏味道门禁"],
  [/^scripts\/eslint-plugin-easy-ui\//, "eslint 插件"],
  [/^scripts\/gates(-select)?\.(sh|mjs)$/, "门禁脚本"],
  [/^\.github\/workflows\//, "CI 工作流"],
  [/^gallery\/(vite|playwright)\.config\.ts$/, "陈列站构建 / 浏览器回归配置"],
];

// 这些测试自己遍历源码树(或让 Tailwind 扫整个 src),不 import 被检查的文件,`vitest related` 看不到依赖:
// 命中 `scans` 的文件有改动(含新增、删除)就把它们并入本次要跑的测试。新增遍历目录的测试必须登记在这里,
// gates-select.test.mjs 会核对所有用 `readdirSync` 遍历仓库的测试都在表里。
const SRC_CODE = /^src\/(?!.*\.test\.).+\.(ts|tsx)$/;
export const TREE_SCANNERS = [
  { test: "scripts/eslint-plugin-easy-ui/unknown-class-rules.test.mjs", scans: /^(src|gallery\/src)\/.+\.(tsx|css)$/ },
  { test: "gallery/src/coverage.test.ts", scans: /^api-surface\.json$|^src\/(?!.*\.test\.).+\.(ts|tsx)$/ },
  // 说明文字的长度与用词:读全部陈列页源码与注册表。
  { test: "gallery/src/demo-copy.test.ts", scans: /^gallery\/src\/(?:registry\.ts|pages\/.+\.tsx?)$/ },
  // Oxide 扫 src 下的全部文件(含测试),测试里的字符串 / 注释一样能生成非法 CSS。
  { test: "gallery/src/tailwind-source.test.ts", scans: /^src\// },
  { test: "scripts/api-surface.test.mjs", scans: /^src\/testing-playwright\/.+\.mjs$|^(src|gallery\/src)\/(?!.*\.test\.).+\.(ts|tsx)$/ },
  { test: "src/breakpoints.test.ts", scans: /^src\/(?!.*\.test\.).+\.(css|ts|tsx|mjs)$/ },
  { test: "src/primitives/layer-tiers.test.ts", scans: SRC_CODE },
  { test: "src/runtime-regex-syntax.test.ts", scans: SRC_CODE },
  { test: "src/primitives/typography.behavior.test.tsx", scans: /^src\/(?!.*\.test\.).+\.(ts|tsx|css)$/ },
  // 经 packageText 按路径读 src/table 下的目录文件,路径是拼出来的,测试源码里没有文件名。
  { test: "scripts/codemod.test.mjs", scans: /^src\/table\/[^/]+\.ts$/ },
  // 从 package.json#exports 出发按 import 走源码图,预算在 json 里(不按文件名匹配)。
  { test: "scripts/entry-fanout.test.mjs", scans: /^src\/(?!.*\.test\.).+\.(ts|tsx)$|^scripts\/entry-fanout-budget\.json$/ },
];

// 另一类盲区:测试用 fs 读文件或 spawn 脚本,不经 import(css / 文档 / 命令行脚本 / 按源码文本断言的组件)。
// 文件名出现在某个测试源码里,就认为该测试读它。
const READ_BY_NAME = /^(?:(?:src|docs|scripts|gallery\/(?:src|scripts))\/.+\.(?:css|md|mjs|tsx?)|UI-RULES\.md)$/;

// 交给 easyui-check-test-lint --files-from 的候选(测试 / 测试辅助);精确范围由扫描器自己判,这里只粗筛。
const TEST_LINT_PATH = /^(?:.+\/)?(?:[^/]*(?:\.test(?=[.-])|test-(?:utils|harness|support|mocks|fixtures)|-test-kit)[^/]*\.(?:ts|tsx|mts|cts|mjs|cjs|js|jsx)|tests?\/.+\.(?:ts|tsx))$/;
// 扫描器自身或基线变了:--changed 里改为全量扫描(秒级),不必整体转全量。
const TEST_LINT_SELF = /^(?:\.test-lint-baseline\.json|scripts\/(?:test-lint[^/]*|shell-mock-seams)\.mjs)$/;
const SMELLS_PATH = /^(src|scripts|gallery\/src|gallery\/tests|gallery\/scripts)\/.+\.(ts|tsx|mjs)$/;
const VITEST_SOURCE = /^(src|scripts|gallery\/src|gallery\/scripts)\/.+\.(ts|tsx|mjs|css)$/;
const TEST_FILE = /\.test\.(ts|tsx|mjs)$/;
const TYPES_TEST = /\.types\.test\.ts$/;
const TYPECHECK_SRC = /^src\/.+\.(ts|tsx|json)$/;
const TYPECHECK_GALLERY = /^gallery\/(src|tests)\/.+\.(ts|tsx)$|^gallery\/(vite|playwright)\.config\.ts$/;
const API_SCRIPT = /^(api-surface\.json|scripts\/api-surface[^/]*\.mjs)$/;
// 陈列站(几何巡检的被测对象)与会改变版式的源码;测试与体积脚本不算。
const GALLERY_VISUAL = /^gallery\/(?!scripts\/|README\.md$|tests\/[^/]+\.spec\.ts$)(?!.*\.test\.)/;
// 陈列站里能看到版式的库源码目录(含 appearance / motion 的令牌与策略);页面不渲染的目录(data / permission / router 等)不算。
const SRC_VISUAL_DIRS =
  "primitives|table|shell|enterprise|enterprise-local-accounts|enterprise-usage|enterprise-calendar|ai-assistant|templates|antd|charts|watermark|file-browser|pdf|upload|rich-text|compact|appearance|testing-playwright|workspace|reader|print|public-zone|export-ui|icons|sortable";
// 目录里既有组件又有纯逻辑:只有 tsx 渲染界面。
const SRC_VISUAL_TSX_DIRS = "search|dingtalk";
const SRC_VISUAL = new RegExp(
  `^src/(${SRC_VISUAL_DIRS})/.+\\.(tsx?|mjs|css)$|^src/(${SRC_VISUAL_TSX_DIRS})/.+\\.tsx$|^src/(tokens(?:-base)?|control-tokens|motion[^/]*)\\.tsx?$|^src/.+\\.css$`,
);
// 浏览器用例本身:改了它要跑的是它,命令由 specCommand 给出。
const GALLERY_SPEC = /^gallery\/tests\/[^/]+\.spec\.ts$/;
const RE_EXPORT = /^[ \t]*export\s+(?:type\s+)?(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s+from\s+["']([^"']+)["']/gm;
// 与 api-surface-parts.mjs 的 AST 口径同源但更宽:`data-part`、JSX `part=`、对象字面量 `part:` / `"part":`;宁可多跑 api:check。
const PART_ATTRIBUTE = /\bdata-part\b|\bpart\s*[=:]|["']part["']\s*:/;
const SOURCE_EXTENSIONS = [".ts", ".tsx"];

const isTest = (file) => TEST_FILE.test(file);
const isProduction = (file) => /^src\/.+\.(ts|tsx)$/.test(file) && !isTest(file) && !file.endsWith(".d.ts");

function forceFullReasons(files) {
  const reasons = [];
  for (const file of files) {
    const hit = FORCE_FULL.find(([pattern]) => pattern.test(file));
    if (hit) reasons.push(`${file}(${hit[1]})`);
  }
  return reasons;
}

function needsTypecheck(file) {
  if (TYPECHECK_GALLERY.test(file)) return true;
  if (!TYPECHECK_SRC.test(file)) return false;
  return !isTest(file) || TYPES_TEST.test(file);
}

function apiReasons(files, publicFiles, partFiles) {
  const reasons = [];
  for (const file of files) {
    if (API_SCRIPT.test(file)) reasons.push(`${file}(快照脚本 / 快照文件)`);
    else if (publicFiles.has(file)) reasons.push(`${file}(公共入口或其再导出)`);
    else if (partFiles.has(file)) reasons.push(`${file}(data-part 词表)`);
  }
  return reasons;
}

function alignmentReasons(files) {
  return files.filter((file) => (GALLERY_VISUAL.test(file) || SRC_VISUAL.test(file)) && !isTest(file));
}

/** 改动(含删除)触及遍历源码树的测试扫描范围时,要补跑的测试。 */
function scannerTests(files) {
  return TREE_SCANNERS.filter(({ scans }) => files.some((file) => scans.test(file))).map(({ test }) => test);
}

/**
 * 用 fs 读文件或 spawn 脚本的测试(不经 import):文件名出现在测试源码里即算读者。
 * @param {string[]} files 改动或删除的文件
 * @param {() => Record<string, string>} loadTestSources 测试文件路径 → 源码;没有可被读取的文件改动时不调用
 */
export function findFileReaders(files, loadTestSources) {
  const names = files.filter((file) => READ_BY_NAME.test(file) && !isTest(file)).map((file) => path.posix.basename(file));
  if (names.length === 0) return [];
  const testSources = loadTestSources();
  return Object.keys(testSources).filter((test) => names.some((name) => testSources[test].includes(name)));
}

export const ALIGNMENT_COMMAND = "pnpm gallery:build && pnpm --dir gallery exec playwright test --project=alignment";

/** 改动的浏览器用例 → 该跑的 Playwright 命令(项目由 playwright.config.ts 的 testMatch 决定,本机会自行构建陈列站)。 */
export function specCommand(specs) {
  return `pnpm --dir gallery exec playwright test ${specs.map((spec) => spec.replace(/^gallery\//, "")).join(" ")}`;
}

/** --changed 的浏览器相关提示(每项一行文字):几何巡检由 gates.sh 自动跑,这里说明并给出单独命令;改动的用例只提示命令。 */
export function hints(decision) {
  const lines = [];
  if (decision.alignment) lines.push(`视觉相关文件有改动:gates.sh --changed 会并行跑几何巡检(alignment,全量约 2–3 分钟;GATES_SKIP_ALIGNMENT=1 应急跳过);单独跑:${ALIGNMENT_COMMAND}`);
  if (decision.specs.length > 0) lines.push(`浏览器用例有改动,--changed 不跑 Playwright;请执行 ${specCommand(decision.specs)}`);
  return lines;
}

/**
 * @param {{ changed: string[], deleted?: string[], publicFiles?: Iterable<string>, partFiles?: Iterable<string>, readerTests?: Iterable<string> }} input
 *   readerTests:读了改动文件(css / 文档)的测试,由命令行入口用 findFileReaders 算出,纯函数只并入。
 * @returns {{
 *   full: boolean, reasons: string[], empty: boolean, typecheck: boolean,
 *   smells: string[], testLint: string[], testLintFull: boolean, related: string[], tests: string[],
 *   api: boolean, apiReasons: string[], alignment: boolean, alignmentFiles: string[], specs: string[],
 * }}
 */
export function selectGates({ changed, deleted = [], publicFiles = [], partFiles = [], readerTests = [] }) {
  const touched = [...changed, ...deleted];
  const reasons = forceFullReasons(touched);
  // 被删的源文件没有依赖图可查,谁引用过它无从得知。
  const deletedSources = deleted.filter((file) => VITEST_SOURCE.test(file) && !isTest(file));
  if (deletedSources.length > 0) reasons.push(`删除了源文件 ${deletedSources.join(", ")}`);

  const api = apiReasons(changed, new Set(publicFiles), new Set(partFiles));
  const alignmentFiles = alignmentReasons(touched);
  const changedTests = changed.filter((file) => isTest(file) && /^(src|scripts|gallery\/src|gallery\/scripts)\//.test(file));
  return {
    full: reasons.length > 0,
    reasons,
    empty: touched.length === 0,
    typecheck: touched.some(needsTypecheck),
    smells: changed.filter((file) => SMELLS_PATH.test(file)),
    testLint: changed.filter((file) => TEST_LINT_PATH.test(file)),
    testLintFull: touched.some((file) => TEST_LINT_SELF.test(file)),
    related: changed.filter((file) => VITEST_SOURCE.test(file) && !isTest(file)),
    tests: [...new Set([...changedTests, ...scannerTests(touched), ...readerTests])],
    api: api.length > 0,
    apiReasons: api,
    alignment: alignmentFiles.length > 0,
    alignmentFiles,
    specs: touched.filter((file) => GALLERY_SPEC.test(file)),
  };
}

// ------------------------------------------------------------------ 公共面闭包

/** 一个源文件里所有 `export … from "<相对路径>"` 的说明符。 */
export function reExportSpecifiers(source) {
  return [...source.matchAll(RE_EXPORT)].map((match) => match[1]).filter((spec) => spec.startsWith("."));
}

/** 说明符 → 包内相对路径;依次试 `<spec>` / `<spec>.ts(x)` / `<spec>/index.ts(x)`。 */
export function resolveSpecifier(fromFile, spec, exists) {
  const base = path.posix.join(path.posix.dirname(fromFile), spec);
  const candidates = [base, ...SOURCE_EXTENSIONS.map((ext) => base + ext), ...SOURCE_EXTENSIONS.map((ext) => `${base}/index${ext}`)];
  return candidates.find((candidate) => SOURCE_EXTENSIONS.some((ext) => candidate.endsWith(ext)) && exists(candidate)) ?? null;
}

/**
 * 入口文件及其 `export … from` 传递闭包。
 * @param {string[]} entryFiles 入口(包内相对路径)
 * @param {(file: string) => string | null} read 读源码,不存在返回 null
 * @param {(file: string) => boolean} exists
 */
export function collectPublicFiles(entryFiles, read, exists) {
  const seen = new Set();
  const queue = [...entryFiles];
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = read(file);
    if (source === null) continue;
    for (const spec of reExportSpecifiers(source)) {
      const target = resolveSpecifier(file, spec, exists);
      if (target) queue.push(target);
    }
  }
  return seen;
}

/** 写了 `data-part` / `part` 的生产源码(api-surface 词表的来源)。 */
export function filesWithParts(files, read) {
  return files.filter((file) => isProduction(file) && PART_ATTRIBUTE.test(read(file) ?? ""));
}

/**
 * 改动前或改动后任一版本写过 part 的生产源码:删掉最后一个 `data-part` 同样会改词表,
 * 只看当前内容会漏。新增文件没有基线版本(readBase 返回 null)。
 */
export function changedPartFiles(files, readCurrent, readBase) {
  const now = new Set(filesWithParts(files, readCurrent));
  const before = new Set(filesWithParts(files, readBase));
  return files.filter((file) => now.has(file) || before.has(file));
}

// ------------------------------------------------------------------ 人读输出

/** 人读的决策,供 --changed 与 --list 打印。 */
export function describeDecision(decision) {
  if (decision.empty) return "没有改动:不跑任何门禁。";
  if (decision.full) return `强制全量(同 pnpm gates:smells / test-lint / typecheck / api:check / vitest / bundle:check / pack:check / changelog:check / alignment 全跑),原因:\n  - ${decision.reasons.join("\n  - ")}`;
  const lines = [
    `smells(只比对这些文件,不写基线):${decision.smells.length} 个文件`,
    `test-lint:${decision.testLintFull ? "全量扫描(扫描器或基线有改动)" : `${decision.testLint.length} 个测试 / 测试辅助文件`}`,
    `typecheck:${decision.typecheck ? "全项目增量" : "跳过(没有改动会进 tsconfig 的文件)"}`,
    `vitest:related ${decision.related.length} 个源文件 + ${decision.tests.length} 个测试文件(改动的 + 遍历源码树 / 按文件名读取的)`,
    `api:check:${decision.api ? `跑(${decision.apiReasons.join("、")})` : "跳过(公共入口与 data-part 词表未变)"}`,
  ];
  lines.push(...hints(decision));
  return `按改动选择:\n  ${lines.join("\n  ")}`;
}

// ------------------------------------------------------------------ 命令行

function parseChangeList(text) {
  const changed = [];
  const deleted = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const [status, ...rest] = line.split("\t");
    (status === "D" ? deleted : changed).push(rest.join("\t"));
  }
  return { changed, deleted };
}

function writeOutputs(outDir, decision) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, "decision.json"), `${JSON.stringify(decision, null, 2)}\n`);
  const lists = { smells: decision.smells, testlint: decision.testLint, related: decision.related, tests: decision.tests };
  for (const [key, files] of Object.entries(lists)) writeFileSync(path.join(outDir, `${key}.txt`), files.map((file) => `${file}\n`).join(""));
  writeFileSync(path.join(outDir, "hints.txt"), hints(decision).map((line) => `${line}\n`).join(""));
}

// ------------------------------------------------------------------ 失败重跑

/** 报告里的文件路径可能是远端绝对路径，剥离到仓库根相对路径。 */
function normalizeReportPath(file, root) {
  const normalized = file.replace(/\\/g, "/");
  if (!path.posix.isAbsolute(normalized)) return normalized.replace(/^\.\//, "");
  const rel = path.relative(root, file).split(path.sep).join("/");
  if (rel && !rel.startsWith("../") && rel !== "..") return rel;
  const parts = normalized.split("/").filter(Boolean);
  for (let i = 1; i < parts.length; i++) {
    const candidate = parts.slice(i).join("/");
    if (existsSync(path.join(root, candidate))) return candidate;
  }
  const match = normalized.match(/(?:^|\/)((?:src|scripts|gallery)\/.+)$/);
  return match ? match[1] : rel;
}

/** vitest JSON 报告里失败的测试文件(包根相对路径,排序)。 */
export function failedTestFiles(report, root) {
  const failed = (report.testResults ?? []).filter((result) => result.status === "failed").map((result) => normalizeReportPath(result.name, root));
  return [...new Set(failed)].sort();
}

function printFailed(reportPath, root) {
  if (!existsSync(reportPath)) {
    console.error(`没有上一次 vitest 记录(${path.relative(root, reportPath)}):先跑 pnpm gates:changed 或 pnpm gates。`);
    return 2;
  }
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  const failed = failedTestFiles(report, root);
  // 启动、收集或全局 setup 出错时没有逐文件的失败记录,但上一次运行确实没过。
  if (failed.length === 0 && report.success === false) {
    console.error("上一次 vitest 失败,但报告里没有可重跑的测试文件(多半是启动或收集阶段出错):请重跑 pnpm gates:changed 或 pnpm gates 查看完整输出。");
    return 2;
  }
  for (const file of failed) console.log(file);
  return 0;
}

const TEST_DIRS = ["src", "scripts", "gallery/src", "gallery/scripts"];

/** 包内全部测试文件的源码(仅在有可被读取的文件改动时才读)。 */
function readTestSources(root) {
  const sources = {};
  for (const dir of TEST_DIRS) {
    if (!existsSync(path.join(root, dir))) continue;
    for (const entry of readdirSync(path.join(root, dir), { recursive: true })) {
      const file = path.posix.join(dir, String(entry).split(path.sep).join("/"));
      if (TEST_FILE.test(file) && !file.includes("node_modules/")) sources[file] = readFileSync(path.join(root, file), "utf8");
    }
  }
  return sources;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function baseReader(root, ref) {
  return (file) => {
    try {
      return execFileSync("git", ["show", `${ref}:./${file}`], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return null;
    }
  };
}

async function publicSurface(root, changed, ref) {
  const { selectEntries } = await import("./api-surface.mjs");
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const entries = selectEntries(pkg.exports, root).map(([, rel]) => path.posix.normalize(rel));
  const read = (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : null);
  const exists = (file) => existsSync(path.join(root, file));
  return { publicFiles: collectPublicFiles(entries, read, exists), partFiles: changedPartFiles(changed, read, baseReader(root, ref)) };
}

async function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  if (argv[0] === "--failed" && argv[1]) return printFailed(path.resolve(argv[1]), root);
  const outDir = argv[0];
  if (!outDir) {
    console.error("用法:node scripts/gates-select.mjs <输出目录> [REF] < 改动清单\n      node scripts/gates-select.mjs --failed <vitest JSON 报告>");
    return 2;
  }
  const { changed, deleted } = parseChangeList(await readStdin());
  const surface = changed.length > 0 ? await publicSurface(root, changed, argv[1] ?? "HEAD") : {};
  const readerTests = findFileReaders([...changed, ...deleted], () => readTestSources(root));
  const decision = selectGates({ changed, deleted, ...surface, readerTests });
  writeOutputs(outDir, decision);
  console.log(describeDecision(decision));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
