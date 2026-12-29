// easyui-check-test-lint 的代码结构小工具:在 maskSource 之后的代码上配平括号、切实参、找函数体。
// 字符串与注释已抹成空格,这里只需处理括号与 TS 泛型尖括号。

const OPENERS = { "(": ")", "[": "]", "{": "}" };
/** 泛型闭合 `>` 之后允许出现的字符:调用 `f<T>(`、形参类型 `Record<K, V>,` / `)` / `=`、嵌套 `>`。 */
const AFTER_GENERIC = /[(,)=>;[\]{}|&]/;
const MAX_GENERIC = 240;
const MAX_TYPE = 400;
/** 换行后以这些关键字开头 = 新语句(泛型不会跨过去)。 */
const STATEMENT_START = /^\s*(?:const|let|var|return|if|for|while|do|switch|throw|try|function|class|await|it|test|describe|expect)\b/;
const EXPRESSION_STOP = new Set([";", ",", ")", "]", "}"]);
const CONTINUATION = /^\s*(?:\?\.|[.?:&|+\-*/])/;

/**
 * 从 `<` 起跳过 TS 泛型 / 类型实参,返回闭合 `>` 之后的偏移;看起来不像泛型(紧跟标识符的 `<` 才算,
 * 越过语句边界、不配平的括号或超长)返回 -1,调用方把 `<` 当小于号。
 */
export function skipGeneric(code, open) {
  return /[\w$]/.test(code[open - 1] ?? "") ? scanGeneric(code, open) : -1;
}

/**
 * 尖括号配平(`=>` 的 `>` 不算),同时配平圆 / 方 / 花括号;内联对象类型 `{ a: T; b: U }` 里的 `;` 照常跳过。
 * 不跨语句:花括号外遇到 `;`、换行后紧跟语句关键字、任一括号先闭合或超过 MAX_GENERIC 即放弃。
 */
export function scanGeneric(code, open) {
  const depth = { angle: 0, paren: 0, brace: 0 };
  const limit = Math.min(code.length, open + MAX_GENERIC);
  for (let index = open; index < limit; index += 1) {
    if (leavesStatement(code, index, depth)) return -1;
    countGeneric(depth, code[index], code[index - 1]);
    if (depth.angle === 0) return genericEnd(code, index + 1, depth);
  }
  return -1;
}

function leavesStatement(code, index, depth) {
  if (depth.paren < 0 || depth.brace < 0) return true;
  if (depth.brace > 0) return false;
  return code[index] === ";" || (code[index] === "\n" && STATEMENT_START.test(code.slice(index + 1, index + 40)));
}

const GENERIC_DELTA = {
  "(": ["paren", 1], ")": ["paren", -1], "[": ["paren", 1], "]": ["paren", -1],
  "{": ["brace", 1], "}": ["brace", -1], "<": ["angle", 1], ">": ["angle", -1],
};

function countGeneric(depth, char, previous) {
  const delta = GENERIC_DELTA[char];
  if (delta && !(char === ">" && previous === "=")) depth[delta[0]] += delta[1];
}

function genericEnd(code, from, depth) {
  if (depth.paren !== 0 || depth.brace !== 0) return -1;
  const next = code.slice(from, from + 80).match(/\S/)?.[0] ?? "";
  return AFTER_GENERIC.test(next) ? from : -1;
}

/** 括号配平:开括号入栈、配对的闭括号出栈,返回是否处理了这个字符。 */
function nestBracket(closers, char) {
  if (OPENERS[char]) closers.push(OPENERS[char]);
  else if (closers.length > 0 && char === closers[closers.length - 1]) closers.pop();
  else return false;
  return true;
}

/**
 * 从左括号起切分实参(泛型尖括号里的逗号不算分隔符)。
 * @returns {{ args: { text: string, start: number }[], end: number }} end 是右括号之后的偏移
 */
export function callArgs(code, open) {
  const args = [];
  const closers = [];
  let start = open + 1;
  for (let index = open + 1; index < code.length; index += 1) {
    const generic = code[index] === "<" ? skipGeneric(code, index) : -1;
    if (generic > 0) index = generic - 1;
    else if (isSeparator(closers, code[index])) {
      const text = code.slice(start, index).trim();
      if (text || code[index] === ",") args.push({ text, start });
      if (code[index] === ")") return { args, end: index + 1 };
      start = index + 1;
    }
  }
  return { args, end: code.length };
}

/** 同层的 `,` 或收尾的 `)`;括号顺带配平。 */
function isSeparator(closers, char) {
  if (nestBracket(closers, char) || closers.length > 0) return false;
  return char === "," || char === ")";
}

/** 从 `{` 起配平到对应的 `}`,返回 `}` 之后的偏移。 */
function blockEnd(code, open) {
  const closers = [];
  for (let index = open; index < code.length; index += 1) {
    nestBracket(closers, code[index]);
    if (closers.length === 0) return index + 1;
  }
  return code.length;
}

