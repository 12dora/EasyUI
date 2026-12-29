// easy-ui/no-unknown-class 用的 Tailwind 静态知识:默认色板、各颜色工具的非颜色取值、可枚举的关键字工具类。
//
// 原则是**宁漏勿误**:只枚举「取值集合封闭、能列全」的工具类家族;数值 / 任意值(`[...]`)/ 变体一律不在这里判断。
// 这里没列到的合法类名只会被放过,绝不会被报错 —— 唯一的例外是「与已列类名只差一个字符」的疑似拼错(见 nearMiss)。

/** Tailwind v4 默认色板的色名(带 50..950 色阶)。 */
export const DEFAULT_PALETTE = new Set(
  "red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose slate gray zinc neutral stone taupe mauve mist olive".split(" "),
);
/** 无色阶的内置颜色关键字。 */
export const COLOR_KEYWORDS = new Set(["black", "white", "transparent", "current", "inherit"]);

const set = (text) => new Set(text.split(" "));

/** 带颜色的工具类前缀,长的在前(`ring-offset` 先于 `ring`)。 */
export const COLOR_PREFIXES = ["ring-offset", "border", "bg", "text", "ring", "outline", "divide", "from", "via", "to", "fill", "stroke"];

/** 各前缀下「取值第一段是这些词就不是颜色」。 */
export const NON_COLOR_FIRST = {
  bg: set("none auto cover contain center top bottom left right fixed local scroll repeat no clip origin blend size position gradient linear radial conic image"),
  text: set("left center right justify start end wrap nowrap balance pretty ellipsis clip shadow"),
  border: set("none solid dashed dotted double hidden collapse separate spacing"),
  outline: set("none hidden solid dashed dotted double offset"),
  ring: set("inset"),
  "ring-offset": set(""),
  divide: set("solid dashed dotted double none reverse"),
  from: set("none"),
  via: set("none"),
  to: set("none"),
  fill: set("none"),
  stroke: set("none"),
};

/** 取值可先带一个方向 / 轴(`border-t-2`、`divide-x-hairline`)。 */
export const SIDE_FIRST = { border: set("t r b l x y s e bs be"), divide: set("x y") };

/** `text-` 后的字号档(Tailwind 内置;主题里登记的 `--text-*` 另行合并)。 */
export const TEXT_SIZE = /^(?:xs|sm|base|lg|xl|[2-9]xl)$/;

/** 把一族关键字展开成 `prefix-value`。 */
const family = (prefix, values) => values.split(" ").map((value) => `${prefix}-${value}`);

const ALIGN = "start end center baseline stretch end-safe center-safe baseline-last";
const DISTRIBUTE = "start end center between around evenly stretch normal end-safe center-safe";
const OVERFLOW = "auto hidden clip visible scroll";

/** 可枚举的静态工具类(关键字族)。拼错检测只拿它们当参照。 */
export const STATIC_UTILITIES = new Set([
  ...set("block inline-block inline-flex inline-grid inline-table flex grid table hidden contents flow-root list-item sr-only not-sr-only").values(),
  ...set("static fixed absolute relative sticky visible invisible collapse").values(),
  ...set("uppercase lowercase capitalize normal-case underline overline line-through no-underline italic not-italic truncate antialiased subpixel-antialiased").values(),
  ...set("flex-row flex-row-reverse flex-col flex-col-reverse flex-wrap flex-wrap-reverse flex-nowrap flex-auto flex-initial flex-none").values(),
  ...family("items", ALIGN),
  ...family("self", `auto ${ALIGN}`),
  ...family("justify", DISTRIBUTE),
  ...family("justify-items", `start end center stretch normal end-safe center-safe`),
  ...family("justify-self", `auto start end center stretch end-safe center-safe`),
  ...family("content", `${DISTRIBUTE} baseline none`),
  ...family("overflow", OVERFLOW),
  ...family("overflow-x", OVERFLOW),
  ...family("overflow-y", OVERFLOW),
  ...family("text", "left center right justify start end wrap nowrap balance pretty ellipsis clip"),
  ...family("whitespace", "normal nowrap pre pre-line pre-wrap break-spaces"),
  ...family("break", "normal words all keep"),
  ...family("pointer-events", "none auto"),
  ...family("select", "none text all auto"),
  ...family("font", "thin extralight light normal medium semibold bold extrabold black sans serif mono"),
  ...family("tracking", "tighter tight normal wide wider widest"),
  ...family("leading", "none tight snug normal relaxed loose"),
  ...family("list", "none disc decimal inside outside"),
  ...family("object", "contain cover fill none scale-down"),
  ...family("cursor", "auto default pointer wait text move help not-allowed none context-menu progress cell crosshair vertical-text alias copy no-drop grab grabbing all-scroll col-resize row-resize zoom-in zoom-out n-resize e-resize s-resize w-resize ne-resize nw-resize se-resize sw-resize ew-resize ns-resize nesw-resize nwse-resize"),
  ...family("align", "baseline top middle bottom text-top text-bottom sub super"),
  ...family("place-items", "start end center baseline stretch"),
  ...family("place-content", "start end center between around evenly baseline stretch"),
  ...family("place-self", "auto start end center stretch"),
  ...family("table", "auto fixed"),
  ...family("box", "border content"),
  ...family("float", "right left none start end"),
  ...family("clear", "left right both none start end"),
  ...family("resize", "none y x"),
  ...family("touch", "auto none manipulation"),
]);

