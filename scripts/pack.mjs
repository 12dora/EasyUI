#!/usr/bin/env node
// 发布包(tgz)内容门禁与打包入口。
//
// 为什么要有它:宿主不再用 git submodule,改为 vendor `easy-enterprise-ui-X.Y.Z.tgz`。
// 包里多一个测试文件只是浪费体积,少一个 `exports` 目标或一个被 `files` 漏掉的相对引用,
// 却会让宿主在 `pnpm install` 之后才炸 —— 所以每次打包都对"真实 tarball"做一遍验收,
// 而不是只信 package.json 里的 `files` 写得对。
//
//   node scripts/pack.mjs --check          打包到临时目录、验收、删除(CI 用)
//   node scripts/pack.mjs --out dist-pack  验收通过后把 tgz 留在目录里,并打印路径 / sha256 / 大小
//
// `--out`(正式发包)另有发版守卫:工作区必须干净,且 HEAD 树上必须有 `pnpm gates` 全量几何巡检通过的印章
// (门禁在本地运行,发版前必须通过 pnpm gates;见 alignment-stamp.mjs)。应急放行用 `--skip-alignment-stamp`(会打印醒目警告)。
//
// 分层:`validatePack` / `findUnresolvedImports` / 两个 tar 输出解析器都是纯函数(有单测);
// 调 pnpm / tar、读文件的部分集中在下半段。

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

import { SKIP_STAMP_FLAG, SKIP_STAMP_WARNING, alignmentStampErrors, readTreeState } from "./alignment-stamp.mjs";

/**
 * 解包后按类计的体积上限(字节)。数字 = 瘦身后实测 + ~5%,涨了先瘦身再改这里。
 * `changelog` 单独封顶,避免用删历史给 src 腾地方;更早章节进 docs/CHANGELOG-ARCHIVE.md。
 */
export const SIZE_BUDGETS = {
  src: 7_730_000, // 0.114.0 实测 7.36 MB(新增 ./ai-assistant 约 0.1 MB)+ 5%
  // 0.78.0 实测 620 KB + easyui-check-test-lint(约 44 KB);0.90.0 实测 701 KB(新增随包 lint no-button-negative-margin);
  // 0.101.0 实测 775 KB(easyui-check-smells 内置霰弹门禁 scripts/shotgun-*.mjs,约 57 KB)+ 霰弹独立版打包产物
  // dist-tools/shotgun-check.mjs(约 58 KB)+ 独立版 CLI / vendor 脚本(约 17 KB);按真注释读豁免、登记表落地校验
  // 拆出 shotgun-comments / -exempt / -groups / -owners(实测共 887 KB,其中产物 71 KB),再留 ~3%。
  // 0.105.0 实测 916 KB(霰弹检测器噪声 shotgun-noise.mjs + 登记表 noise 解析,源码与产物各约 4 KB)+ ~3%。
  scripts: 945_000,
  json: 352_000, // 0.100.0 实测 306 KB(新增 ./plate 共用用例 cases.json、api-surface 增项)x 1.15
  docs: 116_000,
  changelog: 24_500,
  other: 0,
};

const TEST_ONLY_SRC = new Set([
  "src/appearance/cvd.ts",
  "src/watermark/codec/perceptual.ts",
  "src/watermark/codec/visibility.ts",
]);

const DOC_FILES = new Set(["README.md", "UI-RULES.md", "LICENSE"]);

/** 包内相对路径 → 体积类别。json 优先于目录,CHANGELOG 单独一类。 */
export function classifyPackFile(file) {
  if (file === "CHANGELOG.md") return "changelog";
  if (file.endsWith(".json")) return "json";
  if (file.startsWith("src/")) return "src";
  if (file.startsWith("scripts/") || file.startsWith("dist-tools/") || file === "eslint.smells.config.mjs") return "scripts";
  if (DOC_FILES.has(file)) return "docs";
  return "other";
}

export function sizesByClass(sizes) {
  const byClass = Object.fromEntries(Object.keys(SIZE_BUDGETS).map((key) => [key, 0]));
  for (const [file, size] of Object.entries(sizes)) {
    const cls = classifyPackFile(file);
    byClass[cls] = (byClass[cls] ?? 0) + size;
  }
  return byClass;
}

