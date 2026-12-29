// `easyui-check-smells` 的纯逻辑内核:SLOC 统计、文件规模分类、基线棘轮比对。
//
// 拆成独立模块是为了能被 vitest 直接单测(见 smells-core.test.mjs)—— 门禁自身的判定逻辑
// 出错是最坏的一类缺陷:它会以"绿"的形式掩盖问题。CLI 的 IO 与 eslint 调用留在
// check-smells.mjs 里。
//
// SLOC 口径:用 TypeScript
// scanner 逐 token 标记"有代码的行",于是模板字符串里的 `//` 与 `/* */` 仍算代码,而只有
// `{/* … */}` 的 JSX 行不算。
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

import { SHOTGUN_RULES } from "./shotgun-core.mjs";

/** 文件规模阈值(SLOC)。分类顺序即优先级,先命中先生效。 */
export const SIZE_THRESHOLDS = {
  messageJson: 400,
  test: 400,
  nextRoutePage: 250,
  wrapperOrFacade: 180,
  production: 500,
};

/** 文件规模在基线里的伪规则名(与 eslint 规则共用一套数据结构)。 */
export const FILE_SLOC_RULE = "file-sloc";

/** 走目录时永不进入的目录名。 */
export const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
  "test-results",
  "playwright-report",
]);

const SCANNED_EXTENSIONS = /\.(?:ts|tsx|mts|cts|json)$/;

const TRIVIA_TOKENS = new Set([
  ts.SyntaxKind.SingleLineCommentTrivia,
  ts.SyntaxKind.MultiLineCommentTrivia,
  ts.SyntaxKind.NewLineTrivia,
  ts.SyntaxKind.WhitespaceTrivia,
  ts.SyntaxKind.ShebangTrivia,
  ts.SyntaxKind.ConflictMarkerTrivia,
  ts.SyntaxKind.EndOfFileToken,
]);

/** eslint 消息里的违规数值提取。取不到数值的规则按 1 计条数(见 ruleViolationValue)。 */
export const RULE_VALUE_PATTERNS = {
  complexity: /complexity of (\d+)/,
  "max-lines-per-function": /too many lines \((\d+)\)/,
  "max-lines": /too many lines \((\d+)\)/,
  "max-depth": /nested too deeply \((\d+)\)/,
  "max-params": /too many parameters \((\d+)\)/,
  "max-nested-callbacks": /too many nested callbacks \((\d+)\)/i,
};