/** 常见的「别的框架写法 / 手误」到正确写法的对照(整词命中才报)。 */
export const COMMON_MISTAKES = new Map([
  ["flex-grow", "grow"],
  ["flex-shrink", "shrink"],
  ["flex-column", "flex-col"],
  ["flex-columns", "flex-col"],
  ["items-middle", "items-center"],
  ["items-centre", "items-center"],
  ["justify-middle", "justify-center"],
  ["justify-centre", "justify-center"],
  ["text-centre", "text-center"],
  ["text-middle", "text-center"],
  ["text-bold", "font-bold"],
  ["text-semibold", "font-semibold"],
  ["text-underline", "underline"],
  ["text-uppercase", "uppercase"],
  ["text-lowercase", "lowercase"],
  ["text-capitalize", "capitalize"],
  ["text-italic", "italic"],
  ["font-semi-bold", "font-semibold"],
  ["font-extra-bold", "font-extrabold"],
  ["font-extra-light", "font-extralight"],
  ["d-flex", "flex"],
  ["d-none", "hidden"],
  ["d-block", "block"],
  ["d-grid", "grid"],
  ["display-none", "hidden"],
  ["position-relative", "relative"],
  ["position-absolute", "absolute"],
  ["position-fixed", "fixed"],
  ["cursor-hand", "cursor-pointer"],
  ["whitespace-no-wrap", "whitespace-nowrap"],
  ["border-radius", "rounded"],
  ["overflow-scroll-x", "overflow-x-scroll"],
  ["overflow-scroll-y", "overflow-y-scroll"],
]);

/** 同长且只差一个字符(替换),或相邻两个字符对调(换位)。 */
function substitutedOrSwapped(a, b) {
  if (a.length !== b.length) return false;
  const diffs = [];
  for (let index = 0; index < a.length && diffs.length <= 2; index += 1) if (a[index] !== b[index]) diffs.push(index);
  if (diffs.length === 1) return true;
  return diffs.length === 2 && diffs[1] === diffs[0] + 1 && a[diffs[0]] === b[diffs[1]] && a[diffs[1]] === b[diffs[0]];
}

/** 长度差 1 的内部增删(排除首尾:`content` / `contents` 这类前后缀关系是另一个词,不是拼错)。 */
function interiorIndel(a, b) {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (long.length - short.length !== 1) return false;
  let at = 0;
  while (at < short.length && short[at] === long[at]) at += 1;
  return at > 0 && at < short.length && long.slice(at + 1) === short.slice(at);
}

/** 无连字符的单词(`online` vs `inline`)太容易撞上宿主自己的类名:只对 7 个字符以上的词下手。 */
const MIN_PLAIN_WORD_LENGTH = 7;

function oneEditApart(token, target) {
  if (token === target) return false;
  const dashed = target.includes("-");
  if (!dashed && target.length < MIN_PLAIN_WORD_LENGTH) return false;
  return substitutedOrSwapped(token, target) || interiorIndel(token, target);
}

/** 与某个已列静态工具类只差一个字符时返回它,否则 null。调用方保证 token 本身不是任何已知类名。 */
export function nearMiss(token) {
  for (const target of STATIC_UTILITIES) {
    if (oneEditApart(token, target)) return target;
  }
  return null;
}