function formatMiB(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

/** 各类实测 / 预算表,成功和失败都打印。 */
export function formatSizeTable(byClass) {
  const lines = [];
  for (const [cls, cap] of Object.entries(SIZE_BUDGETS)) {
    const used = byClass[cls] ?? 0;
    const ratio = cap === 0 ? (used === 0 ? "—" : "超标") : `${Math.round((used / cap) * 100)}%`;
    lines.push(`  ${cls.padEnd(10)} ${formatMiB(used).padStart(10)} / ${formatMiB(cap).padStart(10)}  ${ratio}`);
  }
  return lines.join("\n");
}

const REQUIRED_FILES = ["package.json", "README.md", "LICENSE", "CHANGELOG.md", "api-surface.json", "src/icons/LICENSE-lucide.txt"];

/** 只属于本仓开发流程的根文件,宿主用不到(api-surface.json 例外:codemod / doctor 读它,随包发布)。 */
const ROOT_DEV_FILES = new Set([
  ".code-smells-baseline.json",
  ".test-lint-baseline.json",
  "vitest.config.ts",
  "eslint.config.mjs",
  "pnpm-workspace.yaml",
  "pnpm-lock.yaml",
  "tsconfig.json",
]);

const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
// 测试辅助:*test-utils* / *test-support* / *test-harness* / *fixtures* / *.fixture.* 文件,以及 __tests__ / __snapshots__ / __fixtures__ / __mocks__ / fixtures / test 目录。
const TEST_HELPER = /(?:test-utils|test-support|test-harness|fixtures)[^/]*$|\.fixture\.[cm]?[jt]sx?$|(?:^|\/)(?:__(?:tests|snapshots|fixtures|mocks)__|fixtures?|test)\//;

const FORBIDDEN_RULES = [
  { label: "测试文件", match: (file) => TEST_FILE.test(file) },
  { label: "测试辅助文件", match: (file) => TEST_HELPER.test(file) },
  { label: "src 设计文档", match: (file) => file.startsWith("src/") && file.endsWith(".md") },
  { label: "仅测试用的模块", match: (file) => TEST_ONLY_SRC.has(file) },
  { label: "陈列站 gallery/ 文件", match: (file) => file.startsWith("gallery/") },
  { label: "文档 docs/ 文件", match: (file) => file.startsWith("docs/") },
  { label: ".github/ 文件", match: (file) => file.startsWith(".github/") },
  { label: "仅开发用的根文件", match: (file) => ROOT_DEV_FILES.has(file) },
  { label: "node_modules 文件", match: (file) => file.startsWith("node_modules/") || file.includes("/node_modules/") },
  { label: "*.tgz 文件", match: (file) => file.endsWith(".tgz") },
];

const LOCAL_DEP_PROTOCOL = /^(?:workspace|link|file):/;
const DEP_FIELDS = ["dependencies", "peerDependencies", "optionalDependencies"];
const MAX_EXAMPLES = 5;

/** 把 exports / bin 里嵌套的条件对象拍平成目标路径列表(null 表示显式屏蔽,忽略)。 */
function collectTargets(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value && typeof value === "object") for (const inner of Object.values(value)) collectTargets(inner, out);
  return out;
}

