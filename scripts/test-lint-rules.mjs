// easyui-check-test-lint 的规则:对单个文件的源码给出 { line, rule, message } 列表。纯函数,不读文件系统。
//
// 规则 id 稳定(基线按它记数):
//   real-wait             测试 / 测试辅助里的真实等待(见 test-lint-wait.mjs)
//   deep-import           import / vi.mock / vi.importActual / import() 深引 node_modules 或本包未导出的子路径
//   local-shell           测试文件(不含 test-support / test-mocks / test-kit / tests 目录等辅助文件)自建 createRoot 外壳
//                         或自定义 settle / flush / tick
//   allow-without-reason  `test-lint-allow` 没写原因
// 豁免:注释正文以 `test-lint-allow` 开头、其后是结尾 / 空白 / `:` 才算(`// test-lint-allow: <原因>`、`/* … */`、JSX `{/* … */}`),可点名规则
// `test-lint-allow real-wait: <原因>`;独占一行的注释管下一行,与代码同行的只管本行。
import { isShellMockSeam, packageSubpath } from "./shell-mock-seams.mjs";
import { functionBody, scanGeneric } from "./test-lint-code.mjs";
import { lineAt, maskSource } from "./test-lint-source.mjs";
import { findRealWaits } from "./test-lint-wait.mjs";

export const RULES = Object.freeze(["real-wait", "deep-import", "local-shell", "allow-without-reason"]);

const FIX = {
  "real-wait": "改用 vi.useFakeTimers() + await vi.advanceTimersByTimeAsync(<组件延时>);只需等微任务 / 渲染用 @easy-enterprise/ui/testing 的 flush()",
  "deep-import": "改用公共入口(package.json#exports);shell 接缝名单见 scripts/shell-mock-seams.mjs",
  "local-shell": "改用 @easy-enterprise/ui/testing 的 mount() / flush(),或本功能的 test kit",
  "allow-without-reason": "写成 // test-lint-allow: <原因>",
};

