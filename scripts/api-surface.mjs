#!/usr/bin/env node
// 公共 API 快照:用 TypeScript checker 展开 package.json#exports 里每个 .ts/.tsx 入口的导出名,
// 并按种类分类,写入仓库根的 api-surface.json。
//
// 为什么要快照:宿主按 git SHA 引用本包,一次"顺手"删掉或改名的导出会在宿主 typecheck 之前
// 无人察觉。`--check` 把"导出面变了"变成 CI 里的红灯,逼着改动者在 CHANGELOG.md 里写清楚。
// 分类只做粗判(PascalCase 的可调用值一律算 component),目的是让 diff 可读,不是做精确的 React 识别。
// 同一份快照还记录 src 里的 `data-part` 词表(见 api-surface-parts.mjs):它是宿主 CSS / 巡检依赖的钩子,改名同样是 API 变更。
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { collectDataParts, diffDataParts, formatDataPartDiff } from "./api-surface-parts.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");

export { collectDataParts, diffDataParts, extractDataParts, formatDataPartDiff } from "./api-surface-parts.mjs";

export const SURFACE_FILE = "api-surface.json";
export const SURFACE_COMMENT =
  "公共 API 快照,由 node scripts/api-surface.mjs 生成,请勿手改;导出面与 data-part 词表变化需同步记录到 CHANGELOG.md。";

const ENTRY_EXTENSION = /\.(?:tsx?|d\.mts)$/;
const HOOK_NAME = /^use[A-Z]/;
const COMPONENT_NAME = /^[A-Z]/;