/** `./src/primitives/*.tsx` → 匹配包内相对路径的正则;`*` 在 exports 里可以跨目录。 */
function targetPattern(target) {
  const clean = target.replace(/^\.\//, "");
  const source = clean
    .split("*")
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}$`);
}

function checkTargets({ targets, fileSet, field }) {
  const errors = [];
  for (const target of new Set(targets)) {
    const clean = target.replace(/^\.\//, "");
    const found = clean.includes("*") ? [...fileSet].some((f) => targetPattern(target).test(f)) : fileSet.has(clean);
    if (!found) errors.push(`${field} 目标在包内不存在:${target}`);
  }
  return errors;
}

function checkForbidden(files) {
  const groups = new Map();
  for (const file of files) {
    const rule = FORBIDDEN_RULES.find((r) => r.match(file));
    if (!rule) continue;
    groups.set(rule.label, [...(groups.get(rule.label) ?? []), file]);
  }
  return [...groups].map(([label, list]) => {
    const examples = list.slice(0, MAX_EXAMPLES).join("、");
    return `包内不应出现${label}(共 ${list.length} 个):${examples}${list.length > MAX_EXAMPLES ? " 等" : ""}`;
  });
}

function checkDependencies(pkg) {
  const errors = [];
  for (const field of DEP_FIELDS) {
    for (const [name, range] of Object.entries(pkg?.[field] ?? {})) {
      if (LOCAL_DEP_PROTOCOL.test(String(range))) errors.push(`${field}.${name} 不能使用本地协议:${range}`);
    }
  }
  return errors;
}

function checkSize(sizes) {
  if (!sizes) return [];
  const byClass = sizesByClass(sizes);
  return Object.entries(SIZE_BUDGETS)
    .filter(([cls, cap]) => (byClass[cls] ?? 0) > cap)
    .map(([cls, cap]) => `解包体积 ${cls} ${byClass[cls]} 字节超出预算 ${cap} 字节`);
}

/**
 * 校验 tarball 的文件清单、packed package.json 与体积。
 *
 * @param {{ files: string[], pkg: object, sizes?: Record<string, number> }} input
 *   files 为不含 `package/` 前缀的相对路径;sizes 为路径 → 字节数。
 * @returns {string[]} 错误列表,空数组表示通过。
 */
export function validatePack({ files, pkg, sizes }) {
  const fileSet = new Set(files);
  const missing = REQUIRED_FILES.filter((file) => !fileSet.has(file)).map((file) => `缺少必需文件:${file}`);
  return [
    ...missing,
    ...checkTargets({ targets: collectTargets(pkg?.exports), fileSet, field: "exports" }),
    ...checkTargets({ targets: collectTargets(pkg?.bin), fileSet, field: "bin" }),
    ...checkForbidden(files),
    ...checkDependencies(pkg),
    ...checkSize(sizes),
  ];
}

// ---------------------------------------------------------------------------
// 相对引用解析
// ---------------------------------------------------------------------------

const SCANNED_FILE = /\.(?:mjs|css)$|^src\/.*\.tsx?$/;
const RESOLVE_EXTS = [".ts", ".tsx", ".mjs", ".js", ".css", ".json"];

const JS_FROM = /\b(?:import|export)\b[^'"`;]*?\bfrom\s*["']([^"']+)["']/g;
const JS_SIDE_EFFECT = /\bimport\s*["']([^"']+)["']/g;
const JS_DYNAMIC = /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g;
const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']?([^"')\s;]+)/g;

