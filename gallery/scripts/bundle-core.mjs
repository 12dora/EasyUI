// 体积预算 + 禁用依赖门禁的纯逻辑(不碰 esbuild/文件系统,便于单测)。
// 入口脚本 check-bundle.mjs 负责打包与读写文件,这里只做:入口筛选、gzip 计量、
// 预算比较、禁用依赖匹配、预算重基线与报表格式化。
import { gzipSync } from "node:zlib";

/** 预算重基线的放大系数:实测 x 1.15 后向上取整。 */
export const HEADROOM = 1.15;

const JS_TARGET = /\.(ts|tsx)$/;
const CSS_TARGET = /\.css$/;

/** 从 package.json#exports 取出被度量的入口:JS 入口(.ts/.tsx)与 CSS 入口,通配符一律跳过。 */
export function selectEntries(exportsMap) {
  const js = [];
  const css = [];
  for (const [key, target] of Object.entries(exportsMap ?? {})) {
    if (typeof target !== "string" || key.includes("*")) continue;
    if (JS_TARGET.test(target)) js.push({ key, file: target });
    else if (CSS_TARGET.test(target)) css.push({ key, file: target });
  }
  return { js, css };
}

/** package.json#exports 中指向 .ts/.tsx 的通配符导出,供展开成深层入口。 */
export function selectWildcards(exportsMap) {
  return Object.entries(exportsMap ?? {})
    .filter(([key, target]) => typeof target === "string" && key.includes("*") && JS_TARGET.test(target))
    .map(([key, target]) => ({ key, target }));
}

/** zlib level 9 的 gzip 体积,单位 KiB。 */
export function gzipKiB(content) {
  return gzipSync(content, { level: 9 }).length / 1024;
}

/** 单个入口的状态:通过 / 超预算 / 缺预算。 */
export function budgetStatus(measured, budget) {
  if (typeof budget !== "number") return "no-budget";
  return measured > budget ? "over" : "ok";
}

const STATUS_NOTE = {
  "no-budget": "新入口缺少体积预算",
  missing: "入口文件不存在",
};

/**
 * 把度量结果与预算合并成报表行。
 * measurement: { key, kind: "js"|"css"|"deep", kib: number|null, state?: "missing"|"error", message? }
 */
export function buildRow(measurement, budgets) {
  const table = measurement.kind === "css" ? budgets.cssGzipKiB : budgets.gzipKiB;
  const budget = table?.[measurement.key];
  const base = {
    entry: measurement.key,
    kind: measurement.kind,
    kib: measurement.kib ?? null,
    budget: typeof budget === "number" ? budget : null,
  };
  if (measurement.state) {
    return { ...base, status: measurement.state, note: measurement.message ?? STATUS_NOTE[measurement.state] ?? "" };
  }
  const status = budgetStatus(measurement.kib, budget);
  return { ...base, status, note: STATUS_NOTE[status] ?? "" };
}

/** 预算表里登记了、但 exports 里已不存在的入口(只提示,不算失败)。 */
export function staleBudgetKeys(budgets, measurements) {
  const seen = new Set(measurements.map((item) => `${item.kind}:${item.key}`));
  const stale = [];
  for (const key of Object.keys(budgets.gzipKiB ?? {})) {
    if (!seen.has(`js:${key}`)) stale.push(key);
  }
  for (const key of Object.keys(budgets.cssGzipKiB ?? {})) {
    if (!seen.has(`css:${key}`)) stale.push(key);
  }
  return stale;
}