/** 纯码点排序:不用 localeCompare,保证不同机器的输出逐字节一致。 */
function byCodePoint(a, b) {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/**
 * 按名字与符号特征给导出分类。
 * @param {string} name 导出名
 * @param {{ isValue: boolean; isClass: boolean; isCallable: boolean }} traits
 */
export function classifyName(name, traits) {
  if (!traits.isValue) return "type";
  if (traits.isClass) return "class";
  if (traits.isCallable && HOOK_NAME.test(name)) return "hook";
  if (traits.isCallable && COMPONENT_NAME.test(name)) return "component";
  return traits.isCallable ? "function" : "const";
}

/** 两份快照的差异:仅返回有变化的入口,每项含 added / removed / changed。 */
export function diffSurfaces(before, after) {
  const left = before ?? {};
  const right = after ?? {};
  const result = {};
  for (const entry of entryNames(left, right)) {
    const delta = diffEntry(left[entry] ?? {}, right[entry] ?? {});
    if (hasChanges(delta)) result[entry] = delta;
  }
  return result;
}

function entryNames(left, right) {
  return [...new Set([...Object.keys(left), ...Object.keys(right)])].sort(byCodePoint);
}

function hasChanges(delta) {
  return delta.added.length + delta.removed.length + delta.changed.length > 0;
}

function diffEntry(before, after) {
  const added = Object.keys(after).filter((name) => !(name in before));
  const removed = Object.keys(before).filter((name) => !(name in after));
  const changed = Object.keys(after)
    .filter((name) => name in before && before[name] !== after[name])
    .map((name) => `${name}(${before[name]} -> ${after[name]})`);
  return { added: added.sort(byCodePoint), removed: removed.sort(byCodePoint), changed: changed.sort(byCodePoint) };
}

/** 把 diffSurfaces 的结果排成给人看的多行中文。 */
export function formatDiff(diff) {
  const lines = [];
  for (const [entry, delta] of Object.entries(diff)) {
    lines.push(`  ${entry}`);
    if (delta.added.length) lines.push(`    新增: ${delta.added.join(", ")}`);
    if (delta.removed.length) lines.push(`    移除: ${delta.removed.join(", ")}`);
    if (delta.changed.length) lines.push(`    变更: ${delta.changed.join(", ")}`);
  }
  return lines.join("\n");
}

const TEST_FILE = /\.test\.[^/]+$/;
const DECLARATION_FILE = /\.d\.ts$/;

/**
 * 展开 `./primitives/*` 这类通配导出:宿主会深层引用 `@easy-enterprise/ui/primitives/form`,
 * 这些子路径同样是公共契约,必须逐文件进快照。只匹配一层目录内的文件,测试与 .d.ts 不算。
 */
export function expandWildcard(root, key, value) {
  const [prefix, suffix] = value.split("*");
  const dirEnd = prefix.lastIndexOf("/") + 1;
  const dir = path.resolve(root, prefix.slice(0, dirEnd));
  if (!existsSync(dir)) return [];
  const namePrefix = prefix.slice(dirEnd);
  return readdirSync(dir, { withFileTypes: true })
    .filter((item) => item.isFile() && !TEST_FILE.test(item.name) && !DECLARATION_FILE.test(item.name))
    .filter((item) => item.name.startsWith(namePrefix) && item.name.endsWith(suffix))
    .map((item) => item.name.slice(namePrefix.length, item.name.length - suffix.length))
    .filter((stem) => stem.length > 0)
    .sort(byCodePoint)
    .map((stem) => [key.replace("*", stem), `${prefix.slice(0, dirEnd)}${namePrefix}${stem}${suffix}`]);
}

/**
 * 纯 ES 模块入口(.mjs,给宿主 Playwright 这类不转译 node_modules 的工具用)靠同目录的手写 `.d.mts` 提供类型:
 * 快照读声明文件。没有声明文件的 .mjs(如 eslint 配置、bin 脚本)不是导出面入口。
 */
function declarationOf(root, value) {
  if (!value.endsWith(".mjs")) return value;
  const declaration = value.replace(/\.mjs$/, ".d.mts");
  return root && existsSync(path.resolve(root, declaration)) ? declaration : null;
}

/**
 * 需要生成快照的入口:值以 .ts/.tsx 结尾,或是带 `.d.mts` 声明的 .mjs。返回 [入口名, 相对路径][](.mjs 返回其声明文件)。
 * 通配导出仅在给了 root 时展开;显式入口优先于通配展开出来的同名项。
 */
export function selectEntries(exportsField, root) {
  const candidates = Object.entries(exportsField ?? {})
    .filter(([, value]) => typeof value === "string")
    .map(([key, value]) => [key, declarationOf(root, value)])
    .filter(([, value]) => value !== null && ENTRY_EXTENSION.test(value));
  const explicit = candidates.filter(([, value]) => !value.includes("*"));
  const taken = new Set(explicit.map(([key]) => key));
  const expanded = root
    ? candidates
        .filter(([, value]) => value.includes("*"))
        .flatMap(([key, value]) => expandWildcard(root, key, value))
        .filter(([key]) => !taken.has(key))
    : [];
  return [...explicit, ...expanded];
}

function createProgram(files) {
  return ts.createProgram(files, {
    strict: true,
    jsx: ts.JsxEmit.ReactJSX,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
    skipLibCheck: true,
    noEmit: true,
    types: [],
  });
}

function symbolTraits(checker, symbol, fallbackNode) {
  const flags = symbol.flags;
  const isValue = (flags & ts.SymbolFlags.Value) !== 0;
  const isClass = (flags & ts.SymbolFlags.Class) !== 0;
  let isCallable = false;
  if (isValue && !isClass) {
    const node = symbol.valueDeclaration ?? symbol.declarations?.[0] ?? fallbackNode;
    isCallable = checker.getTypeOfSymbolAtLocation(symbol, node).getCallSignatures().length > 0;
  }
  return { isValue, isClass, isCallable };
}

function resolveAlias(checker, symbol) {
  return symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
}

const MAX_ALIAS_DEPTH = 32;

/**
 * 别名链上任意一环是 `export type { X }` / `import type { X }`,就只能当类型用,
 * 哪怕最终指向的是值 —— 否则宿主视角的"类型导出"会被误记成运行时导出。
 */
function isTypeOnlyAlias(checker, symbol) {
  let current = symbol;
  for (let depth = 0; current && depth < MAX_ALIAS_DEPTH; depth += 1) {
    if (!(current.flags & ts.SymbolFlags.Alias)) return false;
    if (current.declarations?.some((node) => ts.isTypeOnlyImportOrExportDeclaration(node))) return true;
    current = checker.getImmediateAliasedSymbol(current);
  }
  return false;
}

function traitsOf(checker, exported, sourceFile) {
  if (isTypeOnlyAlias(checker, exported)) return { isValue: false, isClass: false, isCallable: false };
  return symbolTraits(checker, resolveAlias(checker, exported), sourceFile);
}

function surfaceOfEntry(program, file) {
  const checker = program.getTypeChecker();
  const sourceFile = program.getSourceFile(file);
  const moduleSymbol = sourceFile && checker.getSymbolAtLocation(sourceFile);
  if (!moduleSymbol) throw new Error(`无法解析入口模块: ${file}`);
  const surface = {};
  for (const exported of checker.getExportsOfModule(moduleSymbol)) {
    const name = exported.getName();
    surface[name] = classifyName(name, traitsOf(checker, exported, sourceFile));
  }
  return Object.fromEntries(Object.entries(surface).sort(([a], [b]) => byCodePoint(a, b)));
}

/** 生成完整快照对象。root 为包根目录(含 package.json)。 */
export function generateSurface(root) {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  const entries = selectEntries(pkg.exports, root);
  const files = entries.map(([, rel]) => path.resolve(root, rel));
  const program = createProgram(files);
  const result = {};
  for (const [key, rel] of entries) result[key] = surfaceOfEntry(program, path.resolve(root, rel));
  const sorted = Object.fromEntries(Object.entries(result).sort(([a], [b]) => byCodePoint(a, b)));
  return { _comment: SURFACE_COMMENT, entries: sorted, dataParts: collectDataParts(root) };
}

export function serializeSurface(surface) {
  return `${JSON.stringify(surface)}\n`;
}

/** 执行 --check:返回退出码(0 一致 / 1 过期)。 */
export function checkSurface(root, log = console) {
  const file = path.join(root, SURFACE_FILE);
  if (!existsSync(file)) {
    log.error(`公共 API 快照缺失:运行 pnpm api:surface 生成 ${SURFACE_FILE}`);
    return 1;
  }
  const committed = JSON.parse(readFileSync(file, "utf8"));
  const current = generateSurface(root);
  const diff = diffSurfaces(committed.entries, current.entries);
  const partsText = formatDataPartDiff(diffDataParts(committed.dataParts, current.dataParts));
  if (Object.keys(diff).length === 0 && !partsText) return 0;
  log.error("公共 API 快照过期：运行 pnpm api:surface 并在 CHANGELOG.md 记录");
  const text = [formatDiff(diff), partsText].filter(Boolean).join("\n");
  log.error(text);
  return 1;
}

function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  try {
    if (argv.includes("--check")) return checkSurface(root);
    writeFileSync(path.join(root, SURFACE_FILE), serializeSurface(generateSurface(root)));
    return 0;
  } catch (error) {
    console.error(`api-surface 失败: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