// 块注释起点前不能是 `*` / 字面量字符,避免把字符串里的 glob(`"**/*.ts"`)当成注释吞掉后面的代码。
const BLOCK_COMMENT = /(?<![*\w"'`/])\/\*[\s\S]*?\*\//g;
const LINE_COMMENT = /(^|[^:\\"'`])\/\/.*$/gm;

/** 去掉注释:注释里的示例 import(如 eslint.smells.config.mjs 头部)不是真实依赖。 */
function stripComments(source, isCss) {
  const withoutBlocks = source.replace(BLOCK_COMMENT, "");
  return isCss ? withoutBlocks : withoutBlocks.replace(LINE_COMMENT, "$1");
}

function matchAll(source, patterns) {
  const found = new Set();
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

function relativeSpecifiers(file, source) {
  const isCss = file.endsWith(".css");
  const text = stripComments(source, isCss);
  const specs = matchAll(text, isCss ? [CSS_IMPORT] : [JS_FROM, JS_SIDE_EFFECT, JS_DYNAMIC]);
  return specs.filter((spec) => spec === "." || spec === ".." || spec.startsWith("./") || spec.startsWith("../"));
}

function resolveCandidates(target) {
  const base = target.replace(/\/$/, "");
  // TS 源码里 `./x.js` 实际指向 `./x.ts(x)`。
  const stem = base.replace(/\.m?js$/, "");
  const stems = stem === base ? [base] : [base, stem];
  return stems.flatMap((s) => [s, ...RESOLVE_EXTS.map((ext) => s + ext), ...RESOLVE_EXTS.map((ext) => `${s}/index${ext}`)]);
}

function resolvesInPack({ fileSet, from, spec }) {
  const bare = spec.replace(/[?#].*$/, "");
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), bare));
  if (target === ".." || target.startsWith("../")) return false;
  return resolveCandidates(target).some((candidate) => fileSet.has(candidate));
}

/**
 * 包内 `.mjs` / `.css` / `src/**\/*.ts(x)` 的相对引用必须都能在包内解析到文件。
 * 纯函数:文件内容由 `readFile(相对路径) → string` 注入。
 *
 * @returns {string[]} 每条未解析引用一条消息。
 */
export function findUnresolvedImports({ files, readFile }) {
  const fileSet = new Set(files);
  const errors = [];
  for (const file of files.filter((f) => SCANNED_FILE.test(f))) {
    for (const spec of relativeSpecifiers(file, readFile(file))) {
      if (!resolvesInPack({ fileSet, from: file, spec })) errors.push(`${file}:相对引用 "${spec}" 在包内无法解析`);
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// tar 输出解析
// ---------------------------------------------------------------------------

const PACK_PREFIX = "package/";
// GNU tar:`-rw-r--r-- 0/0   1234 2026-01-01 00:00 package/x`
const GNU_LINE = /^[-lh]\S*\s+\S+\s+(\d+)\s+\d{4}-\d\d-\d\d\s+\d\d:\d\d(?::\d\d)?\s+(.+)$/;
// bsdtar(macOS):`-rw-r--r--  0 0      0        1234 Jan  1  1985 package/x`
const BSD_LINE = /^[-lh]\S*\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\w{3}\s+\d+\s+(?:\d{4}|\d\d:\d\d)\s+(.+)$/;

function stripPrefix(entry) {
  return entry.startsWith(PACK_PREFIX) ? entry.slice(PACK_PREFIX.length) : null;
}

/** `tar -tzf` 输出 → 不含 `package/` 前缀的文件路径(忽略目录条目)。 */
export function parseTarList(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line && !line.endsWith("/"))
    .map(stripPrefix)
    .filter(Boolean);
}

/** `tar -tvzf` 输出 → 路径 → 字节数(GNU / bsdtar 两种格式;目录与软链忽略)。 */
export function parseTarSizes(text) {
  const sizes = {};
  for (const line of text.split(/\r?\n/)) {
    const match = GNU_LINE.exec(line) ?? BSD_LINE.exec(line);
    if (!match) continue;
    const file = stripPrefix(match[2].replace(/ -> .*$/, ""));
    if (file) sizes[file] = Number(match[1]);
  }
  return sizes;
}

/** 命令行参数:`--check` 与 `--out <dir>` 至少给一个;`--skip-alignment-stamp` 只在 `--out` 时有意义。 */
export function parseArgs(argv) {
  const options = { check: false, out: null, error: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--check") {
      options.check = true;
    } else if (argv[i] === SKIP_STAMP_FLAG) {
      options.skipAlignmentStamp = true;
    } else if (argv[i] === "--out") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) options.error = "--out 需要目录参数";
      else options.out = value;
      i += 1;
    } else {
      options.error = `未知参数:${argv[i]}`;
    }
  }
  if (!options.error && !options.check && !options.out) options.error = "用法:pack.mjs --check | --out <目录>";
  return options;
}

/**
 * `--out` 目标文件已存在时的处理:同版本号的 tgz 不能换内容重发(宿主 lockfile 记录的是 integrity)。
 *
 * @returns {"write" | "unchanged" | "conflict"}
 */
export function decideOutAction({ existingSha256, newSha256 }) {
  if (!existingSha256) return "write";
  return existingSha256 === newSha256 ? "unchanged" : "conflict";
}

/** 当前提交的精确标签与 `v${version}` 不一致时的提示;tag 为 null 表示没有标签(或没有 git)。 */
export function tagMismatchWarning({ tag, version }) {
  const expected = `v${version}`;
  if (tag === expected) return null;
  const actual = tag ? `当前提交的标签是 ${tag}` : "当前提交没有标签";
  return `警告:${actual},发布包应从标签 ${expected} 打出`;
}

// ---------------------------------------------------------------------------
// 不纯的部分:调 pnpm / tar、读写文件
// ---------------------------------------------------------------------------

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_BUFFER = 64 * 1024 * 1024;

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: "utf8", maxBuffer: MAX_BUFFER, ...options });
}

function packTarball(destination) {
  mkdirSync(destination, { recursive: true });
  run("pnpm", ["pack", "--pack-destination", destination], { cwd: ROOT, stdio: ["ignore", "pipe", "inherit"] });
  const tarballs = readdirSync(destination).filter((name) => name.endsWith(".tgz"));
  if (tarballs.length !== 1) throw new Error(`pnpm pack 应产出 1 个 tgz,实际 ${tarballs.length} 个`);
  return path.join(destination, tarballs[0]);
}

