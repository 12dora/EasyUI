// easy-ui/no-unknown-class 的判定(纯函数,不碰 AST):一个静态类名 token -> 问题或 null。
//
// 顺序即优先级,宁漏勿误:
//   1. 带变体 / important / 任意值 / 括号 / 大写 / 含 `$` 的 token 先剥壳,剥完还含 `[` `(` 的整个放过;
//   2. 已登记的类(css 里的类、@utility、known 选项)一律放过;
//   3. `ui-*` / `eui-*` 必须是 css 里真有的类 —— 拼错的库类名不会出任何样式,也不会报任何错;
//   4. 可枚举的关键字工具类(STATIC_UTILITIES)放过;常见错写整词命中则报;
//   5. 颜色工具(`bg-papper`):颜色名必须在 @theme 登记(或是 Tailwind 默认色板);
//   6. 与某个已列关键字工具类只差一个字符(`justify-betwen`)报疑似拼错;含数字的 token 不做这一步。
import { baseUtility } from "./class-tokens.mjs";
import { isRegisteredClass } from "./class-registry.mjs";
import {
  COLOR_KEYWORDS,
  COLOR_PREFIXES,
  COMMON_MISTAKES,
  DEFAULT_PALETTE,
  NON_COLOR_FIRST,
  SIDE_FIRST,
  STATIC_UTILITIES,
  TEXT_SIZE,
  nearMiss,
} from "./tailwind-known.mjs";

/** 剥掉变体 / `!` / 负号后的类名本体;不该检查的写法返回 null。 */
export function checkableBase(token) {
  if (/[[(${}<>"'`]/.test(token)) return null;
  const base = baseUtility(token).replace(/^-/, "");
  if (!/^[a-z][a-z0-9.\-/]*$/.test(base)) return null;
  return base;
}

function isDefaultColor(value, registry) {
  if (COLOR_KEYWORDS.has(value)) return true;
  if (registry.resetsPalette) return false;
  const match = /^([a-z]+)-\d{2,3}$/.exec(value);
  return Boolean(match && DEFAULT_PALETTE.has(match[1]));
}

const isRegisteredColor = (value, registry) => registry.colors.has(value) || isDefaultColor(value, registry);

/** 去掉不透明度后缀 `/50`。 */
const withoutOpacity = (value) => value.replace(/\/[\w.]+$/, "");

function leadingWord(value) {
  return value.split("-")[0];
}

const isNonValue = (value) => value === "" || /^\d/.test(value) || value === "px";

/** 取值可先带一个方向 / 轴(`border-t-2`、`divide-x-hairline`):剥掉。 */
function withoutSide(prefix, value) {
  const side = SIDE_FIRST[prefix];
  return side?.has(leadingWord(value)) ? value.slice(leadingWord(value).length + 1) : value;
}

const isTextSize = (prefix, value, registry) => prefix === "text" && (TEXT_SIZE.test(value) || registry.textSizes.has(value));

/** 颜色工具的取值部分;数字、百分比、字号、非颜色关键字返回 null(不是颜色)。 */
function colorCandidate(prefix, rawValue, registry) {
  const value = withoutSide(prefix, withoutOpacity(rawValue));
  if (isNonValue(value) || NON_COLOR_FIRST[prefix]?.has(leadingWord(value)) || isTextSize(prefix, value, registry)) return null;
  return value;
}

/** 颜色工具类的前缀与取值,不是颜色工具返回 null。 */
function colorSubject(base) {
  const prefix = COLOR_PREFIXES.find((candidate) => base.startsWith(`${candidate}-`));
  return prefix ? { prefix, value: base.slice(prefix.length + 1) } : null;
}

/** 颜色工具类的判定:`valid`(含不是颜色的取值)/ `unknown`(未登记的颜色名)/ `none`(不是颜色工具)。 */
function colorVerdict(base, registry) {
  const subject = colorSubject(base);
  if (!subject) return { kind: "none" };
  const candidate = colorCandidate(subject.prefix, subject.value, registry);
  if (candidate === null || isRegisteredColor(candidate, registry)) return { kind: "valid" };
  return { kind: "unknown", name: candidate };
}

function levenshtein(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let row = 1; row <= a.length; row += 1) {
    const current = [row];
    for (let col = 1; col <= b.length; col += 1) {
      current[col] = Math.min(previous[col] + 1, current[col - 1] + 1, previous[col - 1] + (a[row - 1] === b[col - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/** 候选里离 value 最近(编辑距离 ≤ max)的一个,没有则 null。 */
function closest(value, candidates, max) {
  let best = null;
  for (const name of candidates) {
    const distance = levenshtein(value, name);
    if (distance <= max && (!best || distance < best.distance)) best = { name, distance };
  }
  return best?.name ?? null;
}

/** 离 base 最近的库类名的提示文本,没有则空串。 */
function libraryHint(base, registry) {
  const name = closest(base, registry.libraryClasses, 3);
  return name ? `,是否想写 \`${name}\`` : "";
}

function libraryIssue(base, registry) {
  if (!/^e?ui-/.test(base) || registry.libraryClasses.has(base) || isRegisteredClass(registry, base)) return null;
  return { messageId: "unknownLibraryClass", data: { token: base, hint: libraryHint(base, registry) } };
}

function mistakeIssue(base, suggestion) {
  return { messageId: "misspelled", data: { token: base, suggestion } };
}

/** 含数字的 token 不做拼错检测(`w-1/2`、`z-10` 一类数值写法太多,列不全)。 */
const closeMatch = (base) => (/\d/.test(base) ? null : nearMiss(base));

function colorIssue(base, verdict, registry) {
  const close = closeMatch(base);
  if (close) return mistakeIssue(base, close);
  const similar = closest(verdict.name, registry.colors, verdict.name.length <= 4 ? 1 : 2);
  const hint = similar ? `,是否想写颜色 \`${similar}\`` : "";
  return { messageId: "unknownColor", data: { token: base, name: verdict.name, hint } };
}

/**
 * 一个 className token 的问题:`{ messageId, data }` 或 null。`registry` 来自 buildRegistry。
 */
export function classIssue(token, registry) {
  const base = checkableBase(token);
  if (!base || isRegisteredClass(registry, base)) return null;
  const library = libraryIssue(base, registry);
  if (library) return library;
  if (STATIC_UTILITIES.has(base)) return null;
  const mistake = COMMON_MISTAKES.get(base);
  if (mistake) return mistakeIssue(base, mistake);
  const verdict = colorVerdict(base, registry);
  if (verdict.kind === "valid") return null;
  if (verdict.kind === "unknown") return colorIssue(base, verdict, registry);
  const close = closeMatch(base);
  return close ? mistakeIssue(base, close) : null;
}
