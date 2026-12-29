#!/usr/bin/env node
// 公共入口扇出:从 package.json#exports 的每个 .ts/.tsx 入口出发,静态跟随相对 `import` / `export … from` / `import()`,
// 统计触达的 EasyUI 源文件数与第三方包。宿主在 vitest 里内联本包(server.deps.inline),每个测试文件都要把
// 触达的模块各转译、执行一遍;轻入口一旦误连到大桶,宿主测试的收集时间就整片变长。
//
// 口径:跳过 `import type` / `export type` 与只含 `type` 绑定的导入导出(esbuild 会删掉它们);
// `import()` 照算(vite 收集阶段同样会跟进去);源码里没有路径别名,只解析相对说明符。
//
// 用法(在包根;`pnpm fanout [参数]` 即本脚本,`pnpm fanout:check` 即 --check):
//   node scripts/entry-fanout.mjs                    全部入口,按模块数降序
//   node scripts/entry-fanout.mjs ./antd ./table     指定入口
//   node scripts/entry-fanout.mjs --union a b c      多个入口合起来的闭包(模拟宿主一次测试触达的范围)
//   node scripts/entry-fanout.mjs src/antd/form-field.tsx   以源文件为起点(量还没登记成入口的模块)
//   node scripts/entry-fanout.mjs --check            按 scripts/entry-fanout-budget.json 检查,超预算非零退出
//   node scripts/entry-fanout.mjs --update           把预算文件里各入口的上限改成当前值
//   --json                                           机器可读输出
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const BUDGET_FILE = "scripts/entry-fanout-budget.json";

const SOURCE_EXTENSIONS = [".ts", ".tsx"];
const RESOLVABLE = /\.(?:tsx?|m?js|jsx)$/;
/** 参数不是字面量的 `import()`:目标看不出来,记成一个伪包名,出现在结果里供人核对。 */
export const NON_LITERAL_IMPORT = "(非字面量 import())";
const ENTRY_FILE = /\.tsx?$/;
const TEST_FILE = /\.test\.[^/]+$/;

/** 说明符 → 包名(`@scope/name` 或 `name`);`node:` 内置模块返回 null。 */
export function packageName(spec) {
  if (spec.startsWith("node:")) return null;
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function isTypeOnlyImport(node) {
  const clause = node.importClause;
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  if (clause.name) return false;
  const bindings = clause.namedBindings;
  return Boolean(bindings && ts.isNamedImports(bindings) && bindings.elements.length > 0 && bindings.elements.every((item) => item.isTypeOnly));
}

function isTypeOnlyExport(node) {
  if (node.isTypeOnly) return true;
  const clause = node.exportClause;
  return Boolean(clause && ts.isNamedExports(clause) && clause.elements.length > 0 && clause.elements.every((item) => item.isTypeOnly));
}

function staticSpecifier(node) {
  if (ts.isImportDeclaration(node) && !isTypeOnlyImport(node)) return node.moduleSpecifier;
  if (ts.isExportDeclaration(node) && node.moduleSpecifier && !isTypeOnlyExport(node)) return node.moduleSpecifier;
  return null;
}

function dynamicSpecifier(node) {
  if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword) return null;
  return node.arguments[0] ?? null;
}

/** 一个源文件运行时会加载的说明符(静态 + `import()` 的字面量参数),按出现顺序去重。 */
export function runtimeSpecifiers(source, fileName = "file.tsx") {
  const kind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sourceFile = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, false, kind);
  const specs = [];
  const visit = (node) => {
    const literal = staticSpecifier(node) ?? dynamicSpecifier(node);
    if (literal) specs.push(ts.isStringLiteralLike(literal) ? literal.text : NON_LITERAL_IMPORT);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return [...new Set(specs)];
}

/**
 * 相对说明符 → 包根相对路径;依次试 `<spec>` / `<spec>.ts(x)` / `<spec>/index.ts(x)`,
 * 写成 `.js` / `.jsx` / `.mjs` 的说明符另试同名 `.ts(x)`(TS 的 ESM 写法)。
 */
export function resolveRelative(fromFile, spec, exists) {
  const base = path.posix.join(path.posix.dirname(fromFile), spec);
  const stem = base.replace(/\.(?:m?js|jsx)$/, "");
  const candidates = [
    base,
    ...SOURCE_EXTENSIONS.map((ext) => base + ext),
    ...(stem === base ? [] : SOURCE_EXTENSIONS.map((ext) => stem + ext)),
    ...SOURCE_EXTENSIONS.map((ext) => `${base}/index${ext}`),
  ];
  return candidates.find((candidate) => RESOLVABLE.test(candidate) && exists(candidate)) ?? null;
}

