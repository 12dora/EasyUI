#!/usr/bin/env node
// 入口体积预算 + 禁用依赖门禁:`pnpm --dir gallery bundle`。
// 用 esbuild 把根 package.json#exports 的每个 .ts/.tsx 入口打成压缩 ESM(宿主依赖保持 external),
// 度量 gzip 体积并与 bundle-budgets.json 比较,同时按 bundle-rules.json 检查 metafile 里是否牵连了该入口不该有的包,
// 以及 forbiddenModules 是否出现在首屏静态图(只跟 import-statement,动态 import() 的 chunk 不计)。
// 退出码:0 通过;1 超预算/缺预算/入口缺失/禁用依赖/首屏模块;2 工具自身出错。
// 选项:--json 输出机器可读结果;--update 把预算重写为 ceil(实测 x 1.15)(仅在有意识调整基线时使用)。
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildRow,
  collectPackageImports,
  eagerInputPaths,
  eagerOutputKeys,
  exitCodeFor,
  expandWildcard,
  findForbidden,
  findForbiddenModules,
  formatTable,
  formatViolations,
  gzipKiB,
  hasRulesFor,
  rebaseline,
  selectEntries,
  selectWildcards,
  staleBudgetKeys,
} from "./bundle-core.mjs";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, "../..");
const budgetsPath = resolve(scriptDir, "bundle-budgets.json");
const rulesPath = resolve(scriptDir, "bundle-rules.json");
const RULE_KEYS = ["forbidden", "forbiddenModules", "allow"];

// 这些依赖由宿主提供或按需加载,不计入我们自己代码的体积。
const EXTERNALS = [
  "react",
  "react-dom",
  "react/jsx-runtime",
  "antd",
  "antd/*",
  "@ant-design/*",
  "@tiptap/*",
  "motion",
  "motion/*",
  "dayjs",
  "dayjs/*",
  "qrcode",
  // 运行时依赖都只在按需分包或独立入口里:external 后禁用规则能按 importer 精确豁免。
  "react-easy-crop",
  "react-hotkeys-hook",
  // next 只在 ./next 入口出现(可选 peer);不计体积,另有禁用规则保证其它入口不牵连。
  "next",
  "next/*",
];

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * esbuild 打包一个入口(压缩 ESM,宿主依赖 external,开代码分割),返回带 metafile 的结果。
 * 分割与宿主打包器一致:`import()` 按需部件进独立 chunk,不计入入口首屏体积。
 */
function buildEntry(esbuild, entryPath) {
  return esbuild.build({
    absWorkingDir: repoRoot,
    entryPoints: [entryPath],
    outdir: "bundle-out",
    splitting: true,
    bundle: true,
    format: "esm",
    platform: "browser",
    minify: true,
    write: false,
    metafile: true,
    jsx: "automatic",
    target: "es2022",
    logLevel: "silent",
    loader: { ".css": "empty" },
    external: EXTERNALS,
  });
}

/** 首屏 .js 的 gzip 体积合计(KiB):入口 chunk 加它静态 import 的共享 chunk;`import()` 才加载的 chunk 不计。 */
function jsGzipKiB(result, entryFile) {
  const eager = eagerOutputKeys(result.metafile.outputs, entryFile);
  return result.outputFiles
    .filter((file) => [...eager].some((key) => file.path.endsWith(key)))
    .reduce((sum, file) => sum + gzipKiB(file.contents), 0);
}

function errorMessage(error) {
  return error?.errors?.[0]?.text ?? String(error?.message ?? error);
}

/** 打包单个 JS 入口并度量;文件缺失/构建失败不抛错,而是记成对应状态。深层入口(kind "deep")只收集 imports、不记体积。 */
async function measureJs(esbuild, entry) {
  const base = { key: entry.key, kind: entry.deep ? "deep" : "js", kib: null, imports: [] };
  const entryPath = resolve(repoRoot, entry.file);
  if (!existsSync(entryPath)) return { ...base, state: "missing" };
  try {
    const result = await buildEntry(esbuild, entryPath);
    const kib = entry.deep ? null : jsGzipKiB(result, entry.file);
    return { ...base, kib, imports: collectPackageImports(result.metafile), eagerInputs: eagerInputPaths(result.metafile, entry.file) };
  } catch (error) {
    return { ...base, state: "error", message: errorMessage(error) };
  }
}

