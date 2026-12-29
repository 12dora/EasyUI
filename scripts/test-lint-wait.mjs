// easyui-check-test-lint 的 real-wait 规则:测试 / 测试辅助里的真实(墙钟)等待。
//
// 命中:`setTimeout(cb, N)` / `window|globalThis|global|self.setTimeout` 的延时 N > 0 或不是字面量;
// 包了一层的等待工具(`function wait(ms) { … setTimeout(r, ms) … }`、`const sleep = ms => new Promise(…)`)
// 按调用处的实参判(缺省 / 显式 undefined 取默认值),文件内没有调用(导出给别处用)则判定义本身;`.waitForTimeout(`。
// 标识符延时先看是不是所在等待工具的形参,再找它前面最近一处仍在作用域内(按花括号配平)的同名声明:
// 是 `const X = 数字` 且没被中间函数的同名形参遮住才取值,`let` / `var`、别的块里的 const 都算非字面量。
// 不命中:延时为 0 / 省略;文件里调用了会伪造 setTimeout 的 `useFakeTimers(`(无参,或 toFake 里有 setTimeout),
// 按文件整体豁免。所有匹配都在 maskSource 之后的代码上做,注释与字符串里的同名文字不算。
import { callArgs, functionBody } from "./test-lint-code.mjs";

