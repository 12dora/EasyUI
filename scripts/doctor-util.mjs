// easyui-doctor 的共用小工具:检查结果构造、路径、文本读取、注释剥离、轻量解析。
// 纯函数,不碰真实文件系统;文件系统由调用方注入(见 doctor-core.mjs 的 FsLike)。
import path from "node:path";

export const PACKAGE_NAME = "@easy-enterprise/ui";

/** 目录遍历时整体跳过的目录名(依赖、构建产物、测试产物)。 */
export const SKIP_DIRS = new Set(["node_modules", ".next", ".next-demo", ".git", "vendor", "dist", "build", "coverage", "test-results", "playwright-report"]);
const MAX_WALK_DEPTH = 6;
/** 扫源码用的深度:Next 路由目录(`app/[locale]/(shell)/…/[id]/results/page.tsx`)可以很深。 */
const MAX_SOURCE_DEPTH = 32;

/**
 * 构造一条检查结果;`file` 是相对 frontend 根的 POSIX 路径。
 * 可选 `line`(1 起的行号)与 `replacement`(建议的替换写法)只在给出时才出现,保持既有 JSON 形状不变。
 */
export function item({ id, status, file = "", detail, fix = "", line, replacement }) {
  const base = { id, status, file, detail, fix };
  if (line !== undefined) base.line = line;
  if (replacement) base.replacement = replacement;
  return base;
}

export function passed(id, file, detail) {
  return item({ id, status: "pass", file, detail });
}

export function skipped(id, file, detail) {
  return item({ id, status: "skip", file, detail });
}

export function failed(id, file, detail, fix) {
  return item({ id, status: "fail", file, detail, fix });
}

/** `extra` 可带 `line` / `replacement`(见 item)。 */
export function warned(id, file, detail, fix, extra = {}) {
  return item({ id, status: "warn", file, detail, fix, ...extra });
}

/** POSIX 拼接并归一化(`apps/web` + `../../vendor/x` → `vendor/x`)。 */
export function joinPath(...parts) {
  return path.posix.join(...parts);
}

/** 读文本,统一换行;缺文件返回 null。 */
export function readText(fs, rel) {
  const text = fs.readFile(rel);
  return text === null || text === undefined ? null : text.replace(/\r\n?/g, "\n");
}

/** 读并解析 JSON 对象;缺文件 / 非法 JSON / 非对象都返回 null。 */
export function readJson(fs, rel) {
  const text = readText(fs, rel);
  if (text === null) return null;
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** package.json 里 `@easy-enterprise/ui` 的声明值;没声明返回 null。 */
export function dependencyOf(json) {
  if (!json) return null;
  for (const group of ["dependencies", "devDependencies", "optionalDependencies"]) {
    const value = json[group]?.[PACKAGE_NAME];
    if (typeof value === "string") return value;
  }
  return null;
}

/** 按候选顺序取第一个存在的文件,返回 { file, text };都没有返回 null。 */
export function firstExisting(fs, candidates) {
  for (const file of candidates) {
    const text = readText(fs, file);
    if (text !== null) return { file, text };
  }
  return null;
}

// ---------- 注释剥离(保留换行,行号不漂移) ----------

const BLANK = (match) => match.replace(/[^\n]/g, "");
const JS_TOKEN = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;

/** 剥掉 JS / TS 的块注释与行注释,字符串字面量原样保留。 */
export function stripJsComments(text) {
  return text.replace(JS_TOKEN, (match, quoted) => (quoted === undefined ? BLANK(match) : quoted));
}

/** 剥掉 CSS 块注释。 */
export function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, BLANK);
}

