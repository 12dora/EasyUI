// 把 import 说明符解析成项目里的源文件路径 —— 自动识别 Field 包装组件时「跨文件」那一步。
//
// 只解析**项目内**能确定的两类:
//   · 相对路径(`./money-field`、`../fields`、带 `.js` 扩展名指向 `.ts(x)` 的 ESM 写法);
//   · 最近的 tsconfig.json / jsconfig.json 里 `compilerOptions.paths` 声明的别名(`@/components/*`)。
// 其余(node_modules 里的包、没有声明的别名)解析不了就返回 null,调用方当「不是字段组件」处理 ——
// 这类包装请在导入语句前写 `/** @easyui-field */`。
import fs from "node:fs";
import path from "node:path";

const EXTENSIONS = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".mts", ".cjs", ".cts"];
const CONFIG_NAMES = ["tsconfig.json", "jsconfig.json"];
const JS_TO_TS = { ".js": [".tsx", ".ts"], ".jsx": [".tsx"], ".mjs": [".mts"], ".cjs": [".cts"] };

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/** 一个无扩展名 / 带扩展名的基路径 -> 真实文件(或目录下的 index)。 */
function resolveFile(base) {
  if (isFile(base)) return base;
  const ext = path.extname(base);
  const swapped = JS_TO_TS[ext]?.map((next) => base.slice(0, -ext.length) + next) ?? [];
  const candidates = [...swapped, ...EXTENSIONS.map((suffix) => base + suffix), ...EXTENSIONS.map((suffix) => path.join(base, `index${suffix}`))];
  return candidates.find(isFile) ?? null;
}

/** tsconfig 允许注释与尾逗号:先按严格 JSON 读,失败再去掉注释与 `,}` / `,]` 重试;仍失败当没有。 */
function readJsonc(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
    return JSON.parse(text);
  } catch {
    if (text === undefined) return null;
  }
  try {
    return JSON.parse(text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1"));
  } catch {
    return null;
  }
}

const aliasCache = new Map();
const MAX_EXTENDS_DEPTH = 5;

/** `extends` 的目标 -> 配置文件路径:只跟相对 / 绝对路径(包里的预设不读),缺 `.json` 时补上。 */
function extendsTargets(configFile, extended) {
  const list = Array.isArray(extended) ? extended : [extended];
  return list
    .filter((item) => typeof item === "string" && (item.startsWith(".") || path.isAbsolute(item)))
    .map((item) => path.resolve(path.dirname(configFile), item))
    .map((file) => (isFile(file) ? file : `${file}.json`));
}

/** 沿 `extends` 链合并出 { baseUrl, paths, pathsDir }:子配置覆盖父配置;`paths` 相对 baseUrl,没有 baseUrl 则相对声明它的那份配置所在目录。 */
function mergedOptions(configFile, depth) {
  const config = readJsonc(configFile);
  const state = { baseUrl: undefined, paths: undefined, pathsDir: undefined };
  if (!config || depth > MAX_EXTENDS_DEPTH) return state;
  for (const parent of extendsTargets(configFile, config.extends)) Object.assign(state, definedOnly(mergedOptions(parent, depth + 1)));
  const options = config.compilerOptions ?? {};
  const dir = path.dirname(configFile);
  if (typeof options.baseUrl === "string") state.baseUrl = path.resolve(dir, options.baseUrl);
  if (options.paths && typeof options.paths === "object") {
    state.paths = options.paths;
    state.pathsDir = dir;
  }
  return state;
}

function definedOnly(state) {
  return Object.fromEntries(Object.entries(state).filter(([, value]) => value !== undefined));
}

/** 离 `dir` 最近的 tsconfig / jsconfig 的别名表:{ root, entries: [{ prefix, suffix, targets }] };没有返回 null。 */
function aliasesFor(dir) {
  if (aliasCache.has(dir)) return aliasCache.get(dir);
  let found = null;
  for (const name of CONFIG_NAMES) {
    const file = path.join(dir, name);
    if (isFile(file)) {
      found = parseAliases(mergedOptions(file, 0), dir);
      break;
    }
  }
  const parent = path.dirname(dir);
  const result = found ?? (parent === dir ? null : aliasesFor(parent));
  aliasCache.set(dir, result);
  return result;
}

function parseAliases(state, configDir) {
  if (!state.paths) return { root: configDir, entries: [] };
  const root = state.baseUrl ?? state.pathsDir ?? configDir;
  const entries = Object.entries(state.paths).map(([pattern, targets]) => {
    const star = pattern.indexOf("*");
    const prefix = star < 0 ? pattern : pattern.slice(0, star);
    const suffix = star < 0 ? "" : pattern.slice(star + 1);
    return { exact: star < 0, prefix, suffix, targets: Array.isArray(targets) ? targets : [] };
  });
  return { root, entries };
}

function matchAlias(entry, source) {
  if (entry.exact) return source === entry.prefix ? "" : null;
  if (!source.startsWith(entry.prefix) || !source.endsWith(entry.suffix)) return null;
  return source.slice(entry.prefix.length, source.length - entry.suffix.length);
}

function resolveAlias(fromFile, source) {
  const aliases = aliasesFor(path.dirname(fromFile));
  if (!aliases) return null;
  for (const entry of aliases.entries) {
    const rest = matchAlias(entry, source);
    if (rest === null) continue;
    for (const target of entry.targets) {
      const resolved = resolveFile(path.resolve(aliases.root, target.replace("*", rest)));
      if (resolved) return resolved;
    }
  }
  return null;
}

/** `fromFile` 里的 import 说明符 -> 项目内源文件的绝对路径;解析不了返回 null。 */
export function resolveModuleFile(fromFile, source) {
  if (!path.isAbsolute(fromFile)) return null;
  if (source.startsWith(".")) return resolveFile(path.resolve(path.dirname(fromFile), source));
  return resolveAlias(fromFile, source);
}
