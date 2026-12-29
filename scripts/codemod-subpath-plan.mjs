// easyui-codemod `subpath-imports` 与 easyui-doctor `suggest-root-import` 共用的规划器(纯函数,ts 由调用方注入)。
//
// 把 `import { A, B as X, type C } from "@easy-enterprise/ui"` 拆成「每个名字去最具体的子路径入口」的若干条 import。
// 事实来源是已安装包的 api-surface.json(每个入口导出了哪些名字)与 package.json#exports(哪些入口可 import)。
//
// 「最具体」的确定性规则:在导出该名字的所有子路径入口里,取导出名字数最少的;并列取路径更短的,再并列按字典序。
//   - 候选必须同时出现在根入口,且种类(component / type / const …)与根入口一致,保证换了入口还是同一个符号。
//   - 候选必须是 package.json#exports 里可 import 的入口(精确键或 `./x/*` 通配);读不到 package.json 时不做这层过滤。
//   - 永远排除:根入口自己、`./testing` 系列(测试专用)、`/index` 别名(与区域入口重复)。
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LIBRARY, lineOf } from "./codemod-ast.mjs";

export const SURFACE_FILE = "api-surface.json";

/** 单行 import 超过这个宽度就改成多行(与 prettier 常见的 printWidth 对齐)。 */
const MAX_LINE = 100;
const EXCLUDED_ENTRY = /^\.\/testing(?:\/|$)|\/index$/;
const COMMENT = /\/\/|\/\*/;

/** CLI 所在的包里的文件(兜底:宿主装的包读不到时用);读不到返回 null。 */
export function ownPackageText(rel) {
  try {
    return readFileSync(fileURLToPath(new URL(`../${rel}`, import.meta.url)), "utf8");
  } catch {
    return null;
  }
}

function parseJson(text) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** 子路径键(`./primitives/button`)是否被 package.json#exports 放行:精确键,或 `./antd/*` 这类通配。 */
function isExported(exportsMap, key) {
  if (!exportsMap) return true;
  if (Object.hasOwn(exportsMap, key)) return true;
  return Object.keys(exportsMap).some((pattern) => {
    const star = pattern.indexOf("*");
    if (star === -1) return false;
    const prefix = pattern.slice(0, star);
    const suffix = pattern.slice(star + 1);
    return key.length > prefix.length + suffix.length && key.startsWith(prefix) && key.endsWith(suffix);
  });
}

/** a 是否比 b 更具体(导出名字更少 → 路径更短 → 字典序)。 */
function moreSpecific(a, b) {
  if (a.size !== b.size) return a.size < b.size;
  if (a.key.length !== b.key.length) return a.key.length < b.key.length;
  return a.key < b.key;
}

/** 一个子路径入口是否可作候选:不是根入口 / 测试入口 / index 别名,且被 package.json#exports 放行。 */
function isCandidateEntry(key, exportsMap) {
  return key !== "." && !EXCLUDED_ENTRY.test(key) && isExported(exportsMap, key);
}

/** 把一个入口的名字并入 best:种类须与根入口一致,且比已有候选更具体才替换。 */
function recordEntry(best, root, candidate, names) {
  for (const [name, kind] of Object.entries(names)) {
    const current = best.get(name);
    if (root[name] === kind && (!current || moreSpecific(candidate, current))) best.set(name, candidate);
  }
}

/**
 * 由 api-surface.json 与 package.json 的文本建索引:{ subpathOf(name) → 完整模块名 | null }。
 * surface 缺失 / 不是预期结构时返回 null。
 */
export function buildSubpathIndex(surfaceText, packageText) {
  const entries = parseJson(surfaceText)?.entries;
  const root = entries?.["."];
  if (!root) return null;
  const exportsMap = parseJson(packageText)?.exports ?? null;
  const best = new Map();
  for (const [key, names] of Object.entries(entries)) {
    if (isCandidateEntry(key, exportsMap)) recordEntry(best, root, { key, size: Object.keys(names).length }, names);
  }
  return { subpathOf: (name) => (best.has(name) ? `${LIBRARY}${best.get(name).key.slice(1)}` : null) };
}