/** 读取 tarball 的清单 / 体积 / packed package.json,并解包到 extractDir 供读取文件内容。 */
function inspectTarball({ tarball, extractDir }) {
  const files = parseTarList(run("tar", ["-tzf", tarball]));
  const sizes = parseTarSizes(run("tar", ["-tvzf", tarball]));
  if (Object.keys(sizes).length !== files.length) throw new Error("无法解析 `tar -tvzf` 输出(文件数与体积条目数不一致)");
  const pkg = JSON.parse(run("tar", ["-xzOf", tarball, `${PACK_PREFIX}package.json`]));
  mkdirSync(extractDir, { recursive: true });
  run("tar", ["-xzf", tarball, "-C", extractDir]);
  const readFile = (file) => readFileSync(path.join(extractDir, PACK_PREFIX, file), "utf8");
  return { files, sizes, pkg, readFile };
}

function sha256Of(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

/** 只读查询当前提交的精确标签;没有 git、没有标签都算 null。 */
function currentExactTag() {
  try {
    return run("git", ["describe", "--exact-match", "--tags"], { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).trim() || null;
  } catch {
    return null;
  }
}

/** 把验收通过的 tgz 放进 outDir;返回退出码。 */
function publishTarball({ tarball, outDir, version }) {
  mkdirSync(outDir, { recursive: true });
  const kept = path.join(outDir, path.basename(tarball));
  const newSha256 = sha256Of(tarball);
  const action = decideOutAction({ existingSha256: existsSync(kept) ? sha256Of(kept) : null, newSha256 });
  if (action === "conflict") {
    console.error(`${kept} 已存在且内容不同。同一版本号不能换内容重发:先升版本号;确认该版本从未发出过,才可删除旧文件后重打。`);
    return 1;
  }
  if (action === "write") copyFileSync(tarball, kept);
  console.log(`${kept}\nsha256 ${newSha256}\n大小 ${statSync(kept).size} 字节${action === "unchanged" ? "\nunchanged(与已有文件一致,未覆盖)" : ""}`);
  const warning = tagMismatchWarning({ tag: currentExactTag(), version });
  if (warning) console.warn(warning);
  return 0;
}

/**
 * 正式发包前的发版守卫;返回 true 表示可以继续。放在打包之前:不满足就不必等 pnpm pack。
 * 应急旗标只豁免印章:git 取不到 / 工作区不干净照常拒绝,免得发出内容与 HEAD 不符的包。
 */
export function releaseGuardPasses(options, readState = () => readTreeState(ROOT)) {
  if (!options.out) return true;
  if (options.skipAlignmentStamp) console.warn(SKIP_STAMP_WARNING);
  const errors = alignmentStampErrors({ ...readState(), skipStamp: Boolean(options.skipAlignmentStamp) });
  if (errors.length === 0) return true;
  console.error("拒绝打包(发版守卫):");
  for (const error of errors) console.error(`- ${error}`);
  if (!options.skipAlignmentStamp) console.error(`确属应急:pnpm release:pack ${SKIP_STAMP_FLAG}(风险自负,见 docs/DISTRIBUTION.md)。`);
  return false;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.error) {
    console.error(options.error);
    return 2;
  }
  if (!releaseGuardPasses(options)) return 1;
  const work = mkdtempSync(path.join(tmpdir(), "easyui-pack-"));
  try {
    const tarball = packTarball(path.join(work, "pack"));
    const { files, sizes, pkg, readFile } = inspectTarball({ tarball, extractDir: path.join(work, "extract") });
    const errors = [...validatePack({ files, pkg, sizes }), ...findUnresolvedImports({ files, readFile })];
    const byClass = sizesByClass(sizes);
    const table = formatSizeTable(byClass);
    if (errors.length > 0) {
      console.error(`pack 校验未通过(${errors.length} 项):`);
      for (const error of errors) console.error(`- ${error}`);
      console.error(table);
      return 1;
    }
    const total = Object.values(sizes).reduce((sum, size) => sum + size, 0);
    console.log(`pack 通过:${files.length} 个文件,解包 ${formatMiB(total)}\n${table}`);
    if (!options.out) return 0;
    return publishTarball({ tarball, outDir: path.resolve(options.out), version: pkg.version });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}
