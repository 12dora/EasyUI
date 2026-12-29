import { readdirSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { GALLERY_PAGES } from "./registry";

/*
 * 陈列站面向访客的文案门禁(静态 AST 扫描,不渲染组件):
 * - Demo description: ≤ 25 字、单句
 * - Demo title: ≤ 12 字
 * - Variant label: ≤ 12 字
 * - registry title: ≤ 10 字;summary: ≤ 25 字(所有面向访客页面必填)
 * - 均不得含 camelCase / PascalCase 标识符、`=`、`px`、`rem`、反引号、「宿主」或「;」
 * - 模板字符串与三元条件表达式按分支逐一检查
 * - 维护者专用页(`maintainer: true` 及其拆分模块)面向内部维护者,不纳入访客文案检查
 */

type CopyKind = "demo-title" | "demo-description" | "variant-label" | "registry-title" | "registry-summary";

interface CopyViolation {
  file: string;
  line: number;
  kind: CopyKind;
  length: number;
  text: string;
  reasons: string[];
}

const MAX_LENGTH: Record<CopyKind, number> = {
  "demo-title": 12,
  "demo-description": 25,
  "variant-label": 12,
  "registry-title": 10,
  "registry-summary": 25,
};

/** 真实产品名、语言名与通用按键名白名单(每项写明理由),在检查 camelCase / PascalCase 前剔除。 */
const ALLOWED_TERMS: Readonly<Record<string, string>> = {
  EasyUI: "本组件库品牌名",
  GitHub: "真实产品名(代码托管平台)",
  Markdown: "通用文档格式名",
  Excel: "真实产品名(表格导出兼容场景)",
  Finder: "真实产品名(文件浏览交互参照)",
  English: "国际化切换变体的真实语言名",
  DingTalk: "真实产品名(钉钉英文名)",
  Ctrl: "通用键盘按键名",
  Esc: "通用键盘按键名",
  Shift: "通用键盘按键名",
  Alt: "通用键盘按键名",
  Tab: "通用键盘按键名",
  Enter: "通用键盘按键名",
};

/** 设计令牌展示页白名单(每项写明理由):允许在文案中出现 px / rem 单位。 */
const ALLOWED_DESIGN_TOKEN_FILES: Readonly<Record<string, string>> = {
  "foundations.tsx": "设计令牌展示页,展示像素与 rem 步进规范",
  "chart-palette.tsx": "图表色板展示页,展示色板令牌规范",
};

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const PAGES_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "pages");
const REGISTRY_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "registry.ts");

const CAMEL_CASE_RE = /\b[a-z][a-z0-9]*[A-Z][a-zA-Z0-9]*\b/;
const PASCAL_CASE_RE = /\b[A-Z][a-z][a-zA-Z0-9]*\b/;
const PX_RE = /(?:^|[^a-zA-Z])px(?=$|[^a-zA-Z])/i;
const REM_RE = /(?:^|[^a-zA-Z])rem(?=$|[^a-zA-Z])/i;
const ALLOWED_TERMS_RE = new RegExp(`\\b(?:${Object.keys(ALLOWED_TERMS).join("|")})\\b`, "g");

const SENTENCE_KINDS = new Set<CopyKind>(["demo-description", "registry-summary"]);

function charLength(text: string): number {
  return [...text].length;
}

function isMultiSentence(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const body = trimmed.replace(/[。！？!?]$/, "").replace(/(?<!\d)\.$/, "");
  // 空格包住的 `?` / `!`(如「按 ? 打开」)表示按键符号而非句末标点。
  return /[。！？]/.test(body) || /(?<!\s)[!?]/.test(body) || /(?<!\d)\.(?=\s+\S)/.test(body);
}

interface TextRule {
  name: string;
  test: (text: string, stripped: string, isTokenPage: boolean) => boolean;
}

const FORBIDDEN_RULES: readonly TextRule[] = [
  { name: "identifier", test: (_t, stripped) => CAMEL_CASE_RE.test(stripped) || PASCAL_CASE_RE.test(stripped) },
  { name: "=", test: (text) => text.includes("=") },
  { name: "backtick", test: (text) => text.includes("`") },
  { name: "宿主", test: (text) => text.includes("宿主") },
  { name: ";", test: (text) => /[;；]/.test(text) },
  { name: "px", test: (text, _s, isTokenPage) => !isTokenPage && PX_RE.test(text) },
  { name: "rem", test: (text, _s, isTokenPage) => !isTokenPage && REM_RE.test(text) },
];

