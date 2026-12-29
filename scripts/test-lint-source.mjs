// easyui-check-test-lint 的源码预处理:一遍字符扫描,把注释、字符串、模板字面量、正则字面量的内容换成空格
// (换行保留,偏移与行号不变),规则只在剩下的「代码」上做正则匹配,不会被注释或字符串里的同名文字骗到。
// 字符串字面量的值与位置、注释的文本与行号另外收集,供 import 说明符与 test-lint-allow 使用。
// 不做语法分析,几处取舍(都偏向「不抹代码」,免得漏判同一行后面的等待):
//   - 引号在本行内没闭合(JSX 文本里的 `It's`)不当字符串;
//   - `/` 之后本行内找不到闭合 `/` 不当正则;JSX 的 `/>`、`</` 与 `a++ / 2` 里的 `/` 不当正则;
//   - `)` 之后的 `/` 只在 `if (…)` / `while (…)` / `for (…)` 之后才当正则。

// `<` / `>` 不算:`</div>` 是 JSX 闭合标签,不是正则。
const REGEX_PRECEDER = /[(,=:[!&|?{};+\-*%~^]$/;
const CONTROL_KEYWORD = /(?:^|[^\w$.])(?:if|while|for|with)\s*$/;
const REGEX_KEYWORD = /(?:^|[^\w$])(?:return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/;

/** 把 text[start, end) 换成空格(换行保留)。 */
function blank(chars, start, end) {
  for (let index = start; index < end; index += 1) if (chars[index] !== "\n") chars[index] = " ";
}

/** 引号字符串的结束位置(含结束引号);本行内没闭合返回 -1。 */
function endOfQuoted(text, start, quote) {
  let index = start + 1;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") index += 2;
    else if (char === quote) return index + 1;
    else if (char === "\n") return -1;
    else index += 1;
  }
  return -1;
}

/** 正则字面量的结束位置(含 flags);本行内没闭合返回 -1。 */
function endOfRegex(text, start) {
  let index = start + 1;
  let inClass = false;
  while (index < text.length && text[index] !== "\n") {
    const char = text[index];
    if (char === "\\") index += 1;
    else if (char === "[") inClass = true;
    else if (char === "]") inClass = false;
    else if (char === "/" && !inClass) {
      index += 1;
      while (/[a-z]/i.test(text[index] ?? "")) index += 1;
      return index;
    }
    index += 1;
  }
  return -1;
}

/** 模板片段从 start(反引号或 `}` 之后)扫到结束反引号或 `${`;返回 { end, open }。 */
function endOfTemplatePart(text, start) {
  let index = start;
  while (index < text.length) {
    const char = text[index];
    if (char === "\\") index += 2;
    else if (char === "`") return { end: index + 1, open: false };
    else if (char === "$" && text[index + 1] === "{") return { end: index + 2, open: true };
    else index += 1;
  }
  return { end: text.length, open: false };
}

function regexAllowed(chars, index) {
  let back = index - 1;
  while (back >= 0 && /\s/.test(chars[back])) back -= 1;
  if (back < 0) return true;
  if (chars[back] === ")") return controlCondition(chars, back);
  const tail = chars.slice(Math.max(0, back - 7), back + 1).join("");
  if (/(?:\+\+|--)$/.test(tail)) return false;
  return REGEX_PRECEDER.test(tail) || REGEX_KEYWORD.test(tail);
}

/** `)` 配对的 `(` 前面是 if / while / for / with:`if (ok) /re/.test(s)`。 */
function controlCondition(chars, close) {
  let depth = 0;
  for (let index = close; index >= 0; index -= 1) {
    if (chars[index] === ")") depth += 1;
    else if (chars[index] === "(") depth -= 1;
    if (depth === 0) return CONTROL_KEYWORD.test(chars.slice(Math.max(0, index - 8), index).join(""));
  }
  return false;
}

function lineStarts(text) {
  const starts = [0];
  for (let index = text.indexOf("\n"); index >= 0; index = text.indexOf("\n", index + 1)) starts.push(index + 1);
  return starts;
}

/** 偏移 → 1 起的行号(二分)。 */
export function lineAt(starts, offset) {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return low + 1;
}

/** 扫描器状态:字符数组(被就地抹掉)、收集到的字符串与注释、模板 `${` 的花括号深度栈。 */
function createState(text) {
  return { text, chars: text.split(""), strings: [], comments: [], stack: [] };
}

function takeComment(state, index, block) {
  const { text } = state;
  const close = block ? text.indexOf("*/", index + 2) : text.indexOf("\n", index);
  const end = close < 0 ? text.length : block ? close + 2 : close;
  state.comments.push({ start: index, end, text: text.slice(index, end) });
  blank(state.chars, index, end);
  return end;
}

function takeQuoted(state, index) {
  const end = endOfQuoted(state.text, index, state.text[index]);
  if (end < 0) return index + 1;
  state.strings.push({ start: index, value: state.text.slice(index + 1, end - 1) });
  blank(state.chars, index + 1, end - 1);
  return end;
}

/** 模板片段;开头一段也记成字符串(`vi.mock(\`…\`)` 同样是说明符),带插值的记静态前缀(prefix: true)。 */
function takeTemplate(state, index, fromBrace) {
  const start = fromBrace ? index : index + 1;
  const { end, open } = endOfTemplatePart(state.text, start);
  if (!fromBrace) state.strings.push({ start: index, value: state.text.slice(start, open ? end - 2 : end - 1), prefix: open });
  blank(state.chars, start, open ? end - 2 : end - 1);
  if (open) state.stack.push(0);
  return end;
}

/** 代码区的花括号:在模板插值里时跟踪深度,配平的 `}` 回到模板片段。 */
function takeBrace(state, index) {
  const { stack } = state;
  if (stack.length === 0) return index + 1;
  if (state.text[index] === "{") {
    stack[stack.length - 1] += 1;
    return index + 1;
  }
  if (stack[stack.length - 1] > 0) {
    stack[stack.length - 1] -= 1;
    return index + 1;
  }
  stack.pop();
  return takeTemplate(state, index + 1, true);
}

/** `/` 开头:注释、正则字面量或除号。 */
function takeSlash(state, index) {
  const next = state.text[index + 1];
  if (next === "/" || next === "*") return takeComment(state, index, next === "*");
  if (next === ">" || state.text[index - 1] === "<" || !regexAllowed(state.chars, index)) return index + 1;
  const end = endOfRegex(state.text, index);
  if (end < 0) return index + 1;
  blank(state.chars, index + 1, end);
  return end;
}

function step(state, index) {
  const char = state.text[index];
  if (char === "/") return takeSlash(state, index);
  if (char === "'" || char === '"') return takeQuoted(state, index);
  if (char === "`") return takeTemplate(state, index, false);
  if (char === "{" || char === "}") return takeBrace(state, index);
  return index + 1;
}

/**
 * @param {string} text 源码
 * @returns {{ code: string, strings: { start: number, value: string, prefix?: boolean }[], comments: { start: number, end: number, text: string }[], lines: number[] }}
 *   code 与 text 等长;strings 的 start 是开引号的偏移;lines 是各行起始偏移(配合 lineAt)。
 */
export function maskSource(text) {
  const state = createState(text);
  let index = 0;
  while (index < text.length) index = step(state, index);
  return { code: state.chars.join(""), strings: state.strings, comments: state.comments, lines: lineStarts(text) };
}
