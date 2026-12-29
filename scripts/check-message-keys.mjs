#!/usr/bin/env node
// 文案 key 对齐门禁 CLI(`easyui-check-message-keys`)。
//
// 多语言文案(zh-CN / en)改一边忘一边,上线才发现界面里漏出裸 key 或空白。本脚本把两份文案目录
// 拍平成点分 key 集合比对,只在一边有的 key 一律失败。只比 key,不比译文内容,也不要求任何 eslint 配置。
//
// 用法:
//   easyui-check-message-keys --pair messages/zh-CN.json,messages/en.json
//   easyui-check-message-keys --pair lib/messages.ts#messages:zh-CN,en      # 同一模块,按 locale 取
//   easyui-check-message-keys --pair a.json,b.json --pair c.json,d.json --ignore legal. --ignore "*.draft"
//
// 数据源:
//   · `.json` 直接解析;
//   · `.ts/.mts/.js/.mjs` 模块用 `文件#导出名:locale`:导出是函数就调 `fn(locale)`,是对象就取 `obj[locale]`;
//     没写 `:locale` 时导出本身就是文案对象。`.ts` 依赖 Node 的类型剥离(Node ≥ 22.6,会自动加
//     --experimental-strip-types 重启自己);模块里有无扩展名的相对 import 时请改导出 JSON,或先用 tsx 产出。
// 拍平口径:嵌套对象 -> `a.b.c`;数组按下标 `a.0`;函数、字符串等都算叶子;空对象 / 空数组本身算叶子。
// --ignore:key 前缀,`*` 匹配一段(不含点),`**` 匹配任意;`a.b` 同时忽略 `a.b` 与 `a.b.*`。
// 数据源取到后会先 await(兼容 `(locale) => import(...)` 这类异步加载器)并解开模块的 `.default`;
// 结果必须是非空的普通对象——Promise / Map / 函数 / 数组 / 空对象一律按加载错误处理,不会悄悄比出「一致」。
// 退出码:0 对齐;1 有 key 只在一边;2 参数 / 加载错误。每边最多列 50 行,其余只给条数。
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

/** 每边最多列出的缺失 key 行数。 */
export const MAX_LISTED = 50;
const MODULE_EXTENSION = /\.[cm]?[jt]s$/;
const TS_EXTENSION = /\.[cm]?ts$/;
/** `file#export:locA,locB`:同一模块取两个 locale。右侧只能是 locale 名,不含 `#` / `:` / 路径。 */
const SAME_MODULE_PAIR = /^(.+)#([^:,#]+):([^,#:]+),([A-Za-z0-9_-]+)$/;
const RESTART_ENV = "EASYUI_CHECK_MESSAGE_KEYS_RESTARTED";

// ---------- 纯函数(单测直接用) ----------

function isPlainContainer(value) {
  return value !== null && typeof value === "object";
}

/** 拍平成点分 key 数组(排序、去重)。 */
export function flattenKeys(value, prefix = "") {
  const keys = new Set();
  collectKeys(value, prefix, keys);
  return [...keys].sort();
}

function collectKeys(value, prefix, keys) {
  if (!isPlainContainer(value)) {
    if (prefix) keys.add(prefix);
    return;
  }
  const entries = Array.isArray(value) ? value.map((item, index) => [String(index), item]) : Object.entries(value);
  if (entries.length === 0 && prefix) keys.add(prefix);
  for (const [name, child] of entries) collectKeys(child, prefix ? `${prefix}.${name}` : name, keys);
}

/** 两份 key 集合的差:{ onlyA, onlyB },各自排序。入参可以是数组 / Set。 */
export function diffKeys(a, b) {
  const setA = new Set(a);
  const setB = new Set(b);
  return {
    onlyA: [...setA].filter((key) => !setB.has(key)).sort(),
    onlyB: [...setB].filter((key) => !setA.has(key)).sort(),
  };
}

function ignoreRegExp(pattern) {
  const source = pattern
    .replace(/\.+$/, "")
    .split("**")
    .map((part) => part.split("*").map(escapeRegExp).join("[^.]*"))
    .join(".*");
  return new RegExp(`^${source}(?:\\..*)?$`);
}