/** 预筛:不含任何触发词的文件不必做字符扫描(大仓里多数测试文件如此)。 */
const TRIGGER = /setTimeout|waitForTimeout|createRoot|settle|flush|tick|node_modules\/|@easy-enterprise\/ui\/|test-lint-allow/;
const MOCK_CALL = String.raw`\b(?:vi|jest)\s*\.\s*(?:mock|doMock|unmock|doUnmock|importActual|importMock|requireActual)\s*`;
const SPECIFIER_CONTEXT = new RegExp(String.raw`(?:\bfrom|(?<![\w$.])import|(?<![\w$.])import\s*\(|${MOCK_CALL}\(|(?<![\w$.])require\s*\()\s*$`);
const MOCK_GENERIC = new RegExp(`${MOCK_CALL}<`, "g");
const CREATE_ROOT = /(?<![\w$])createRoot\s*\(/g;
// `function tick(` 或右值是函数的 `const flush = async () =>` / `= function`;`const tick = vi.fn()`、`let tick = 1` 之类的变量不算。
// 函数体里还得有异步 / 定时器 / act 的痕迹(SHELL_BODY):`const tick = () => click(…)`、`let settle = () => {}` 这类同名业务函数不算。
const LOCAL_FLUSH =
  /(?:\bfunction\s*\*?\s*(settle|flush|tick)\s*(?:<[^>]*>)?\s*\(|\b(?:const|let|var)\s+(settle|flush|tick)\s*=\s*(?:async\b\s*)?(?:function\b|\([^()]*\)\s*(?::[^=]+?)?=>|[\w$]+\s*=>))/g;
const SHELL_BODY = /\b(?:act|await|Promise|setTimeout|setImmediate|queueMicrotask|nextTick|advanceTimers\w*|run\w*Timers|flush\w*|settle|tick|then|wait\w*|sleep|delay)\b/;
const ALLOW = /^test-lint-allow\b(?:[ \t]+([a-z][a-z-]*(?:\s*,\s*[a-z][a-z-]*)*))?\s*(?::\s*([\s\S]*?))?\s*$/;
const PLAYWRIGHT = /@playwright\/test/;
/** 标记后只能是结尾、空白或 `:`(`test-lint-allowed`、`test-lint-allow-list` 不算)。 */
const ALLOW_MARKER = /^test-lint-allow(?=$|[\s:])/;

/**
 * 说明符是否深引;是则返回说明,否则 null。
 * @param {string} spec
 * @param {Set<string>} exports 本包 package.json#exports 的 key(`./shell`…)
 */
export function deepImportReason(spec, exports, { prefix = false } = {}) {
  if (!prefix && isShellMockSeam(spec)) return null;
  const subpath = packageSubpath(spec);
  if (spec.includes("node_modules/")) return `深引 node_modules 路径 "${spec}"`;
  if (subpath === null) return null;
  if (subpath.startsWith("src/")) return `深引包内源码 "${spec}"`;
  // 带插值的模板只知道静态前缀:前缀已落在 node_modules / src 才判,子路径是否导出无从得知。
  if (prefix) return null;
  return exportsHas(exports, `./${subpath}`) ? null : `"${spec}" 不在 @easy-enterprise/ui 的 exports 里`;
}

function exportsHas(exports, key) {
  if (exports.has(key)) return true;
  for (const entry of exports) {
    if (!entry.includes("*")) continue;
    const [head, tail] = entry.split("*");
    if (key.startsWith(head) && key.endsWith(tail ?? "")) return true;
  }
  return false;
}

/**
 * start 处的字符串是否在说明符位置:`from` / `import` / `import(` / `require(` / `vi.mock(` 之后;
 * `vi.importActual<T>(` 的泛型用 scanGeneric 配平(不跨语句),只认离字符串最近的那个 `vi.<fn><`。
 */
function inSpecifierPosition(code, start) {
  if (SPECIFIER_CONTEXT.test(code.slice(Math.max(0, start - 200), start))) return true;
  const from = Math.max(0, start - 400);
  let open = -1;
  for (const match of code.slice(from, start).matchAll(MOCK_GENERIC)) open = from + match.index + match[0].length - 1;
  const end = open < 0 ? -1 : scanGeneric(code, open);
  return end > 0 && end <= start && /^\s*\(\s*$/.test(code.slice(end, start));
}

function findDeepImports(masked, exports) {
  const hits = [];
  for (const { start, value, prefix } of masked.strings) {
    if (!value.includes("node_modules/") && !value.includes("@easy-enterprise/ui/")) continue;
    if (!inSpecifierPosition(masked.code, start)) continue;
    const reason = deepImportReason(prefix ? `${value}…` : value, exports, { prefix });
    if (reason) hits.push({ offset: start, detail: reason });
  }
  return hits;
}

function findLocalShell(code) {
  const hits = [];
  for (const match of code.matchAll(CREATE_ROOT)) {
    if (/\bfunction\s*$/.test(code.slice(Math.max(0, match.index - 12), match.index))) continue;
    hits.push({ offset: match.index, detail: "测试文件自建 createRoot 外壳" });
  }
  for (const match of code.matchAll(LOCAL_FLUSH)) {
    const body = functionBody(code, match.index + (match[1] ? 0 : match[0].indexOf("=") + 1));
    if (body && SHELL_BODY.test(code.slice(body.start, body.end))) hits.push({ offset: match.index, detail: `测试文件自定义 ${match[1] ?? match[2]}()` });
  }
  return hits;
}

/** 注释同一行的前后只有空白(或 JSX 的 `{` `}`)即独占一行:管到下一行;否则只管本行。 */
function isStandalone(masked, comment) {
  const lineStart = masked.lines[lineAt(masked.lines, comment.start) - 1];
  const lineEnd = masked.code.indexOf("\n", comment.end);
  const before = masked.code.slice(lineStart, comment.start);
  const after = masked.code.slice(comment.end, lineEnd < 0 ? undefined : lineEnd);
  return /^\s*\{?\s*$/.test(before) && /^\s*\}?\s*$/.test(after);
}

/** 注释正文(去掉 `//` / `/* *\/` 与多行块注释每行开头的 `*`);以 test-lint-allow 开头才返回,否则 null。 */
function allowBody(text) {
  const inner = text.startsWith("//") ? text.slice(2) : text.slice(2, text.endsWith("*/") ? -2 : undefined);
  const lines = inner.split("\n").map((line) => line.replace(/^\s*\*?\s*/, "").trimEnd());
  const first = lines.findIndex((line) => line !== "");
  if (first < 0 || !ALLOW_MARKER.test(lines[first])) return null;
  return lines.slice(first).join("\n").trim();
}

/** 注释里的 test-lint-allow → { first, last: 生效的行号范围, rules: string[] | null, reason }。 */
function parseAllows(masked) {
  const allows = [];
  for (const comment of masked.comments) {
    const body = allowBody(comment.text);
    if (body === null) continue;
    const match = ALLOW.exec(body);
    const first = lineAt(masked.lines, comment.start);
    const last = lineAt(masked.lines, comment.end - 1);
    const rules = match?.[1] ? match[1].split(",").map((rule) => rule.trim()) : null;
    allows.push({ first, last: isStandalone(masked, comment) ? last + 1 : last, rules, reason: (match?.[2] ?? "").trim() });
  }
  return allows;
}

function isAllowed(allows, finding) {
  return allows.some((allow) => finding.line >= allow.first && finding.line <= allow.last && (allow.rules === null || allow.rules.includes(finding.rule)));
}

function toFindings(masked, rule, hits) {
  return hits.map(({ offset, detail }) => ({ line: lineAt(masked.lines, offset), rule, message: `${detail}:${FIX[rule]}` }));
}

/**
 * @param {string} text 源码
 * @param {{ kind: "test" | "helper", exports: Set<string> }} options kind=helper 时不判 local-shell
 * @returns {{ line: number, rule: string, message: string }[]} 按行号排序
 */
export function lintSource(raw, { kind, exports }) {
  if (!TRIGGER.test(raw)) return [];
  const text = raw.replace(/\r\n?/g, "\n");
  const masked = maskSource(text);
  const findings = [
    ...toFindings(masked, "real-wait", findRealWaits(masked)),
    ...toFindings(masked, "deep-import", findDeepImports(masked, exports)),
    ...(kind === "test" ? toFindings(masked, "local-shell", findLocalShell(masked.code)) : []),
  ];
  const allows = parseAllows(masked);
  const kept = findings.filter((finding) => !isAllowed(allows, finding));
  for (const allow of allows.filter((entry) => entry.reason === "")) {
    kept.push({ line: allow.first, rule: "allow-without-reason", message: `test-lint-allow 缺少原因:${FIX["allow-without-reason"]}` });
  }
  return kept.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
}

/** 真的 import / require 了 `@playwright/test`(说明符位置上的字符串,不是夹具文本或注释)。 */
export function importsPlaywright(text) {
  if (!PLAYWRIGHT.test(text)) return false;
  const masked = maskSource(text);
  return masked.strings.some(({ start, value }) => value === "@playwright/test" && inSpecifierPosition(masked.code, start));
}