/** 本门禁统计的 eslint 规则。不在名单里的 eslint 报错不参与判定。 */
export const TRACKED_RULES = [
  "complexity",
  "max-lines-per-function",
  "max-lines",
  "max-depth",
  "max-params",
  "max-nested-callbacks",
  "@typescript-eslint/no-explicit-any",
  "no-console",
  "no-warning-comments",
  // 对齐类规则(EasyUI 的 easy-ui 插件,见 scripts/eslint-plugin-easy-ui/),按条数棘轮。
  "easy-ui/no-adhoc-card",
  "easy-ui/no-arbitrary-type-spacing",
  // 动效类规则(同一插件):直引动画库 / 页面容器 key / 动画化布局属性 / 裸披露切换 / 原始动效时长,按条数棘轮。
  "easy-ui/no-direct-motion-import",
  "easy-ui/no-container-key-remount",
  "easy-ui/no-layout-animation",
  "easy-ui/no-raw-disclosure",
  "easy-ui/no-raw-motion-duration",
  // 格式化 / 语言路径类规则(同一插件):手写日期数字格式化 / 写死语言前缀,按条数棘轮。
  "easy-ui/no-raw-format",
  "easy-ui/no-hardcoded-locale-path",
  // 表格类规则(同一插件):数值列 render 里放 Badge,按条数棘轮。
  "easy-ui/no-badge-in-numeric-column",
  // 测试约定类规则(同一插件):可交互元素缺 data-test-id,按条数棘轮。
  "easy-ui/require-data-test-id",
  // 数据加载类规则(同一插件):加载函数没透传 signal,按条数棘轮。
  "easy-ui/require-loader-signal",
  // 刷新遮罩类规则(同一插件):手写变淡禁点遮罩,按条数棘轮。
  "easy-ui/no-hand-rolled-stale-overlay",
  // 演示隔离类规则(同一插件):演示代码无守护进包,按条数棘轮。
  "easy-ui/demo-import-guard",
  // 页头类规则(同一插件):页头塞进单据要素 / 非约定内容,按条数棘轮。
  "easy-ui/page-header-slots",
  // 徽标类规则(同一插件):长文字 / 单独成行 / 非状态列 / 一行超过 3 枚,按条数棘轮。
  "easy-ui/badge-usage",
  // 字段说明类规则(同一插件):过长 hint / 控件下方的小字说明,按条数棘轮。
  "easy-ui/field-help-text",
  // 表单间距类规则(同一插件):Field / 表单容器 / 模板区块上手写纵向间距,按条数棘轮。
  "easy-ui/no-adhoc-form-spacing",
  // 卡片内联筛选规则(同一插件):带 CardHeader 的 Card 内禁止在 CardBody / CardInset 首子放筛选或切换控件,按条数棘轮。
  "easy-ui/no-lonely-card-filter",
  // 类名存在性规则(同一插件):不存在的 ui-* / eui-* 库类、@theme 未登记的颜色、拼错的 Tailwind 工具类,按条数棘轮。
  "easy-ui/no-unknown-class",
  // Button 负外边距规则(同一插件):伸出省略格子被裁的对齐手法,按条数棘轮。
  "easy-ui/no-button-negative-margin",
  // 浮层层级类规则(同一插件),按条数棘轮。
  "easy-ui/require-antd-modal-destroy",
  // 表单入口类规则(同一插件):宿主直接从 antd 引入 Form,按条数棘轮。
  "easy-ui/no-direct-antd-form",
];

const TRACKED_RULE_SET = new Set(TRACKED_RULES);

/**
 * 基线文件里记下的"本基线管辖哪些规则"(eslint 规则 + 文件规模伪规则 + 霰弹门禁三条规则,
 * 见 shotgun-core.mjs SHOTGUN_RULES,按文件计条数)。--update 写入。
 */
export const BASELINE_RULES = [...TRACKED_RULES, FILE_SLOC_RULE, ...SHOTGUN_RULES];

/**
 * 旧基线(没有 `rules` 字段)默认管辖的规则 = 引入 `rules` 字段之前的那一批。
 * 之后新加进 TRACKED_RULES 的规则对旧基线来说是"尚未纳入",见 splitByAdoption。
 */
export const LEGACY_BASELINE_RULES = [
  "complexity",
  "max-lines-per-function",
  "max-lines",
  "max-depth",
  "max-params",
  "max-nested-callbacks",
  "@typescript-eslint/no-explicit-any",
  "no-console",
  "no-warning-comments",
  FILE_SLOC_RULE,
];

/** 基线 JSON -> 它管辖的规则名单(旧基线按 LEGACY_BASELINE_RULES)。 */
export function baselineRules(baselineJson) {
  return Array.isArray(baselineJson?.rules) ? baselineJson.rules : LEGACY_BASELINE_RULES;
}

/**
 * 把扫描结果按"基线是否已纳入该规则"拆成两份。
 *
 * 新规则上线时,宿主的存量违规还不在基线里;如果直接按"基线没有的规则出现违规"判回退,
 * 门禁会全红,而 `--update` 又因为有回退拒绝写 —— 死锁。所以:基线没纳入的规则只计数提示
 * (pending),不参与判定;`--update` 把它们连同 `rules` 名单一起冻结进基线,从此按棘轮判。
 * -> { adopted: {key: {规则: number[]}}, pending: {规则: 条数} }
 */