function escapeRegExp(text) {
  return text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

/** key 是否命中任一忽略前缀。 */
export function isIgnored(key, patterns) {
  return patterns.some((pattern) => ignoreRegExp(pattern).test(key));
}

/**
 * 解析 `--pair` 的值 -> [左数据源, 右数据源];数据源 = { file, exportName?, locale? }。
 * 抛 Error 时消息就是给用户看的。
 */
export function parsePair(text) {
  const same = SAME_MODULE_PAIR.exec(text);
  if (same) {
    const [, file, exportName, left, right] = same;
    return [
      { file, exportName, locale: left },
      { file, exportName, locale: right },
    ];
  }
  const parts = text.split(",");
  if (parts.length !== 2 || parts.some((part) => part.trim() === "")) {
    throw new Error(`--pair 需要恰好两个数据源,用逗号分隔:${text}`);
  }
  return parts.map((part) => parseSource(part.trim()));
}

function parseSource(text) {
  const hash = text.indexOf("#");
  if (hash < 0) return { file: text };
  const file = text.slice(0, hash);
  const [exportName, ...rest] = text.slice(hash + 1).split(":");
  if (!file || !exportName) throw new Error(`数据源写法应为 文件#导出名[:locale]:${text}`);
  return rest.length > 0 ? { file, exportName, locale: rest.join(":") } : { file, exportName };
}

/** argv -> { pairs, ignore, help };未知参数 / 缺值抛 Error。 */
export function parseArgs(argv) {
  const options = { pairs: [], ignore: [], help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") options.help = true;
    else if (arg === "--pair" || arg === "--ignore") {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} 缺少参数值`);
      index += 1;
      if (arg === "--pair") options.pairs.push(parsePair(value));
      else options.ignore.push(value);
    } else throw new Error(`未知参数:${arg}`);
  }
  return options;
}

/** 数据源的展示名:`messages/en.json` / `lib/messages.ts#messages:en`。 */
export function describeSource(source) {
  if (!source.exportName) return source.file;
  return `${source.file}#${source.exportName}${source.locale ? `:${source.locale}` : ""}`;
}

function listSide({ title, keys }) {
  if (keys.length === 0) return [];
  const lines = [`${title}(${keys.length} 个):`];
  for (const key of keys.slice(0, MAX_LISTED)) lines.push(`  ${key}`);
  if (keys.length > MAX_LISTED) lines.push(`  … 另有 ${keys.length - MAX_LISTED} 个未列出`);
  return lines;
}

/** 一对数据源的差异报告;没有差异返回 []。 */
export function formatDiff({ left, right, diff }) {
  const lines = [
    ...listSide({ title: `只在 ${describeSource(left)} 里有`, keys: diff.onlyA }),
    ...listSide({ title: `只在 ${describeSource(right)} 里有`, keys: diff.onlyB }),
  ];
  return lines;
}

// ---------- IO ----------

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`无法读取 JSON ${file}:${error.message}`);
  }
}

async function pickLocale(exported, source) {
  if (!source.locale) return exported;
  if (typeof exported === "function") return exported(source.locale);
  if (isPlainContainer(exported) && source.locale in exported) return exported[source.locale];
  throw new Error(`${describeSource(source)}:导出既不是函数也没有 "${source.locale}" 这一项`);
}