/** 取包名:scoped 取两段,其余取首段;pnpm 路径取最后一个 node_modules/ 之后的部分。 */
export function packageNameOf(spec) {
  const marker = "node_modules/";
  const at = spec.lastIndexOf(marker);
  const rest = at >= 0 ? spec.slice(at + marker.length) : spec;
  const parts = rest.split("/");
  return rest.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

/** 是否为包引用(排除相对/绝对路径;带 node_modules/ 的构建内路径视为包)。 */
function isPackageSpec(spec) {
  if (spec.includes("node_modules/")) return true;
  return !(spec.startsWith(".") || spec.startsWith("/"));
}

/** 模式匹配:`@scope/*` 匹配整个 scope,其余按包名全等(子路径归到同一包)。 */
export function matchesPattern(spec, pattern) {
  if (!isPackageSpec(spec)) return false;
  const name = packageNameOf(spec);
  if (pattern.endsWith("/*")) return name.startsWith(pattern.slice(0, -1));
  return name === pattern;
}

/**
 * 从 esbuild metafile 取出所有包级引用:外部 import(含 external 路径)与被打进包里的 node_modules 输入。
 * 返回 [{ spec, importer }],importer 便于定位是谁引入的。
 */
export function collectPackageImports(metafile) {
  const inputs = Object.entries(metafile?.inputs ?? {});
  // 只看 inputs:每个 external import 都挂在发起引入的源文件下,importer 才能精确到文件;
  // outputs 里的 external 只是同一批引用的汇总(没有来源文件),再算一遍会让 importer 豁免失效。
  return inputs.flatMap(([file, input]) => importsOfInput(file, input));
}

/** 单个输入文件:自身若在 node_modules 内(已被打进包)记一条,再加上它的 external import。 */
function importsOfInput(file, input) {
  const own = file.includes("node_modules/") ? [{ spec: file, importer: "(已打入包内)" }] : [];
  return [...own, ...externalImports(input, file)];
}

function externalImports(node, importer) {
  return (node.imports ?? []).filter((item) => item.external).map((item) => ({ spec: item.path, importer }));
}

/** 规则/豁免里的入口模式:`./primitives/*` 匹配其下所有深层入口,其余全等。 */
export function entryMatches(pattern, entry) {
  if (pattern.endsWith("/*")) return entry.startsWith(pattern.slice(0, -1));
  return pattern === entry;
}

const toPosix = (path) => path.replaceAll("\\", "/");
/** 入口路径比较:统一斜杠并去掉开头的 `./`。 */
const samePath = (a, b) => toPosix(a).replace(/^\.\//, "") === toPosix(b).replace(/^\.\//, "");

/** 该入口的豁免项(来自 budgets.allow,数据驱动):{ pkg, importer?, reason };缺 importer 表示该入口内任意来源。 */
function allowedItems(allow, entry) {
  const list = allow?.[entry];
  return Array.isArray(list) ? list : [];
}

/** 豁免按 importer 作用域生效:包名要命中,且(若声明了 importer)直接引入者必须就是它;经其它文件进来的照样违规。 */
function isAllowed(item, allowList) {
  return allowList.some(
    (rule) => matchesPattern(item.spec, rule.pkg) && (rule.importer === undefined || toPosix(item.importer) === toPosix(rule.importer)),
  );
}

/** 该入口是否被任一禁用规则覆盖(未覆盖的深层入口不必打包检查)。 */
export function hasRulesFor(entry, rules) {
  return (rules ?? []).some((rule) => rule.entries.some((pattern) => entryMatches(pattern, entry)));
}

/**
 * 禁用依赖检查:对入口 entry,按 rules 与 allow 找出违规引用。
 * 违规 = 命中规则 packages 且未被该入口 allow 豁免(含 importer 作用域);同包同来源只报一次。
 * importer 是 metafile 里该包的直接引入文件,据此定位经哪条路径牵连进来。
 */
export function findForbidden({ entry, imports, rules, allow }) {
  const allowList = allowedItems(allow, entry);
  const applicable = (rules ?? []).filter((rule) => rule.entries.some((pattern) => entryMatches(pattern, entry)));
  const all = applicable.flatMap((rule) => ruleViolations({ entry, imports, rule, allowList }));
  const seen = new Set();
  return all.filter((item) => {
    const id = `${item.pkg}|${item.importer}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** 单条规则在某入口上的违规(未去重)。 */
function ruleViolations({ entry, imports, rule, allowList }) {
  return imports
    .filter((item) => rule.packages.some((pattern) => matchesPattern(item.spec, pattern)))
    .filter((item) => !isAllowed(item, allowList))
    .map((item) => ({ entry, pkg: packageNameOf(item.spec), importer: item.importer, reason: rule.reason ?? "" }));
}

/**
 * 首屏输出 chunk 键:入口 chunk 加它静态 import 的共享 chunk;`import()` 才加载的 chunk 不计。
 * 与 gzip 首屏体积同一套遍历(只跟 `kind === "import-statement"` 的边)。
 */
export function eagerOutputKeys(outputs = {}, entryPoint) {
  // 开了代码分割时 `import()` 出来的 chunk 也带 entryPoint:给了入口路径就按它认,不取第一个带 entryPoint 的输出。
  const keys = Object.keys(outputs);
  const entryKey = (entryPoint ? keys.find((key) => samePath(outputs[key].entryPoint ?? "", entryPoint)) : undefined) ?? keys.find((key) => outputs[key].entryPoint);
  const eager = new Set();
  visitEager(outputs, entryKey, eager);
  return eager;
}

function visitEager(outputs, key, eager) {
  if (!key || eager.has(key) || !outputs[key]) return;
  eager.add(key);
  for (const dep of outputs[key].imports ?? []) {
    if (dep.kind === "import-statement") visitEager(outputs, dep.path, eager);
  }
}

/** 首屏图里的源文件路径(POSIX,来自 eager chunk 的 `inputs`)。 */
export function eagerInputPaths(metafile, entryPoint) {
  const outputs = metafile?.outputs ?? {};
  const paths = [];
  for (const key of eagerOutputKeys(outputs, entryPoint)) {
    for (const input of Object.keys(outputs[key].inputs ?? {})) paths.push(toPosix(input));
  }
  return paths;
}

/**
 * 路径是否命中 forbiddenModules 前缀:
 * 以 `/` 结尾当目录(其下任意文件);否则只认该文件或其子路径,不误伤同前缀名(decode vs decoder)。
 */
export function modulePrefixHit(input, prefix) {
  const path = toPosix(input);
  const at = path.indexOf(prefix);
  if (at < 0) return false;
  if (prefix.endsWith("/")) return true;
  const after = path.slice(at + prefix.length);
  return after === "" || after.startsWith("/") || after.startsWith(".");
}

const MODULE_REASON = "不得出现在该入口的首屏静态图(只计 import-statement;动态 import() 的 chunk 不计)";

/**
 * 首屏源码路径检查:入口 entry 的 eager 输入是否命中 budgets.forbiddenModules[entry] 前缀。
 * 以 `!` 开头的项是例外(白名单):命中禁用前缀但同时命中某个例外前缀的路径放行,
 * 用来表达「除 A、B 外整个目录都不得进首屏」,目录里新增文件自动受限。
 * 返回 [{ entry, kind: "module", module, pkg, importer, reason }];同路径只报一次。
 */
export function findForbiddenModules({ entry, inputs, rules }) {
  const listed = rules?.[entry];
  if (!Array.isArray(listed) || listed.length === 0) return [];
  const prefixes = listed.filter((prefix) => !prefix.startsWith("!"));
  const excepts = listed.filter((prefix) => prefix.startsWith("!")).map((prefix) => prefix.slice(1));
  const seen = new Set();
  const hits = [];
  for (const input of inputs ?? []) {
    const path = toPosix(input);
    if (!prefixes.some((prefix) => modulePrefixHit(path, prefix)) || excepts.some((prefix) => modulePrefixHit(path, prefix)) || seen.has(path)) continue;
    seen.add(path);
    hits.push({ entry, kind: "module", module: path, pkg: path, importer: "eager", reason: MODULE_REASON });
  }
  return hits;
}

/**
 * 通配符导出(如 `./primitives/*` -> `./src/primitives/*.tsx`)展开为深层入口。
 * fileNames 是该目录下的文件名;测试文件与 .d.ts 不是入口。深层入口只做禁用依赖检查、不查体积。
 */
export function expandWildcard({ key, target, fileNames }) {
  const slash = target.lastIndexOf("/");
  const dir = target.slice(0, slash);
  const suffix = target.slice(slash + 1).replace("*", "");
  return fileNames
    .filter((name) => name.endsWith(suffix) && !name.includes(".test.") && !name.endsWith(".d.ts"))
    .sort()
    .map((name) => {
      const base = name.slice(0, name.length - suffix.length);
      return { key: key.replace("*", base), file: `${dir}/${name}`, deep: true };
    });
}

/** 重基线:对已测得的入口把预算写成 ceil(实测 x 1.15),其余保持不变,注释/allow/forbidden 原样保留。 */
export function rebaseline(budgets, measurements) {
  const next = { ...budgets, gzipKiB: { ...budgets.gzipKiB }, cssGzipKiB: { ...budgets.cssGzipKiB } };
  for (const item of measurements) {
    if (item.kind === "deep" || item.state || typeof item.kib !== "number") continue;
    const table = item.kind === "css" ? next.cssGzipKiB : next.gzipKiB;
    table[item.key] = Math.max(1, Math.ceil(item.kib * HEADROOM));
  }
  return next;
}

const STATUS_LABEL = {
  ok: "通过",
  over: "超预算",
  "no-budget": "缺预算",
  missing: "入口缺失",
  error: "构建失败",
};

function pad(text, width) {
  return String(text).padEnd(width, " ");
}

/** 紧凑表格:入口 / gzip KiB / 预算 / 状态(附带备注)。 */
export function formatTable(rows) {
  const lines = [[pad("入口", 30), pad("gzip KiB", 10), pad("预算", 8), "状态"].join("  ")];
  for (const row of rows) {
    const size = row.kib === null ? "-" : row.kib.toFixed(1);
    const budget = row.budget === null ? "-" : String(row.budget);
    const label = STATUS_LABEL[row.status] ?? row.status;
    const note = row.status === "ok" || !row.note ? "" : `  ${row.note}`;
    lines.push([pad(row.entry, 30), pad(size, 10), pad(budget, 8), `${label}${note}`].join("  "));
  }
  return lines.join("\n");
}

function formatDepViolations(items) {
  if (items.length === 0) return [];
  return [
    "禁用依赖违规:",
    ...items.map((item) => `  ${item.entry}  引入 ${item.pkg}  <- ${item.importer}${item.reason ? `  (${item.reason})` : ""}`),
  ];
}

function formatModuleViolations(items) {
  if (items.length === 0) return [];
  return [
    "首屏模块违规:",
    ...items.map((item) => `  ${item.entry}  牵连 ${item.module}${item.reason ? `  (${item.reason})` : ""}`),
  ];
}

/** 禁用依赖 / 首屏模块违规清单(无违规返回空串)。 */
export function formatViolations(violations) {
  if (violations.length === 0) return "";
  const deps = violations.filter((item) => item.kind !== "module");
  const modules = violations.filter((item) => item.kind === "module");
  return [...formatDepViolations(deps), ...formatModuleViolations(modules)].join("\n");
}

/** 退出码:0 通过;1 超预算/缺预算/入口缺失/构建失败/禁用依赖/首屏模块。工具自身出错由 CLI 返回 2。 */
export function exitCodeFor(rows, violations) {
  const failed = rows.some((row) => row.status !== "ok");
  return failed || violations.length > 0 ? 1 : 0;
}