export function splitByAdoption(found, adoptedRules) {
  const adoptedSet = new Set(adoptedRules);
  const adopted = {};
  const pending = {};
  for (const [key, rules] of Object.entries(found ?? {})) {
    for (const [rule, values] of Object.entries(rules ?? {})) {
      if (adoptedSet.has(rule)) {
        for (const value of values) addViolation(adopted, key, rule, value);
      } else {
        pending[rule] = (pending[rule] ?? 0) + values.length;
      }
    }
  }
  return { adopted, pending };
}

/**
 * 函数级规则:基线按**符号**分桶(`文件::函数名`),而不是把整个文件的数值堆成一个数组。
 *
 * 为什么:按文件堆数组时,数值只能按大小配对比对 —— 删掉一个复杂函数、同时另一个函数变
 * 得更复杂,两者会在数组里互相抵消,门禁看不出回退;反过来,只是重命名 / 挪动函数也可能
 * 被误判成回退。按符号分桶之后,"某个函数变差"与"新出现一个超阈值的函数"才各归各的。
 *
 * 其余规则(max-lines / file-sloc 这类文件级指标,以及 no-console 这类按条数棘轮的)
 * 仍然按文件存值列表。
 */
export const FUNCTION_SCOPED_RULES = new Set(["complexity", "max-lines-per-function"]);

/** 匿名函数(箭头函数 / 匿名 function 表达式)在基线 key 里的占位名。 */
export const ANONYMOUS_SYMBOL = "<anonymous>";

/** 基线 key 里文件与符号的分隔符。 */
export const SYMBOL_SEPARATOR = "::";

/** eslint 会把函数名放在单引号里(`Function 'save' has …`);箭头函数则完全没有名字。 */
const NAMED_FUNCTION_PATTERN = /'([^']+)'/;

/** 基线 key -> 它所属的文件相对路径(文件级 key 原样返回)。 */
export function baselineKeyFile(key) {
  const index = key.indexOf(SYMBOL_SEPARATOR);
  return index === -1 ? key : key.slice(0, index);
}

/**
 * 一条 eslint 违规折算成基线里的数值:能解析出数字的规则用数字(越大越坏),其余
 * (no-console / no-explicit-any / …)一律记 1,靠"条数"来棘轮。
 */
export function ruleViolationValue(ruleId, message) {
  const pattern = RULE_VALUE_PATTERNS[ruleId];
  if (!pattern) return 1;
  const match = pattern.exec(message);
  if (!match) {
    throw new Error(`无法从 eslint 消息里解析数值: ${ruleId} / ${message}`);
  }
  return Number(match[1]);
}

/**
 * eslint 结果数组 -> {基线 key: {规则: [违规数值]}}。
 *
 * key 是文件相对路径(文件级规则)或 `文件::符号`(FUNCTION_SCOPED_RULES,见上)。
 * fatal(解析失败)一律抛错:统计失真时必须炸,不能当成零违规。
 */
export function collectEslintViolations(results, cwd) {
  const files = {};
  for (const result of results) {
    const rel = toPosixRelative(cwd, result.filePath);
    // 行号 -> 匿名序号。eslint 的消息按行升序,同一个匿名函数的 complexity 与
    // max-lines-per-function 报在同一行,于是它们会落进同一个 key。
    const anonymousOrdinals = new Map();
    for (const message of result.messages ?? []) {
      if (message.fatal) {
        throw new Error(`eslint 解析失败: ${rel}:${message.line} ${message.message}`);
      }
      if (!TRACKED_RULE_SET.has(message.ruleId)) continue;
      const key = violationKey(rel, message, anonymousOrdinals);
      addViolation(files, key, message.ruleId, ruleViolationValue(message.ruleId, message.message));
    }
  }
  return files;
}