/** CSS 单独度量(JS 打包里 .css 走 empty loader)。 */
function measureCss(entry) {
  const base = { key: entry.key, kind: "css", kib: null, imports: [] };
  const filePath = resolve(repoRoot, entry.file);
  if (!existsSync(filePath)) return { ...base, state: "missing" };
  return { ...base, kib: gzipKiB(readFileSync(filePath)) };
}

function collectViolations(measurements, budgets) {
  const ready = measurements.filter((item) => item.kind !== "css" && !item.state);
  const packages = ready.flatMap((item) =>
    findForbidden({ entry: item.key, imports: item.imports, rules: budgets.forbidden, allow: budgets.allow }),
  );
  const modules = ready.flatMap((item) =>
    findForbiddenModules({ entry: item.key, inputs: item.eagerInputs ?? [], rules: budgets.forbiddenModules }),
  );
  return [...packages, ...modules];
}

/** 通配符导出按目录展开;只保留被禁用规则覆盖的深层入口(如 ./primitives/*),其余(./antd/* 允许 antd)不打包。 */
function deepEntries(exportsMap, budgets) {
  return selectWildcards(exportsMap).flatMap(({ key, target }) => {
    const dir = resolve(repoRoot, target.slice(0, target.lastIndexOf("/")));
    const fileNames = existsSync(dir) ? readdirSync(dir) : [];
    return expandWildcard({ key, target, fileNames }).filter((entry) => hasRulesFor(entry.key, budgets.forbidden));
  });
}

async function measureAll(esbuild, pkg, budgets) {
  const entries = selectEntries(pkg.exports);
  const jsEntries = [...entries.js, ...deepEntries(pkg.exports, budgets)];
  return [
    ...(await Promise.all(jsEntries.map((entry) => measureJs(esbuild, entry)))),
    ...entries.css.map((entry) => measureCss(entry)),
  ];
}

function printText(rows, violations, stale) {
  console.log(formatTable(rows));
  const text = formatViolations(violations);
  if (text) console.log(`\n${text}`);
  if (stale.length > 0) console.log(`\n提示:预算表中存在已无对应 exports 的入口:${stale.join(", ")}`);
}

async function loadEsbuild() {
  try {
    return await import("esbuild");
  } catch (error) {
    throw new Error(`无法加载 esbuild(请先在 gallery 子包安装依赖):${error?.message ?? error}`, { cause: error });
  }
}

async function run() {
  const args = new Set(process.argv.slice(2));
  const esbuild = await loadEsbuild();
  const pkg = readJson(resolve(repoRoot, "package.json"));
  // 体积预算与依赖规则分两个文件存放,运行时合成一份;--update 只回写体积预算。
  let budgets = { ...readJson(rulesPath), ...readJson(budgetsPath) };
  const measurements = await measureAll(esbuild, pkg, budgets);
  if (args.has("--update")) {
    budgets = rebaseline(budgets, measurements);
    const sizes = Object.fromEntries(Object.entries(budgets).filter(([key]) => !RULE_KEYS.includes(key)));
    writeFileSync(budgetsPath, `${JSON.stringify(sizes, null, 2)}\n`);
  }
  // 深层入口不进体积表,只有缺失/构建失败时才出现在表里。
  const rows = measurements.filter((item) => item.kind !== "deep" || item.state).map((item) => buildRow(item, budgets));
  const violations = collectViolations(measurements, budgets);
  const stale = staleBudgetKeys(budgets, measurements);
  const code = exitCodeFor(rows, violations);
  if (args.has("--json")) console.log(JSON.stringify({ rows, violations, stale, exitCode: code }, null, 2));
  else printText(rows, violations, stale);
  return code;
}

run().then(
  (code) => process.exit(code),
  (error) => {
    console.error(`check-bundle 工具错误:${error?.message ?? error}`);
    process.exit(2);
  },
);
