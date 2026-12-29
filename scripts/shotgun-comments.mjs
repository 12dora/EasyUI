// 霰弹门禁:从真正的注释里读「霰弹豁免:理由」(字符串、JSX 文本里的同样字样不算)。
//
// 口径(Python 与 TS 一致):
//   - 注释里任意位置出现「霰弹豁免」后**紧跟** `:` 或 `：`(不许有空白)才是豁免,理由 = 冒号后到行尾的文字(去首尾空白);
//   - 理由为空或照抄「<理由>」→ 硬失败「豁免须写理由」;
//   - 没有上面那种写法、但注释以「霰弹豁免」开头(如「霰弹豁免 ：理由」「霰弹豁免 理由」)→ 硬失败「豁免格式应为 霰弹豁免：理由」;
//   - 句子中间顺带提到「霰弹豁免」而没有冒号 → 不算豁免,也不报错。
// 注释来源:每个语法节点与词法记号前后的注释(含 JSDoc、多行注释、尾逗号之后、JSX 的 `{/* … */}`)。只依赖 node 内置模块,ts 由调用方注入。

export const EXEMPT_MARK = "霰弹豁免";
/** 标记后**紧跟**冒号(中间不许有空白),理由取到这一行结束(与 Python 一致)。 */
const EXEMPTION = new RegExp(`${EXEMPT_MARK}[:：](.*)`);
const PLACEHOLDER_REASONS = new Set(["", "<理由>", "<理由>。"]);

/** 注释原文 -> 正文(去掉行注释的双斜杠、块注释的首尾符号与 JSDoc 每行开头的星号)。 */
function commentBody(raw) {
  if (raw.startsWith("//")) return raw.slice(2);
  return raw
    .slice(2, -2)
    .split("\n")
    .map((line) => line.replace(/^\s*\*?/, ""))
    .join("\n");
}

/**
 * 一条注释的判定:-> null(与豁免无关)| { reason } | { error: "reason" | "format" }。
 * 注释里任意位置出现「霰弹豁免:」或「霰弹豁免：」即是豁免;没有这样的写法、但注释以「霰弹豁免」开头 → 格式错误。
 */
export function parseExemptComment(raw) {
  const body = commentBody(raw);
  if (!body.includes(EXEMPT_MARK)) return null;
  const match = EXEMPTION.exec(body);
  if (!match) return body.trimStart().startsWith(EXEMPT_MARK) ? { error: "format" } : null;
  const reason = match[1].trim();
  return PLACEHOLDER_REASONS.has(reason) ? { error: "reason" } : { reason };
}

function jsxTextStarts(ts, sf) {
  const starts = new Set();
  const visit = (node) => {
    if (ts.isJsxText(node)) starts.add(node.pos);
    node.forEachChild((child) => {
      visit(child);
    });
  };
  visit(sf);
  return starts;
}

/**
 * 全部注释区间。按 getChildren 逐个节点与**词法记号**(逗号、右括号、右花括号……)走,在每个位置的
 * 前后都读注释:Prettier 的尾逗号之后、`]` / `}` 之前、空块里的注释都在记号的前导 trivia 里,只走语法节点会漏。
 * TS 把换行之前的注释算作「尾随」、换行之后的算作「前导」,所以同一位置两种都取。
 * JSX 文本不是注释区:从 JSX 文本开头读会把文字里的 `//` 当注释,这些位置跳过。
 */
function collectRanges(ts, sf, text) {
  const skip = jsxTextStarts(ts, sf);
  const ranges = new Map();
  const scanAt = (pos) => {
    if (skip.has(pos)) return;
    for (const list of [ts.getLeadingCommentRanges(text, pos), ts.getTrailingCommentRanges(text, pos)]) {
      for (const range of list ?? []) ranges.set(range.pos, range);
    }
  };
  const visit = (node) => {
    if (ts.isJsxText(node)) return;
    scanAt(node.pos);
    scanAt(node.end);
    for (const child of node.getChildren(sf)) visit(child);
  };
  visit(sf);
  return [...ranges.values()];
}

/**
 * 文件里的豁免注释。-> [[生效行, 理由, 错误码?, 标记所在行]]
 *   生效行 = 注释最后一行(注释管这一行与下一行);错误码 "reason" / "format" 时是硬失败。
 */
export function scanExemptions(ts, sf, text) {
  if (!text.includes(EXEMPT_MARK)) return [];
  const line = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const found = [];
  for (const range of collectRanges(ts, sf, text).sort((a, b) => a.pos - b.pos)) {
    const raw = text.slice(range.pos, range.end);
    const parsed = parseExemptComment(raw);
    if (!parsed) continue;
    const markLine = line(range.pos + raw.indexOf(EXEMPT_MARK));
    found.push(parsed.error ? [line(range.end - 1), "", parsed.error, markLine] : [line(range.end - 1), parsed.reason, null, markLine]);
  }
  return found;
}
