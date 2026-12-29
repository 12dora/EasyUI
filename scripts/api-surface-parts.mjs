// `data-part` 词表快照:扫 src 下所有生产源码里写成字面量的 data-part 值。
//
// 为什么要快照:`data-part` 是宿主 CSS 选择器 / Playwright 巡检 / 测试断言依赖的公开钩子,
// 改名和删导出一样会让宿主悄悄失效,却不会触发任何类型错误。把词表写进 api-surface.json,
// 改名就在 `pnpm api:check` 里显形,逼着改动者写进 CHANGELOG。
// 只认字面量与模板里的静态片段(动态部分记成 `*`);变量、函数调用的结果无法静态得知,不在词表内。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const SOURCE_FILE = /\.tsx?$/;
// 与 package.json#files 的排除口径一致:测试、声明文件与测试夹具不是公共面。
const EXCLUDED = /(\.test\.|\.d\.ts$|test-utils|test-support|-fixtures|__fixtures__|__snapshots__|__mocks__)/;
// 直接写 `data-part`,或经 `part` / `shellPart` / `tabPart` 传给下游再渲染成 data-part(TemplateRegion / TemplateBlock 的
// `part="…"`、EdgeDockTab 的 `shellPart="…"` / `tabPart="…"`、槽位表里的 `{ part: "…" }`):都是同一份公开词表,漏掉会绕过 api:check。
const ATTRIBUTES = new Set(["data-part", "part", "group", "shellPart", "tabPart"]);

function byCodePoint(a, b) {
  if (a < b) return -1;
  return a > b ? 1 : 0;
}

/** 模板串的静态形状:`card-${x}` -> `card-*`;没有任何静态字符的(纯插值)返回 null。 */
function templatePattern(node) {
  const pattern = node.templateSpans.reduce((text, span) => `${text}*${span.literal.text}`, node.head.text);
  return /[^*]/.test(pattern) ? pattern : null;
}

/** 表达式里可能成为 data-part 值的字符串;条件 / 逻辑运算只取"结果分支",不取判断条件里的字面量。 */
function valuesOf(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [templatePattern(node)].filter(Boolean);
  if (ts.isConditionalExpression(node)) return [...valuesOf(node.whenTrue), ...valuesOf(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return binaryValues(node);
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isJsxExpression(node)) {
    return node.expression ? valuesOf(node.expression) : [];
  }
  return [];
}

function binaryValues(node) {
  const kind = node.operatorToken.kind;
  if (kind === ts.SyntaxKind.AmpersandAmpersandToken) return valuesOf(node.right);
  const either = kind === ts.SyntaxKind.BarBarToken || kind === ts.SyntaxKind.QuestionQuestionToken;
  return either ? [...valuesOf(node.left), ...valuesOf(node.right)] : [];
}

function isPartProperty(node) {
  if (!ts.isPropertyAssignment(node)) return false;
  const name = node.name;
  return (ts.isStringLiteral(name) || ts.isIdentifier(name)) && ATTRIBUTES.has(name.text);
}

function isPartAttribute(node) {
  return ts.isJsxAttribute(node) && ts.isIdentifier(node.name) && ATTRIBUTES.has(node.name.text);
}

/** 单个源文件里的 data-part 值(JSX 属性 `data-part="x"` / `data-part={…}` 与对象字面量 `"data-part": "x"`)。 */
export function extractDataParts(text, fileName = "source.tsx") {
  const kind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.ES2022, true, kind);
  const found = new Set();
  const visit = (node) => {
    const holder = isPartAttribute(node) || isPartProperty(node);
    if (holder && node.initializer) valuesOf(node.initializer).forEach((part) => found.add(part.trim()));
    ts.forEachChild(node, visit);
  };
  visit(source);
  found.delete("");
  return [...found];
}

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) return sourceFiles(full);
    return SOURCE_FILE.test(item.name) && !EXCLUDED.test(item.name) && !EXCLUDED.test(full) ? [full] : [];
  });
}

/** 包根 `src/` 下全部生产源码的 data-part 词表(去重、按码点排序;没有 src 返回空)。 */
export function collectDataParts(root) {
  const dir = path.join(root, "src");
  if (!existsSync(dir)) return [];
  const parts = new Set();
  for (const file of sourceFiles(dir)) {
    for (const part of extractDataParts(readFileSync(file, "utf8"), file)) parts.add(part);
  }
  return [...parts].sort(byCodePoint);
}

/** 两份词表的差异:新增 / 移除(改名 = 一删一增)。 */
export function diffDataParts(before, after) {
  const left = new Set(before ?? []);
  const right = new Set(after ?? []);
  return {
    added: [...right].filter((name) => !left.has(name)).sort(byCodePoint),
    removed: [...left].filter((name) => !right.has(name)).sort(byCodePoint),
  };
}

/** diffDataParts 的人读输出;无差异返回空串。 */
export function formatDataPartDiff(delta) {
  const lines = [];
  if (delta.added.length) lines.push(`    新增: ${delta.added.join(", ")}`);
  if (delta.removed.length) lines.push(`    移除: ${delta.removed.join(", ")}`);
  return lines.length ? ["  data-part 词表", ...lines].join("\n") : "";
}