let cached = { surfaceText: null, packageText: null, index: null };

/** buildSubpathIndex 的单项缓存(同一次运行里每个文件都会问,文本不变就不重复解析)。 */
export function subpathIndex(surfaceText, packageText) {
  if (surfaceText === null || surfaceText === undefined) return null;
  if (cached.surfaceText !== surfaceText || cached.packageText !== packageText) {
    cached = { surfaceText, packageText, index: buildSubpathIndex(surfaceText, packageText) };
  }
  return cached.index;
}

// ---------- 找根入口的 import ----------

function isRootImport(ts, statement) {
  return ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === LIBRARY && statement.importClause !== undefined;
}

/** 文件里是否有来自裸根入口的 import(不含副作用 import、`export … from`)。 */
export function hasRootImport(ts, sf) {
  return sf.statements.some((statement) => isRootImport(ts, statement));
}

// ---------- 单条 import 的分析 ----------

function leadingSpace(text, from) {
  const lineStart = text.lastIndexOf("\n", from - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart))[0];
}

/** 原 import 的书写风格:缩进 / 引号 / 分号 / 换行 / 括号内空格 / 元素缩进 / 尾逗号。 */
function styleOf(ctx, decl, named) {
  const { sf, text } = ctx;
  const start = decl.getStart(sf);
  const lineStart = text.lastIndexOf("\n", start - 1) + 1;
  const before = text.slice(lineStart, start);
  const indent = before.trim() === "" ? before : "";
  const multiline = lineOf(sf, named.getStart(sf)) !== lineOf(sf, named.getEnd());
  const firstIndent = leadingSpace(text, named.elements[0].getStart(sf));
  return {
    indent,
    eol: text.includes("\r\n") ? "\r\n" : "\n",
    quote: decl.moduleSpecifier.getText(sf)[0],
    semi: decl.getText(sf).endsWith(";") ? ";" : "",
    multiline,
    spaced: /^\{\s/.test(named.getText(sf)),
    elementIndent: multiline && firstIndent !== indent ? firstIndent : `${indent}  `,
    trailingComma: multiline ? named.elements.hasTrailingComma : true,
  };
}

function skipReason(ts, decl, sf) {
  const clause = decl.importClause;
  if (clause.name) return "含默认导入";
  if (!clause.namedBindings || ts.isNamespaceImport(clause.namedBindings)) return "命名空间导入(import * as …)无法按名字拆分";
  if (COMMENT.test(decl.getText(sf))) return "import 里有注释,拆分会丢注释,请人工处理";
  return null;
}

/** 一条根入口 import → { decl, line, skip } | { decl, line, typeOnly, style, elements: [{ text, name, line, subpath }] }。 */
function analyse(ctx, decl, id) {
  const { ts, sf, index } = ctx;
  const line = lineOf(sf, decl.getStart(sf));
  const skip = skipReason(ts, decl, sf);
  if (skip) return { id, decl, line, skip };
  const named = decl.importClause.namedBindings;
  if (named.elements.length === 0) return { id, decl, line, skip: null, elements: [] };
  const elements = named.elements.map((element) => {
    const name = (element.propertyName ?? element.name).text;
    return { text: element.getText(sf), name, line: lineOf(sf, element.getStart(sf)), subpath: index.subpathOf(name) };
  });
  return { id, decl, line, typeOnly: decl.importClause.isTypeOnly, style: styleOf(ctx, decl, named), elements };
}

// ---------- 分组与输出 ----------

/** 把所有可拆的说明符按(type-only, 子路径)合并;由第一个贡献者的 import 负责输出。 */
function collectGroups(analysed) {
  const groups = new Map();
  for (const entry of analysed) {
    for (const element of entry.elements ?? []) {
      if (!element.subpath) continue;
      const key = `${entry.typeOnly ? "type" : "value"}\0${element.subpath}`;
      if (!groups.has(key)) groups.set(key, { subpath: element.subpath, typeOnly: entry.typeOnly, specs: [], owner: entry });
      const group = groups.get(key);
      if (!group.specs.includes(element.text)) group.specs.push(element.text);
    }
  }
  return [...groups.values()];
}

function render({ specs, module, typeOnly, style }) {
  const head = `import ${typeOnly ? "type " : ""}`;
  const tail = ` from ${style.quote}${module}${style.quote}${style.semi}`;
  const pad = style.spaced ? " " : "";
  const single = `${head}{${pad}${specs.join(", ")}${pad}}${tail}`;
  if (!style.multiline && style.indent.length + single.length <= MAX_LINE) return single;
  const items = specs.map((spec, index) => `${style.elementIndent}${spec}${index < specs.length - 1 || style.trailingComma ? "," : ""}`);
  return [`${head}{`, ...items, `${style.indent}}${tail}`].join(style.eol);
}

function noteFor(element) {
  return { line: element.line, kind: "skip", message: `${element.name} 没有对应的子路径入口(或与根入口种类不一致),保留在 ${LIBRARY}` };
}

/** 某条 import 要输出的语句:剩在根入口的说明符 + 它负责输出的子路径分组。 */
function statementsOf(entry, groups) {
  const kept = entry.elements.filter((element) => !element.subpath);
  const out = [];
  if (kept.length > 0) out.push(render({ specs: kept.map((element) => element.text), module: LIBRARY, typeOnly: entry.typeOnly, style: entry.style }));
  for (const group of groups.filter((candidate) => candidate.owner === entry)) {
    out.push(render({ specs: group.specs, module: group.subpath, typeOnly: group.typeOnly, style: entry.style }));
  }
  return out;
}

/** 一整条 import 语句连同所在行一起删除的区间(行内还有别的内容时只删语句本身)。 */
function wholeDeclarationRange(ctx, declaration) {
  const start = declaration.getStart(ctx.sf);
  const end = declaration.getEnd();
  const lineStart = ctx.text.lastIndexOf("\n", start - 1) + 1;
  const ownLine = ctx.text.slice(lineStart, start).trim() === "";
  const lineEnd = ctx.text.indexOf("\n", end);
  const restEmpty = lineEnd === -1 ? ctx.text.slice(end).trim() === "" : ctx.text.slice(end, lineEnd).trim() === "";
  if (!ownLine || !restEmpty) return { start, end, text: "" };
  return { start: lineStart, end: lineEnd === -1 ? ctx.text.length : lineEnd + 1, text: "" };
}

function editFor(ctx, entry, statements) {
  if (statements.length === 0) return wholeDeclarationRange(ctx, entry.decl);
  const { decl } = entry;
  return { start: decl.getStart(ctx.sf), end: decl.getEnd(), text: statements.join(`${entry.style.eol}${entry.style.indent}`) };
}

/**
 * 规划一个文件里所有裸根入口 import 的拆分。
 * 返回 { edits, notes, moves, statements }:edits 是互不重叠的文本编辑;notes 为「跳过」说明;
 * moves 是被换到子路径的说明符个数;statements 是新生成的子路径 import(给 doctor 展示)。
 */
export function planRootImports({ ts, sf, index }) {
  const ctx = { ts, sf, text: sf.text, index };
  const roots = sf.statements.filter((statement) => isRootImport(ts, statement));
  const analysed = roots.map((decl, id) => analyse(ctx, decl, id));
  const notes = analysed.filter((entry) => entry.skip).map((entry) => ({ line: entry.line, kind: "skip", message: `未改:${entry.skip}` }));
  const usable = analysed.filter((entry) => !entry.skip);
  const groups = collectGroups(usable);
  const edits = [];
  let moves = 0;
  for (const entry of usable) {
    const moved = entry.elements.filter((element) => element.subpath);
    if (moved.length === 0) {
      for (const element of entry.elements) notes.push(noteFor(element));
      continue;
    }
    moves += moved.length;
    for (const element of entry.elements.filter((candidate) => !candidate.subpath)) notes.push(noteFor(element));
    edits.push(editFor(ctx, entry, statementsOf(entry, groups)));
  }
  const statements = groups.map((group) => render({ specs: group.specs, module: group.subpath, typeOnly: group.typeOnly, style: group.owner.style }));
  return { edits, notes, moves, statements };
}