function violationKey(rel, message, anonymousOrdinals) {
  if (!FUNCTION_SCOPED_RULES.has(message.ruleId)) return rel;

  const named = NAMED_FUNCTION_PATTERN.exec(message.message);
  if (named) return `${rel}${SYMBOL_SEPARATOR}${named[1]}`;

  const line = message.line ?? 0;
  if (!anonymousOrdinals.has(line)) anonymousOrdinals.set(line, anonymousOrdinals.size);
  return `${rel}${SYMBOL_SEPARATOR}${ANONYMOUS_SYMBOL}#${anonymousOrdinals.get(line)}`;
}

function toPosixRelative(cwd, filePath) {
  return path.relative(cwd, filePath).split(path.sep).join("/");
}

// ---------------------------------------------------------------- SLOC 统计

/** 源码行数(跳过空行、注释与纯 JSX 注释行)。 */
export function countSourceSloc(content) {
  return getSourceCodeLineNumbers(content).length;
}

/** 含代码的行号(1 起),升序。 */
export function getSourceCodeLineNumbers(content) {
  const lineStarts = getLineStarts(content);
  const codeLines = new Set();
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.JSX, content);

  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken) {
    const token = scanner.getToken();
    if (TRIVIA_TOKENS.has(token)) continue;
    if (token === ts.SyntaxKind.JsxText && scanner.getTokenText().trim().length === 0) continue;
    markTokenLines(content, lineStarts, scanner.getTokenStart(), scanner.getTokenEnd(), codeLines);
  }

  for (const jsxCommentLine of findJsxCommentOnlyLines(content)) {
    codeLines.delete(jsxCommentLine);
  }

  return Array.from(codeLines).sort((left, right) => left - right);
}

function getLineStarts(content) {
  const starts = [0];
  for (let index = 0; index < content.length; index += 1) {
    if (content[index] === "\n") starts.push(index + 1);
  }
  return starts;
}

function lineFromOffset(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length - 1;

  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const lineStart = lineStarts[middle];
    const nextLineStart = lineStarts[middle + 1] ?? Number.POSITIVE_INFINITY;
    if (offset < lineStart) {
      high = middle - 1;
    } else if (offset >= nextLineStart) {
      low = middle + 1;
    } else {
      return middle + 1;
    }
  }

  return lineStarts.length;
}

function markTokenLines(content, lineStarts, startOffset, endOffset, codeLines) {
  const firstLine = lineFromOffset(lineStarts, startOffset);
  const lastLine = lineFromOffset(lineStarts, Math.max(startOffset, endOffset - 1));
  for (let lineNumber = firstLine; lineNumber <= lastLine; lineNumber += 1) {
    const lineStart = lineStarts[lineNumber - 1] ?? 0;
    const lineEnd = lineStarts[lineNumber] === undefined ? content.length : lineStarts[lineNumber] - 1;
    if (content.slice(lineStart, lineEnd).trim().length > 0) {
      codeLines.add(lineNumber);
    }
  }
}