/** 一个源文件的出边:包内文件(测试文件不算)与第三方包。 */
function edgesOfSource(file, source, exists) {
  // .tsx 经自动 JSX 运行时(react/jsx-runtime)加载 react,不写 import 也算一条边。
  const edges = { files: [], packages: file.endsWith(".tsx") ? ["react"] : [] };
  for (const spec of runtimeSpecifiers(source, file)) {
    if (spec.startsWith(".")) {
      const target = resolveRelative(file, spec, exists);
      if (target && !TEST_FILE.test(target)) edges.files.push(target);
      continue;
    }
    const name = spec === NON_LITERAL_IMPORT ? spec : packageName(spec);
    if (name) edges.packages.push(name);
  }
  return edges;
}

/**
 * 包内源码的运行时依赖图(按需解析、带缓存)。
 * @param {{ read: (file: string) => string | null, exists: (file: string) => boolean }} io 路径一律包根相对
 */
export function createGraph(io) {
  const cache = new Map();
  return function edgesOf(file) {
    if (cache.has(file)) return cache.get(file);
    const source = io.read(file);
    const edges = source === null ? { files: [], packages: [] } : edgesOfSource(file, source, io.exists);
    cache.set(file, edges);
    return edges;
  };
}

/**
 * 从 starts 出发的闭包;blocked 里的文件视为不存在(用来算「切掉这个模块能省多少」)。
 * @returns {{ files: Set<string>, packages: Set<string>, parent: Map<string, string> }}
 */
export function closure(edgesOf, starts, blocked = null) {
  const files = new Set();
  const packages = new Set();
  const parent = new Map();
  const queue = starts.filter((file) => file !== blocked);
  for (const file of queue) files.add(file);
  while (queue.length > 0) {
    const file = queue.shift();
    const edges = edgesOf(file);
    for (const name of edges.packages) packages.add(name);
    for (const target of edges.files) {
      if (target === blocked || files.has(target)) continue;
      files.add(target);
      parent.set(target, file);
      queue.push(target);
    }
  }
  return { files, packages, parent };
}

/**
 * 超预算时给出「先切哪条边」:逐个拿掉闭包里的模块,看能少触达多少,取省得最多的几个,
 * 连同第一次把它引进来的那条边(importer → 模块)。
 */
export function heaviestCuts(edgesOf, starts, limit = 3) {
  const base = closure(edgesOf, starts);
  const cuts = [];
  for (const file of base.files) {
    if (starts.includes(file)) continue;
    const saved = base.files.size - closure(edgesOf, starts, file).files.size;
    cuts.push({ from: base.parent.get(file), to: file, saved });
  }
  // 同一条链上的上游模块省得最多也最该切;省得一样多时取离入口更近(更早引入)的那条。
  const order = [...base.files];
  cuts.sort((a, b) => b.saved - a.saved || order.indexOf(a.to) - order.indexOf(b.to));
  const picked = [];
  for (const cut of cuts) {
    // 已选的切口下游的模块不再重复列出。
    if (picked.some((prev) => isDownstream(base.parent, cut.to, prev.to))) continue;
    picked.push(cut);
    if (picked.length === limit) break;
  }
  return picked;
}

function isDownstream(parent, file, ancestor) {
  for (let current = parent.get(file); current; current = parent.get(current)) {
    if (current === ancestor) return true;
  }
  return false;
}

/** package.json#exports 里的 .ts/.tsx 入口:[入口名, 包根相对路径][]。 */
export function sourceEntries(exportsField) {
  return Object.entries(exportsField ?? {})
    .filter(([, value]) => typeof value === "string" && ENTRY_FILE.test(value))
    .map(([key, value]) => [key, path.posix.normalize(value)]);
}

export function fsIo(root = ROOT) {
  return {
    read: (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), "utf8") : null),
    exists: (file) => existsSync(path.join(root, file)),
  };
}

/**
 * 一组入口各自(或合并后)的扇出。
 * @param {{ entries: [string, string][], edgesOf: Function, union?: boolean }} input
 * @returns {{ entry: string, modules: number, packages: string[] }[]}
 */
export function measure({ entries, edgesOf, union = false }) {
  const groups = union ? [[entries.map(([key]) => key).join(" + "), entries.map(([, file]) => file)]] : entries.map(([key, file]) => [key, [file]]);
  return groups.map(([entry, starts]) => {
    const result = closure(edgesOf, starts);
    return { entry, modules: result.files.size, packages: [...result.packages].sort() };
  });
}

/**
 * 按预算检查。预算格式:`{ "<入口>": { "modules": 上限, "forbid"?: ["包名", …] } }`。
 * @returns {string[]} 每个违规一段中文说明(含建议切的边);空数组 = 全部在预算内
 */