async function loadModule(file, source) {
  try {
    const module = await import(pathToFileURL(file).href);
    if (!source.exportName) throw new Error("模块数据源必须写 #导出名");
    if (!(source.exportName in module)) throw new Error(`模块没有导出 ${source.exportName}`);
    return await pickLocale(module[source.exportName], source);
  } catch (error) {
    const hint = TS_EXTENSION.test(file) ? "(.ts 需要 Node ≥ 22.6 的类型剥离;模块里有无扩展名的相对 import 时请导出 JSON,或先用 tsx 产出)" : "";
    throw new Error(`无法加载 ${describeSource(source)}:${error.message}${hint}`);
  }
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** `import()` 的模块命名空间,或只有 default 一个键的包装。 */
function isModuleWrapper(value) {
  return Object.prototype.toString.call(value) === "[object Module]" || (isPlainObject(value) && Object.keys(value).join() === "default");
}

/**
 * 校验并归一化一个数据源的取值:await 异步加载器、解开 `.default`,
 * 必须是非空普通对象,否则抛 Error(消息给用户看,CLI 退出码 2)。
 */
export async function toCatalogue(value, source) {
  let catalogue = await value;
  if (isModuleWrapper(catalogue) && "default" in catalogue) catalogue = await catalogue.default;
  const name = describeSource(source);
  if (!isPlainObject(catalogue)) {
    const kind = Array.isArray(catalogue) ? "数组" : catalogue === null ? "null" : typeof catalogue === "object" ? Object.prototype.toString.call(catalogue) : typeof catalogue;
    throw new Error(`${name}:取到的不是文案对象(得到 ${kind});检查导出名 / locale,或异步加载器是否返回了文案`);
  }
  if (Object.keys(catalogue).length === 0) throw new Error(`${name}:文案目录是空的,没有可比对的 key`);
  return catalogue;
}

async function loadRaw(file, source) {
  if (file.endsWith(".json")) {
    const data = readJson(file);
    return source.exportName ? pickLocale(data?.[source.exportName], source) : data;
  }
  if (!MODULE_EXTENSION.test(file)) throw new Error(`不支持的数据源类型:${source.file}(支持 .json / .js / .mjs / .ts)`);
  return loadModule(file, source);
}

/** 读出一个数据源的文案对象。 */
export async function loadSource(source, cwd = process.cwd()) {
  const file = path.resolve(cwd, source.file);
  return toCatalogue(await loadRaw(file, source), source);
}

/**
 * Node 不能原生跑 .ts 时(22.6~22.17 默认关),带 --experimental-strip-types 重启自己一次。
 * 返回 undefined 表示继续在当前进程跑;返回数字是子进程退出码。
 */
function needsTypeStripping(argv) {
  const needsTs = argv.some((arg) => /\.[cm]?ts[#:,]|\.[cm]?ts$/.test(arg));
  return needsTs && !process.features.typescript && !process.env[RESTART_ENV];
}

function assertNodeCanStripTypes() {
  const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 6)) {
    throw new Error(`Node ${process.versions.node} 不能直接读 .ts 文案;请升级到 ≥ 22.6,或把文案导出成 JSON`);
  }
}

function reportRestartFailure(result) {
  if (result.error) console.error(`无法用 --experimental-strip-types 重启:${result.error.message}`);
  else if (result.status === null) console.error(`重启的子进程被信号终止:${result.signal ?? "未知"}`);
}

function restartWithTypeStripping(argv) {
  if (!needsTypeStripping(argv)) return undefined;
  assertNodeCanStripTypes();
  const result = spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", process.argv[1], ...argv],
    { stdio: "inherit", env: { ...process.env, [RESTART_ENV]: "1" } },
  );
  reportRestartFailure(result);
  return result.status ?? 2;
}

const HELP = `用法:easyui-check-message-keys --pair <左>,<右> [--pair …] [--ignore <key 前缀>]…
  <左>/<右> = 文件.json | 文件.ts#导出名[:locale];同一模块取两个 locale 写成 文件.ts#导出名:zh-CN,en
`;

/** 比对所有 pair;返回 { lines, failed }。 */
export async function checkPairs({ pairs, ignore }, cwd = process.cwd()) {
  const lines = [];
  let failed = false;
  for (const [left, right] of pairs) {
    const [dataLeft, dataRight] = await Promise.all([loadSource(left, cwd), loadSource(right, cwd)]);
    const keep = (key) => !isIgnored(key, ignore);
    const diff = diffKeys(flattenKeys(dataLeft).filter(keep), flattenKeys(dataRight).filter(keep));
    const report = formatDiff({ left, right, diff });
    if (report.length > 0) failed = true;
    lines.push(...report);
  }
  return { lines, failed };
}

/** CLI 主流程,返回退出码。 */
export async function main(argv) {
  const options = parseArgs(argv);
  if (options.help || options.pairs.length === 0) {
    console.log(HELP);
    return options.help ? 0 : 2;
  }
  const restarted = restartWithTypeStripping(argv);
  if (restarted !== undefined) return restarted;
  const { lines, failed } = await checkPairs(options);
  if (failed) {
    console.error(`文案 key 不对齐:\n${lines.join("\n")}`);
    return 1;
  }
  console.log(`文案 key 对齐(${options.pairs.length} 组)。`);
  return 0;
}

function isEntrypoint() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isEntrypoint()) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