function findJsxCommentOnlyLines(content) {
  const sourceFile = ts.createSourceFile("source.tsx", content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const lines = content.split(/\r?\n/);
  const lineStarts = getLineStarts(content);
  const commentLines = new Set();

  function markCommentOnlyLines(startOffset, endOffset) {
    const firstLine = lineFromOffset(lineStarts, startOffset);
    const lastLine = lineFromOffset(lineStarts, Math.max(startOffset, endOffset - 1));
    for (let lineNumber = firstLine; lineNumber <= lastLine; lineNumber += 1) {
      const line = lines[lineNumber - 1] ?? "";
      const lineStart = lineStarts[lineNumber - 1] ?? 0;
      const commentStart = Math.max(startOffset, lineStart) - lineStart;
      const commentEnd = Math.min(endOffset, lineStart + line.length) - lineStart;
      const outside = `${line.slice(0, commentStart)}${line.slice(commentEnd)}`;
      if (outside.trim().length === 0) commentLines.add(lineNumber);
    }
  }

  function visit(node) {
    if (ts.isJsxExpression(node) && !node.expression && content.slice(node.pos, node.end).trim().startsWith("{/*")) {
      markCommentOnlyLines(node.pos, node.end);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return Array.from(commentLines).sort((left, right) => left - right);
}

// ------------------------------------------------------- 文件规模分类与扫描

function isMessageJson(rel) {
  return /(?:^|\/)messages\/.*\.json$/.test(rel);
}

function isTestFile(rel) {
  return /(?:^|\/)tests?\//.test(rel) || /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(rel);
}

// `app/` 与文件名之间的路由段可以一个都没有:`app/page.tsx`、`src/app/page.tsx` 是合法的
// 根路由,漏掉它们会让根页面掉进 500 行的生产档,等于对最该收紧的文件不设防。
function isNextRoutePage(rel) {
  return /(?:^|\/)app\/(?:.*\/)?page\.tsx$/.test(rel);
}

function isWrapperOrFacade(rel) {
  return (
    /(?:^|\/)index\.ts$/.test(rel) ||
    /(?:boundary|facade|guard|provider|wrapper)\.(?:ts|tsx)$/.test(rel) ||
    /(?:^|\/)app\/(?:.*\/)?layout\.tsx$/.test(rel)
  );
}

/** 文件所属的规模档位。rel 必须是相对仓库根的 POSIX 路径。 */
export function fileThreshold(rel) {
  if (isMessageJson(rel)) {
    return { category: "messageJson", threshold: SIZE_THRESHOLDS.messageJson, reason: "message JSON hard cap" };
  }
  if (isTestFile(rel)) {
    return { category: "test", threshold: SIZE_THRESHOLDS.test, reason: "test/helper hard cap" };
  }
  if (isNextRoutePage(rel)) {
    return { category: "nextRoutePage", threshold: SIZE_THRESHOLDS.nextRoutePage, reason: "Next route page hard cap" };
  }
  if (isWrapperOrFacade(rel)) {
    return {
      category: "wrapperOrFacade",
      threshold: SIZE_THRESHOLDS.wrapperOrFacade,
      reason: "wrapper/facade hard cap",
    };
  }
  return { category: "production", threshold: SIZE_THRESHOLDS.production, reason: "production source hard cap" };
}

/** targets 里在 cwd 下不存在的那些(原样返回,供 CLI 拼报错)。 */
export function findMissingTargets(cwd, targets) {
  return targets.filter((target) => !existsSync(path.resolve(cwd, target)));
}

/**
 * 递归收集受扫描的文件绝对路径。root 可以是目录也可以是单个文件。
 *
 * 不存在就抛错,绝不返回空数组:静默跳过意味着 `--targets` 里一个拼错的路径会扫出 0 个
 * 文件,比对结果读起来像"存量全修好了",`--update` 还会顺手把基线洗成空的。
 */
export function walkFiles(root) {
  const stat = statSync(root, { throwIfNoEntry: false });
  if (!stat) throw new Error(`扫描目标不存在: ${root}`);
  if (!stat.isDirectory()) return SCANNED_EXTENSIONS.test(root) ? [root] : [];

  return readdirSync(root).flatMap((entry) => {
    if (IGNORED_DIRECTORIES.has(entry)) return [];
    return walkFiles(path.join(root, entry));
  });
}

/**
 * targets 下超过所属档位阈值的文件,按 SLOC 降序。
 * -> [{ path, sloc, threshold, category, reason }]
 */
export function collectSizeIssues(cwd, targets) {
  return targets
    .flatMap((target) => walkFiles(path.resolve(cwd, target)))
    .map((filePath) => {
      const rel = toPosixRelative(cwd, filePath);
      return { path: rel, sloc: countSourceSloc(readFileSync(filePath, "utf8")), ...fileThreshold(rel) };
    })
    .filter((issue) => issue.sloc > issue.threshold)
    .sort((left, right) => right.sloc - left.sloc || left.path.localeCompare(right.path));
}

// ------------------------------------------------------------------ 基线棘轮

/**
 * 把 {key: {规则: number[]}} 归一化:数值降序、key 与规则名排序、空条目丢掉。
 * 比对与写盘都走这里,于是基线里数值的书写顺序不影响判定。
 */
export function normalizeViolations(files) {
  const entries = Object.entries(files ?? {})
    .map(([filePath, rules]) => [filePath, normalizeFileRules(rules)])
    .filter(([, rules]) => Object.keys(rules).length > 0)
    .sort(([left], [right]) => left.localeCompare(right));
  return Object.fromEntries(entries);
}

function normalizeFileRules(rules) {
  const entries = Object.entries(rules ?? {})
    .map(([rule, values]) => [rule, [...(values ?? [])].sort((left, right) => right - left)])
    .filter(([, values]) => values.length > 0)
    .sort(([left], [right]) => left.localeCompare(right));
  return Object.fromEntries(entries);
}

/** 把一条违规累加进 {key: {规则: number[]}} 结构。 */
export function addViolation(files, key, rule, value) {
  const rules = (files[key] ??= {});
  (rules[rule] ??= []).push(value);
  return files;
}

/**
 * 基线比对(只准变好):
 *   - 某 key 某规则的违规条数比基线多 -> 回退
 *   - 既存违规的数值比基线更差        -> 回退
 *   - 基线里没有的 key / 规则出现违规  -> 回退(新出现一个超阈值的函数就是这一条)
 *   - 比基线好                       -> improvement,门禁仍然通过
 *
 * 函数被删掉 / 改名 / 修好,对应的符号 key 只会消失,永远算 improvement 而不是回退。
 *
 * `fileExists` 可选:传进来之后,基线里那些**文件已经不存在**的 key 会被当作死 key ——
 * 只提示"可以 --update 收紧",不判失败(文件都没了,谈不上回退)。
 */
export function compareBaseline(found, baseline, { fileExists } = {}) {
  const current = normalizeViolations(found);
  const frozen = normalizeViolations(baseline);
  const regressions = [];
  const improvements = [];

  for (const key of sortedUnion(current, frozen)) {
    if (!(key in current) && fileExists && !fileExists(baselineKeyFile(key))) {
      improvements.push(`${key} 基线里的文件已不存在(死 key),--update 可以清掉`);
      continue;
    }
    collectVerdicts(key, current[key] ?? {}, frozen[key] ?? {}, regressions, improvements);
  }

  return { regressions, improvements };
}

function collectVerdicts(key, currentRules, frozenRules, regressions, improvements) {
  for (const rule of sortedUnion(currentRules, frozenRules)) {
    const now = currentRules[rule] ?? [];
    const was = frozenRules[rule] ?? [];
    const verdict = compareValues(now, was);
    if (verdict === "regression") {
      regressions.push(formatRegression(key, rule, now, was));
    } else if (verdict === "improvement") {
      improvements.push(`${key} [${rule}] ${JSON.stringify(was)} -> ${JSON.stringify(now)}`);
    }
  }
}

function compareValues(now, was) {
  if (now.length > was.length) return "regression";
  if (now.some((value, index) => value > was[index])) return "regression";
  if (now.length < was.length || now.some((value, index) => value !== was[index])) return "improvement";
  return "same";
}

function formatRegression(key, rule, now, was) {
  if (now.length > was.length) {
    return `${key} [${rule}] 违规 ${was.length} -> ${now.length} 条;当前数值 ${JSON.stringify(now)}`;
  }
  const worse = now
    .map((value, index) => [was[index], value])
    .filter(([baselineValue, value]) => value > baselineValue)
    .map(([baselineValue, value]) => `${baselineValue} -> ${value}`);
  return `${key} [${rule}] 既存违规继续变差:${worse.join(", ")}(基线 ${JSON.stringify(was)})`;
}

function sortedUnion(left, right) {
  return Array.from(new Set([...Object.keys(left), ...Object.keys(right)])).sort();
}