/** 剥掉整行 `#` 注释(Dockerfile / YAML);YAML 再用 `trailing` 剥行尾 ` # …`。 */
export function stripHashComments(text, { trailing = false } = {}) {
  const lines = text.split("\n").map((line) => (/^\s*#/.test(line) ? "" : line));
  return (trailing ? lines.map((line) => line.replace(/\s#.*$/, "")) : lines).join("\n");
}

// ---------- 轻量解析 ----------

function unquote(raw) {
  return raw.trim().replace(/^["']|["']$/g, "");
}

function flowItems(lines, start) {
  const flow = lines.slice(start).join("\n");
  const close = flow.indexOf("]");
  return flow.slice(flow.indexOf("[") + 1, close < 0 ? undefined : close).split(",").map(unquote).filter(Boolean);
}

/** YAML 顶层键的字符串列表(块序列,项可缩进或与键同列;或 `[a, b]` 流式);键不存在返回 null。 */
export function yamlList(text, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (start < 0) return null;
  if ((lines[start] ?? "").slice(key.length + 1).trim().startsWith("[")) return flowItems(lines, start);
  const items = [];
  for (const line of lines.slice(start + 1)) {
    // 序列项可以缩进,也可以和键同列(`packages:\n- "frontend"`)。
    const entry = /^\s*-\s*(.+)$/.exec(line);
    if (entry?.[1]) items.push(unquote(entry[1]));
    else if (/^\S/.test(line)) break;
  }
  return items;
}

/** 从 `[` 起配平方括号(字符串字面量整体跳过),返回方括号内部文本;配不平返回 null。 */
function balancedArray(text, from) {
  const token = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[[\]]/g;
  token.lastIndex = from;
  let depth = 0;
  for (let match = token.exec(text); match; match = token.exec(text)) {
    if (match[0] === "[") depth += 1;
    else if (match[0] === "]") {
      depth -= 1;
      if (depth === 0) return text.slice(from + 1, match.index);
    }
  }
  return null;
}

/** JS / TS 对象字面量里 `key: [ … ]` 的内部文本(已剥注释的源码);没有该键返回 null。 */
export function arrayValue(code, key) {
  const match = new RegExp(`\\b${key}\\s*:\\s*\\[`).exec(code);
  if (!match) return null;
  return balancedArray(code, match.index + match[0].length - 1);
}

/** 数组内部文本里是否有这个字符串字面量。 */
export function hasStringLiteral(inner, value) {
  const escaped = value.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return new RegExp(`["'\`]${escaped}["'\`]`).test(inner ?? "");
}

/** 字符偏移 → 1 起的行号。 */
export function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// ---------- 目录遍历 ----------

/**
 * 递归列出 dir 下的文件(相对 frontend 根的 POSIX 路径)。fs.list 里目录名以 `/` 结尾;
 * 依赖 / 构建产物目录和调用方 `exclude` 的目录名整体跳过,深度有限,避免在大仓库里刷屏。
 */
export function walkFiles(fs, dir, exclude = []) {
  return walk({ fs, dir, skip: new Set([...SKIP_DIRS, ...exclude]), depth: 0, maxDepth: MAX_WALK_DEPTH });
}

/** 同 walkFiles(跳过的目录一致),但深度放到 32 层:用于扫源码(codemod / doctor --suggest),配置发现仍用 walkFiles。 */
export function walkSourceFiles(fs, dir, exclude = []) {
  return walk({ fs, dir, skip: new Set([...SKIP_DIRS, ...exclude]), depth: 0, maxDepth: MAX_SOURCE_DEPTH });
}

function walk({ fs, dir, skip, depth, maxDepth }) {
  const files = [];
  for (const name of fs.list(dir)) {
    if (!name.endsWith("/")) files.push(joinPath(dir, name));
    else if (depth < maxDepth && !skip.has(name.slice(0, -1))) {
      files.push(...walk({ fs, dir: joinPath(dir, name.slice(0, -1)), skip, depth: depth + 1, maxDepth }));
    }
  }
  return files;
}

/** 目录下的文件名(不含子目录)。 */
export function listFileNames(fs, dir) {
  return fs.list(dir).filter((name) => !name.endsWith("/"));
}

/** 目录下的子目录名(不含结尾 `/`)。 */
export function listDirNames(fs, dir) {
  return fs.list(dir).filter((name) => name.endsWith("/")).map((name) => name.slice(0, -1));
}