/** 箭头函数的表达式体:到同层的 `;` / `,`、外层闭括号,或已有内容后的同层换行为止(下一行以 `.then` / 运算符开头算续行)。 */
function expressionEnd(code, start) {
  const closers = [];
  let seen = false;
  for (let index = start; index < code.length; index += 1) {
    const char = code[index];
    if (nestBracket(closers, char) || closers.length > 0) continue;
    if (EXPRESSION_STOP.has(char) || (char === "\n" && seen && !CONTINUATION.test(code.slice(index + 1, index + 200)))) return index;
    seen ||= /\S/.test(char);
  }
  return code.length;
}

/**
 * 函数体范围:from 指向函数头(`function name<T>(`、`async (`、单参箭头的形参名,前面可有空白)。
 * 跳过形参与返回类型(对象类型 `{ … }`、函数类型 `() => T`、泛型里的 `;` 都不算函数体),
 * 返回 { start, end };不是函数返回 null。
 */
export function functionBody(code, from) {
  let index = paramsEnd(code, from);
  if (index < 0) return null;
  index = skipSpace(code, index);
  if (code[index] === ":") index = typeEnd(code, index + 1);
  if (index < 0) return null;
  if (code.startsWith("=>", index)) return arrowBody(code, index + 2);
  return code[index] === "{" ? { start: index, end: blockEnd(code, index) } : null;
}

const FUNCTION_HEAD = /\s*(?:async\b\s*)?(?:function\b\s*\*?\s*(?:[\w$]+\s*)?)?/y;
const PARAM_NAME = /[A-Za-z_$][\w$]*/y;

function skipSpace(code, index) {
  let next = index;
  while (/\s/.test(code[next] ?? "")) next += 1;
  return next;
}

/** 形参结束的偏移:`(…)` 配平到右括号之后,或单参箭头的形参名之后;都不是返回 -1。 */
function paramsEnd(code, from) {
  FUNCTION_HEAD.lastIndex = from;
  let index = from + (FUNCTION_HEAD.exec(code)?.[0].length ?? 0);
  if (code[index] === "<") index = skipSpace(code, scanGeneric(code, index));
  if (index < 0) return -1;
  if (code[index] === "(") return blockEnd(code, index);
  PARAM_NAME.lastIndex = index;
  const name = PARAM_NAME.exec(code);
  return name ? index + name[0].length : -1;
}

const TYPE_KEYWORD = /^(?:keyof|typeof|readonly|unique|infer|new|asserts|is|extends)$/;
const TYPE_WORD = /[\w$.]+/y;

/**
 * 返回类型(start 在 `:` 之后)结束处 = 函数体 `{` 或箭头 `=>` 的偏移;不像类型返回 -1。
 * 期待类型时的 `{` 是对象类型、`(…)` 之后的 `=>` 是函数类型;类型已完整时的 `{` / `=>` 才是函数体。
 */
function typeEnd(code, start) {
  const state = { expect: true, fnType: false };
  let index = start;
  while (index >= 0 && index < Math.min(code.length, start + MAX_TYPE)) {
    const body = isBodyStart(code, index, state);
    if (body !== null) return body ? index : -1;
    index = typeStep(code, index, state);
  }
  return -1;
}

/** true = 函数体从这里开始,false = 不是类型(放弃),null = 继续扫类型。 */
function isBodyStart(code, index, state) {
  const char = code[index];
  if (char === "=" && code[index + 1] === ">") return state.fnType ? null : !state.expect;
  if (char === "{") return state.expect ? null : true;
  return /[;)\]}=,]/.test(char) ? false : null;
}

/** 扫过一个类型记号,更新 expect(下一个记号是否该是类型开头)与 fnType(刚扫过期待类型处的 `(…)`)。 */
function typeStep(code, index, state) {
  const char = code[index];
  if (/\s/.test(char)) return index + 1;
  const fnType = state.fnType;
  state.fnType = false;
  if (char === "=") {
    state.expect = fnType;
    return index + 2;
  }
  if ("({[".includes(char)) {
    state.fnType = char === "(" && state.expect;
    state.expect = false;
    return blockEnd(code, index);
  }
  if (char === "<") {
    state.expect = false;
    return scanGeneric(code, index);
  }
  TYPE_WORD.lastIndex = index;
  const word = TYPE_WORD.exec(code)?.[0];
  state.expect = word ? TYPE_KEYWORD.test(word) : /[|&?:]/.test(char);
  return index + (word?.length ?? 1);
}

function arrowBody(code, start) {
  const first = skipSpace(code, start);
  if (code[first] === "{") return { start: first, end: blockEnd(code, first) };
  return { start: first, end: expressionEnd(code, first) };
}