export function checkBudget({ budget, entries, edgesOf }) {
  const byKey = new Map(entries);
  const problems = [];
  for (const [entry, limit] of Object.entries(budget)) {
    const file = byKey.get(entry);
    if (!file) {
      problems.push(`${entry}:package.json#exports 里没有这个入口(删了入口就把预算里的这一项也删掉)。`);
      continue;
    }
    const result = closure(edgesOf, [file]);
    // 非字面量 import() 的目标看不出来，轻入口一律不许出现，免得绕过文件数与禁用包检查。
    const forbidden = [...(limit.forbid ?? []), NON_LITERAL_IMPORT].filter((name) => result.packages.has(name));
    if (result.files.size <= limit.modules && forbidden.length === 0) continue;
    problems.push(describeViolation({ entry, result, limit, forbidden, cuts: heaviestCuts(edgesOf, [file]), edgesOf }));
  }
  return problems;
}

/** 从入口到 file 的引入链(入口 → … → file)。 */
function chainOf(parent, file) {
  const chain = [file];
  for (let current = parent.get(file); current; current = parent.get(current)) chain.unshift(current);
  return chain;
}

function describeViolation({ entry, result, limit, forbidden, cuts, edgesOf }) {
  const lines = [];
  if (forbidden.length > 0) {
    lines.push(`${entry} 触达了不允许的第三方包 ${forbidden.join("、")}:`);
    for (const name of forbidden) {
      const importer = [...result.files].find((file) => edgesOf(file).packages.includes(name));
      lines.push(`  ${chainOf(result.parent, importer).join(" → ")} → ${name}`);
    }
  }
  if (result.files.size > limit.modules) {
    lines.push(`${entry} 触达 ${result.files.size} 个模块,预算 ${limit.modules}。最该切的边:`);
    lines.push(...cuts.map((cut) => `  ${cut.from} → ${cut.to}(切掉少 ${cut.saved} 个)`));
  }
  lines.push("  改成从叶子文件引入,或把这条依赖移出入口的静态图;确需变大时运行 node scripts/entry-fanout.mjs --update 并在提交说明里写明原因。");
  return lines.join("\n");
}

/** 预算文件:一行一个入口,改动的 diff 一眼看清。 */
export function formatBudget(budget) {
  const rows = Object.entries(budget).map(([entry, limit]) => `  ${JSON.stringify(entry)}: ${JSON.stringify(limit).replaceAll(",", ", ").replaceAll(":", ": ")}`);
  return `{\n${rows.join(",\n")}\n}\n`;
}

// ------------------------------------------------------------------ 命令行

function loadEntries(root) {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  return sourceEntries(pkg.exports);
}

export function loadBudget(root = ROOT) {
  return JSON.parse(readFileSync(path.join(root, BUDGET_FILE), "utf8"));
}

function formatRows(rows) {
  return rows.map((row) => `${String(row.modules).padStart(5)}  ${row.entry}${row.packages.length > 0 ? `  [${row.packages.join(", ")}]` : ""}`).join("\n");
}

function pickEntries(all, names) {
  if (names.length === 0) return all;
  const byKey = new Map(all);
  // `src/…` 直接当起点文件,用来量还没登记成入口的模块。
  const unknown = names.filter((name) => !byKey.has(name) && !name.startsWith("src/"));
  if (unknown.length > 0) throw new Error(`未知入口:${unknown.join("、")}`);
  return names.map((name) => [name, byKey.get(name) ?? name]);
}

function runUpdate(root, entries, edgesOf) {
  const budget = loadBudget(root);
  const byKey = new Map(entries);
  for (const [entry, limit] of Object.entries(budget)) {
    if (byKey.has(entry)) limit.modules = closure(edgesOf, [byKey.get(entry)]).files.size;
  }
  writeFileSync(path.join(root, BUDGET_FILE), formatBudget(budget));
  console.log(`已按当前扇出改写 ${BUDGET_FILE}。`);
  return 0;
}

function runCheck(root, entries, edgesOf) {
  const problems = checkBudget({ budget: loadBudget(root), entries, edgesOf });
  if (problems.length === 0) {
    console.log("入口扇出均在预算内。");
    return 0;
  }
  console.error(problems.join("\n\n"));
  return 1;
}

export function main(argv, root = ROOT) {
  const flags = new Set(argv.filter((arg) => arg.startsWith("--")));
  const names = argv.filter((arg) => !arg.startsWith("--"));
  const all = loadEntries(root);
  const edgesOf = createGraph(fsIo(root));
  if (flags.has("--update")) return runUpdate(root, all, edgesOf);
  if (flags.has("--check")) return runCheck(root, all, edgesOf);
  let picked;
  try {
    picked = pickEntries(all, names);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const rows = measure({ entries: picked, edgesOf, union: flags.has("--union") }).sort((a, b) => b.modules - a.modules);
  console.log(flags.has("--json") ? JSON.stringify(rows, null, 2) : formatRows(rows));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
