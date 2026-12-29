// easy-ui/no-unknown-class 的「存在的类」登记表:从 EasyUI 随包的全部 css(src/**/*.css)以及宿主指定的 css 里读,
// 所以新增 / 重命名一个 `ui-*` / `eui-*` 类或 `@theme` 颜色,门禁自动跟上,不用同步第二份清单。
//
// 读到的东西:
//   classes    —— 选择器里出现的类名(`.ui-stack-sm` -> `ui-stack-sm`)
//   utilities  —— `@utility` 自定义工具类名(`foo-*` 形式的存前缀)
//   colors     —— `@theme` 块里的 `--color-*`(`--color-paper-deep` -> `paper-deep`)
//   textSizes  —— `@theme` 块里的 `--text-*`(不含 `--line-height` 配对项)
//   names      —— `@theme` 块里的 `--font-*` / `--text-*` 展开成工具类名(`font-display`、`text-caption`)
//   resetsPalette —— `--color-*: initial`:默认色板被关掉
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LIBRARY_SRC = fileURLToPath(new URL("../../src", import.meta.url));

/** 递归列出目录下的 css 文件(跳过 node_modules / 隐藏目录),结果按路径排序。 */
export function listCssFiles(dir) {
  if (!existsSync(dir)) return [];
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listCssFiles(full));
    else if (entry.name.endsWith(".css")) found.push(full);
  }
  return found.sort();
}

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** 从 `{` 起配平花括号,返回块内文本;不配平则返回到末尾。 */
function blockBody(css, open) {
  let depth = 0;
  for (let index = open; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, index);
    }
  }
  return css.slice(open + 1);
}

/** 所有 `@theme ... { ... }` 块的内文。 */
function themeBlocks(css) {
  const blocks = [];
  for (const match of css.matchAll(/@theme\b[^{;]*\{/g)) blocks.push(blockBody(css, match.index + match[0].length - 1));
  return blocks;
}

function addAll(target, values) {
  for (const value of values) target.add(value);
}

function scanThemeBlock(body, into) {
  for (const match of body.matchAll(/--([a-z]+)-([\w-]+)\s*:/g)) {
    const [, namespace, name] = match;
    if (name.includes("--")) continue;
    if (namespace === "color") into.colors.add(name);
    if (namespace === "text") {
      into.textSizes.add(name);
      into.names.add(`text-${name}`);
    }
    if (namespace === "font") into.names.add(`font-${name}`);
  }
  if (/--color-\*\s*:\s*initial/.test(body)) into.resetsPalette = true;
}

function emptyRegistry() {
  return { classes: new Set(), utilities: new Set(), colors: new Set(), textSizes: new Set(), names: new Set(), resetsPalette: false };
}

/** 一份 css 文本 -> 登记表(可与别的合并)。 */
export function scanCss(text, into = emptyRegistry()) {
  const css = stripComments(text);
  // 选择器里的类名;先去掉字符串与 url(),免得 `"a.css"` 之类被当成类。
  const selectors = css.replace(/"[^"]*"|'[^']*'|url\([^)]*\)/g, "");
  for (const match of selectors.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) into.classes.add(match[1]);
  for (const match of css.matchAll(/@utility\s+([\w*-]+)/g)) into.utilities.add(match[1]);
  for (const body of themeBlocks(css)) scanThemeBlock(body, into);
  return into;
}

/** 读若干 css 文件并合并;读不到的文件直接忽略(由调用方决定是否报错)。 */
export function scanFiles(files, into = emptyRegistry()) {
  for (const file of files) if (existsSync(file)) scanCss(readFileSync(file, "utf8"), into);
  return into;
}

let library;

function loadLibrary() {
  if (!library) {
    const files = listCssFiles(LIBRARY_SRC);
    library = { files, registry: scanFiles(files) };
  }
  return library;
}

/** EasyUI 随包 css 的登记表(进程内缓存,只读)。 */
export const libraryRegistry = () => loadLibrary().registry;

/** 随包 css 文件清单(测试用:核对「新增 css 文件自动被读到」)。 */
export const libraryCssFiles = () => loadLibrary().files;

const cache = new Map();

/** 把 `known` 里的名字 / `foo-*` 前缀写法拆成精确集与前缀表。 */
function splitKnown(known) {
  const exact = new Set();
  const prefixes = [];
  for (const name of known) {
    if (name.endsWith("*")) prefixes.push(name.slice(0, -1));
    else exact.add(name);
  }
  return { exact, prefixes };
}

/**
 * 规则实际使用的登记表 = 随包 css + 选项 `css`(宿主 css,相对 cwd)+ 选项 `colors` / `known`。
 * 同一组选项只算一次。
 */
export function buildRegistry(options, cwd) {
  const { css = [], colors = [], known = [] } = options ?? {};
  const key = JSON.stringify([css, colors, known, cwd]);
  const hit = cache.get(key);
  if (hit) return hit;
  const base = libraryRegistry();
  const merged = emptyRegistry();
  for (const field of ["classes", "utilities", "colors", "textSizes", "names"]) addAll(merged[field], base[field]);
  merged.resetsPalette = base.resetsPalette;
  scanFiles(css.map((file) => path.resolve(cwd, file)), merged);
  addAll(merged.colors, colors);
  merged.known = splitKnown(known);
  merged.libraryClasses = new Set([...merged.classes].filter((name) => /^e?ui-/.test(name)));
  cache.set(key, merged);
  return merged;
}

/** 选项 `css` 里解析后不存在的文件(拼错路径、cwd 不对):没读到就没有登记,必须让用户知道。 */
export function missingCssFiles(options, cwd) {
  return (options?.css ?? []).map((file) => path.resolve(cwd, file)).filter((file) => !existsSync(file));
}

/** 名字是否被登记为已知类名(css 里的类、@utility、known 选项)。 */
export function isRegisteredClass(registry, name) {
  if (registry.classes.has(name) || registry.known.exact.has(name) || registry.names.has(name)) return true;
  const prefixed = (prefix) => name.startsWith(prefix);
  return [...registry.utilities].some((utility) => (utility.endsWith("*") ? prefixed(utility.slice(0, -1)) : utility === name)) || registry.known.prefixes.some(prefixed);
}