function checkCopyText(text: string, kind: CopyKind, fileName: string): string[] {
  const reasons: string[] = [];
  const limit = MAX_LENGTH[kind];
  if (charLength(text) > limit) reasons.push(`len>${limit}`);
  if (SENTENCE_KINDS.has(kind) && isMultiSentence(text)) reasons.push("multi-sentence");
  const stripped = text.replace(ALLOWED_TERMS_RE, "");
  const isTokenPage = fileName in ALLOWED_DESIGN_TOKEN_FILES;
  for (const rule of FORBIDDEN_RULES) {
    if (rule.test(text, stripped, isTokenPage)) reasons.push(rule.name);
  }
  return reasons;
}

function unwrapExpression(expr: ts.Expression): ts.Expression {
  let cur = expr;
  while (
    ts.isParenthesizedExpression(cur) ||
    ts.isAsExpression(cur) ||
    ts.isSatisfiesExpression(cur) ||
    ts.isNonNullExpression(cur)
  ) {
    cur = cur.expression;
  }
  return cur;
}

function extractTemplateBranches(expr: ts.TemplateExpression): string[] {
  let branches = [expr.head.text];
  for (const span of expr.templateSpans) {
    const inner = extractStringBranches(span.expression);
    const choices = inner.length > 0 ? inner : ["0"];
    branches = branches.flatMap((prefix) => choices.map((value) => `${prefix}${value}${span.literal.text}`));
  }
  return branches;
}

function extractBinaryBranches(expr: ts.BinaryExpression): string[] {
  const op = expr.operatorToken.kind;
  if (op === ts.SyntaxKind.PlusToken) {
    const left = extractStringBranches(expr.left);
    const right = extractStringBranches(expr.right);
    if (left.length === 0 && right.length === 0) return [];
    const l = left.length > 0 ? left : ["0"];
    const r = right.length > 0 ? right : ["0"];
    return l.flatMap((a) => r.map((b) => a + b));
  }
  if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
    return [...extractStringBranches(expr.left), ...extractStringBranches(expr.right)];
  }
  if (op === ts.SyntaxKind.AmpersandAmpersandToken) return extractStringBranches(expr.right);
  return [];
}

/** 静态展开字符串字面量、模板字符串与三元表达式的每个分支。 */
function extractStringBranches(raw: ts.Expression): string[] {
  const expr = unwrapExpression(raw);
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return [expr.text];
  if (ts.isConditionalExpression(expr)) {
    return [...extractStringBranches(expr.whenTrue), ...extractStringBranches(expr.whenFalse)];
  }
  if (ts.isTemplateExpression(expr)) return extractTemplateBranches(expr);
  if (ts.isBinaryExpression(expr)) return extractBinaryBranches(expr);
  return [];
}

function extractAttrBranches(attr: ts.JsxAttribute): string[] {
  const init = attr.initializer;
  if (!init) return [];
  if (ts.isStringLiteral(init)) return [init.text];
  if (ts.isJsxExpression(init) && init.expression) return extractStringBranches(init.expression);
  return [];
}

function kindForJsxAttr(tagName: string, attrName: string): CopyKind | null {
  if (tagName === "Demo" && attrName === "title") return "demo-title";
  if (tagName === "Demo" && attrName === "description") return "demo-description";
  if (tagName === "Variant" && attrName === "label") return "variant-label";
  return null;
}

interface ScanTarget {
  sf: ts.SourceFile;
  relFile: string;
  fileName: string;
  out: CopyViolation[];
}

function inspectJsxElement(node: ts.JsxOpeningLikeElement, target: ScanTarget): void {
  const tag = node.tagName.getText(target.sf);
  if (tag !== "Demo" && tag !== "Variant") return;
  for (const prop of node.attributes.properties) {
    if (!ts.isJsxAttribute(prop)) continue;
    const kind = kindForJsxAttr(tag, prop.name.getText(target.sf));
    if (!kind) continue;
    const line = target.sf.getLineAndCharacterOfPosition(prop.getStart(target.sf)).line + 1;
    for (const text of extractAttrBranches(prop)) {
      const reasons = checkCopyText(text, kind, target.fileName);
      if (reasons.length > 0) {
        target.out.push({ file: target.relFile, line, kind, length: charLength(text), text, reasons });
      }
    }
  }
}