const SET_TIMEOUT = /(?<![\w$.])(?:(?:window|globalThis|global|self)\s*\.\s*)?setTimeout\s*\(/g;
const WAIT_FOR_TIMEOUT = /\.\s*waitForTimeout\s*\(/g;
const FAKE_TIMERS = /\buseFakeTimers\s*\(/g;
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;
const HELPER_DEF =
  /\bfunction\s+([\w$]+)\s*(?:<[^>(]*>)?\s*\(|\b(?:const|let|var)\s+([\w$]+)\s*(?::[^=;]+)?=\s*(?:async\s+)?(?:function\s*)?(?:\(|([\w$]+)\s*=>)/g;

/** 数字表达式求值(`300` / `1_000` / `+0` / `2 * 150` / `(40 + 10) / 2`);含标识符或语法不对返回 null。 */
export function evalNumeric(text) {
  const tokens = text.replace(/(\d)_(?=\d)/g, "$1").match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|\S/gi) ?? [];
  let pos = 0;
  const primary = () => {
    const token = tokens[pos++] ?? "";
    if (token === "-" || token === "+") return token === "-" ? -primary() : primary();
    if (token !== "(") return /^\d/.test(token) ? Number(token) : Number.NaN;
    const value = sum();
    return tokens[pos++] === ")" ? value : Number.NaN;
  };
  const product = () => {
    let value = primary();
    while (tokens[pos] === "*" || tokens[pos] === "/") value = tokens[pos++] === "*" ? value * primary() : value / primary();
    return value;
  };
  const sum = () => {
    let value = product();
    while (tokens[pos] === "+" || tokens[pos] === "-") value = tokens[pos++] === "+" ? value + product() : value - product();
    return value;
  };
  const value = sum();
  return pos === tokens.length && Number.isFinite(value) ? value : null;
}

/** from 处声明的绑定在 offset 处是否还在作用域内:二者之间的花括号(已抹掉注释与字符串)不先闭合到声明所在块之外。 */
function inScope(code, from, offset) {
  let depth = 0;
  for (let index = from; index < offset; index += 1) {
    if (code[index] === "{") depth += 1;
    else if (code[index] === "}" && --depth < 0) return false;
  }
  return true;
}

/** from 与 offset 之间有没有包住 offset、形参里有 name 的函数(箭头 / function)把同名 const 遮住。 */
function shadowedByParam(code, name, from, offset) {
  const escaped = name.replace(/\$/g, "\\$");
  const pattern = new RegExp(String.raw`\bfunction\b[^(]*\(([^()]*)\)|\(([^()]*)\)\s*(?::[^=;{}]*)?=>|(?<![\w$.])(${escaped})\s*=>`, "g");
  for (const match of code.slice(from, offset).matchAll(pattern)) {
    const params = match[3] ?? match[1] ?? match[2];
    if (!new RegExp(String.raw`(?:^|[\s,{[(.])${escaped}\s*(?:[,=:?)}\]]|$)`).test(params)) continue;
    const body = functionBody(code, from + match.index);
    if (body && body.start <= offset && offset < body.end) return true;
  }
  return false;
}

/**
 * offset 处 NAME 的值:取 offset 之前最近一处仍在作用域内的 `const|let|var NAME` 声明,是 `const NAME = 数字表达式`
 * 且没被中间函数的同名形参遮住才算;其余(let / var、跨块、遮蔽、解析不了)返回 null,按非字面量判。
 * 多声明 `const A = 0, B = 1` 只取 A 的初值。
 */
function constValue(code, name, offset) {
  const escaped = name.replace(/\$/g, "\\$");
  const pattern = new RegExp(String.raw`\b(const|let|var)\s+${escaped}\b\s*(?::[^=;,]+)?(?:=\s*([^;,\n]+))?`, "g");
  let found = null;
  for (const match of code.matchAll(pattern)) {
    if (match.index >= offset) break;
    if (inScope(code, match.index, offset)) found = match;
  }
  if (found?.[1] !== "const" || found[2] === undefined || shadowedByParam(code, name, found.index, offset)) return null;
  return evalNumeric(found[2].replace(/\s+as\s+const\s*$/, ""));
}

/** 延时实参 → 毫秒;省略 / undefined 视为 0;解析不了返回 null(当作非字面量)。 */
export function delayValue(code, text, offset = code.length) {
  if (text === undefined || text === "" || text === "undefined") return 0;
  const numeric = evalNumeric(text);
  if (numeric !== null) return numeric;
  return IDENTIFIER.test(text) ? constValue(code, text, offset) : null;
}

function paramsOf(code, match) {
  if (match[3]) return [{ name: match[3], fallback: undefined }];
  return callArgs(code, match.index + match[0].length - 1).args.map(({ text }) => {
    const [head, ...rest] = text.split("=");
    return { name: (/^[\s.]*([A-Za-z_$][\w$]*)/.exec(head) ?? [])[1] ?? "", fallback: rest.length > 0 ? rest.join("=").trim() : undefined };
  });
}

/** 包住 offset、且形参里有 param 的最内层函数 → { name, index, fallback, start };没有返回 null。 */
function enclosingHelper(code, offset, param) {
  let found = null;
  for (const match of code.matchAll(HELPER_DEF)) {
    if (match.index >= offset) break;
    const params = paramsOf(code, match);
    const index = params.findIndex((entry) => entry.name === param);
    if (index < 0) continue;
    const body = functionBody(code, match.index + (match[0].startsWith("function") ? 0 : match[0].indexOf("=") + 1));
    if (body && body.start <= offset && offset < body.end) found = { name: match[1] ?? match[2], index, fallback: params[index].fallback, start: match.index };
  }
  return found;
}

function describeDelay(text, value) {
  return value === null ? `非字面量延时 ${text}` : `${value}ms`;
}

/** 等待工具的调用处:实参(缺省取默认值)> 0 或解析不了即命中;没有调用则判定义。 */
function helperFindings(code, helper) {
  const hits = [];
  const call = new RegExp(`(?<![\\w$.])${helper.name.replace(/\$/g, "\\$")}\\s*\\(`, "g");
  let calls = 0;
  for (const match of code.matchAll(call)) {
    if (/\bfunction\s*$/.test(code.slice(Math.max(0, match.index - 12), match.index))) continue;
    calls += 1;
    const hit = helperCallFinding(code, helper, match);
    if (hit) hits.push(hit);
  }
  if (calls === 0) hits.push({ offset: helper.start, detail: `等待工具 ${helper.name}() 用真实定时器` });
  return hits;
}

function helperCallFinding(code, helper, match) {
  const arg = callArgs(code, match.index + match[0].length - 1).args[helper.index]?.text;
  const used = arg === undefined || arg === "undefined" ? helper.fallback : arg;
  const value = delayValue(code, used, match.index);
  if (value !== null && value <= 0) return null;
  return { offset: match.index, detail: `${helper.name}(${arg ?? ""}) 等待 ${describeDelay(used, value)}` };
}

function timeoutFindings(code, match, seenHelpers) {
  const delay = callArgs(code, match.index + match[0].length - 1).args[1]?.text;
  const helper = delay && IDENTIFIER.test(delay) ? enclosingHelper(code, match.index, delay) : null;
  if (helper !== null) {
    if (seenHelpers.has(helper.start)) return [];
    seenHelpers.add(helper.start);
    return helperFindings(code, helper);
  }
  const value = delayValue(code, delay, match.index);
  if (value !== null && value <= 0) return [];
  return [{ offset: match.index, detail: `setTimeout 等待 ${describeDelay(delay, value)}` }];
}

/**
 * 文件里是否有会伪造 setTimeout 的 useFakeTimers:无参 / 参数里没有 toFake,或 toFake 列了 setTimeout。
 * 键名看抹掉注释后的代码,`"setTimeout"` 看收集到的字符串字面量(落在实参区间里),注释里提到的不算。
 */
export function fakesSetTimeout(source) {
  for (const match of source.code.matchAll(FAKE_TIMERS)) {
    const start = match.index + match[0].length;
    const { end } = callArgs(source.code, start - 1);
    const inArgs = (entry) => entry.start >= start && entry.start < end;
    const strings = source.strings.filter(inArgs).map((entry) => entry.value);
    const toFake = /\btoFake\b/.test(source.code.slice(start, end)) || strings.includes("toFake");
    if (!toFake || strings.includes("setTimeout")) return true;
  }
  return false;
}

/**
 * @param {{ code: string, strings: { start: number, value: string }[] }} source maskSource 的结果
 * @returns {{ offset: number, detail: string }[]}
 */
export function findRealWaits(source) {
  if (fakesSetTimeout(source)) return [];
  const seenHelpers = new Set();
  const hits = [];
  for (const match of source.code.matchAll(SET_TIMEOUT)) hits.push(...timeoutFindings(source.code, match, seenHelpers));
  for (const match of source.code.matchAll(WAIT_FOR_TIMEOUT)) hits.push({ offset: match.index, detail: "waitForTimeout 固定等待" });
  return hits;
}