function collectSourceViolations(source: string, relFile: string, fileName: string): CopyViolation[] {
  const sf = ts.createSourceFile(relFile, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const target: ScanTarget = { sf, relFile, fileName, out: [] };
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      inspectJsxElement(node, target);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return target.out;
}

function registryLineIndex(): Map<string, number> {
  const source = readFileSync(REGISTRY_FILE, "utf8");
  const sf = ts.createSourceFile(REGISTRY_FILE, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const lines = new Map<string, number>();
  const visit = (node: ts.Node) => {
    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop) && prop.name.getText(sf) === "id" && ts.isStringLiteral(prop.initializer)) {
          lines.set(prop.initializer.text, sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return lines;
}

function isMaintainerPageFile(fileName: string, maintainerIds: ReadonlySet<string>): boolean {
  const stem = fileName.replace(/\.tsx$/, "");
  for (const id of maintainerIds) {
    if (stem === id || stem.startsWith(`${id}-`)) return true;
  }
  return false;
}

function formatViolations(violations: readonly CopyViolation[]): string {
  return violations
    .map((v) => `${v.file}:${v.line} ${v.kind} ${v.length} ${v.text.replace(/\s+/g, " ")}`)
    .join("\n");
}

describe("demo copy rules", () => {
  it("allow list entries all document a reason", () => {
    for (const [term, reason] of Object.entries(ALLOWED_TERMS)) {
      expect(reason.trim(), `${term} 缺少白名单原因`).not.toBe("");
    }
    for (const [file, reason] of Object.entries(ALLOWED_DESIGN_TOKEN_FILES)) {
      expect(reason.trim(), `${file} 缺少白名单原因`).not.toBe("");
    }
  });

  it("checks template literals and conditional expressions branch by branch", () => {
    const sample = [
      "export function Sample() {",
      "  return <>",
      '    <Demo title={ok ? "正常标题" : "这个标题显然超过十二个字符"} description={`已选中 ${n} 项${bad ? "，含宿主" : ""}`} />',
      '    <Variant label={flag ? "size=sm" : "小号"} />',
      '    <Demo title="合规范例" description="第一句。第二句。" />',
      '    <Demo title="禁用词" description="间距 4px 与 1rem；`code`" />',
      '    <Demo title="标识符" description="支持 FormField 与 scrollMode" />',
      '    <Demo title="白名单" description="按 Esc 关，支持 Markdown 和 ?。" />',
      "  </>;",
      "}",
    ].join("\n");
    const violations = collectSourceViolations(sample, "sample.tsx", "sample.tsx");
    expect(violations.map((v) => `${v.line}:${v.kind}:${v.reasons.join(",")}`)).toEqual([
      "3:demo-title:len>12",
      "3:demo-description:宿主",
      "4:variant-label:=",
      "5:demo-description:multi-sentence",
      "6:demo-description:backtick,;,px,rem",
      "7:demo-description:identifier",
    ]);
  });

  it("registry titles and summaries follow visitor copy rules", () => {
    const relRegistry = relative(REPO_ROOT, REGISTRY_FILE);
    const lineOf = registryLineIndex();
    const violations: CopyViolation[] = [];
    for (const page of GALLERY_PAGES) {
      if (page.maintainer) continue;
      const line = lineOf.get(page.id) ?? 1;
      const titleReasons = checkCopyText(page.title, "registry-title", "registry.ts");
      if (titleReasons.length > 0) {
        violations.push({ file: relRegistry, line, kind: "registry-title", length: charLength(page.title), text: page.title, reasons: titleReasons });
      }
      if (!page.summary || page.summary.trim() === "") {
        violations.push({ file: relRegistry, line, kind: "registry-summary", length: 0, text: `(missing summary for ${page.id})`, reasons: ["missing"] });
      } else {
        const summaryReasons = checkCopyText(page.summary, "registry-summary", "registry.ts");
        if (summaryReasons.length > 0) {
          violations.push({ file: relRegistry, line, kind: "registry-summary", length: charLength(page.summary), text: page.summary, reasons: summaryReasons });
        }
      }
    }
    expect(violations, formatViolations(violations)).toEqual([]);
  });

  it("gallery page Demo and Variant copy follow visitor copy rules", () => {
    const maintainerIds = new Set(GALLERY_PAGES.filter((page) => page.maintainer).map((page) => page.id));
    const files = readdirSync(PAGES_DIR)
      .filter((name) => name.endsWith(".tsx") && !isMaintainerPageFile(name, maintainerIds))
      .sort();
    const violations: CopyViolation[] = [];
    for (const fileName of files) {
      const fullPath = resolve(PAGES_DIR, fileName);
      const relFile = relative(REPO_ROOT, fullPath);
      violations.push(...collectSourceViolations(readFileSync(fullPath, "utf8"), relFile, fileName));
    }
    expect(violations, formatViolations(violations)).toEqual([]);
  });
});
