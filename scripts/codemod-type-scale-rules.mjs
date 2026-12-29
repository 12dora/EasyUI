// `type-scale` 的纯文本部分:一段 className 静态文本 -> 改写后的文本 + 逐处记录。不碰 AST,
// 所以字符串字面量、模板字符串的静态段、cn() 实参都走同一个入口(AST 一侧见 codemod-type-scale.mjs)。
//
// 字号:`text-[Npx]` 只在 N 与某个字号 token 的字号完全相等时改写成 token(同时带走与 token 行高相等的
// `leading-[Npx]` / `leading-N` / `text-[Npx]/N`);同一字号多个档时只有行高能区分才改。间距:`mt-[Npx]` 等只在 N 是 2px 的整数倍时改写成 Tailwind 阶梯(N/4,含 0.5 / 1.5 半档)。
// 配对的 leading-* 只在元素上没有别的字号类时才去掉(base 的 --tw-leading 也管着 md:text-* 等其它字号)。
// 其余一律原样保留并给出「跳过」原因与最接近的 token / 阶梯。
import { baseUtility } from "./eslint-plugin-easy-ui/class-tokens.mjs";

/**
 * 与 src/theme.css 的 --text-size-* / --text-size-*-lh 一致(px;测试核对)。0.34 起不列入:
 * `text-card-title` / `text-body-plus`(与 section-title 同为 16/24,像素值猜不出语义,统一落 section-title,需要时人工改)、
 * `text-label`(13/20 自带字重 500,任意 13px 文本不一定是字段标签)。
 */
export const TYPE_TOKENS = [
  { name: "text-page-title", px: 22, lh: 28 },
  { name: "text-stat", px: 26, lh: 32 },
  { name: "text-section-title", px: 16, lh: 24 },
  { name: "text-prose", px: 15, lh: 28 },
  { name: "text-body", px: 14, lh: 22 },
  { name: "text-caption", px: 12, lh: 18 },
];

/** Tailwind 间距阶梯的基数:1 档 = 4px;Tailwind 4 的半档(0.5 = 2px、1.5 = 6px …)也是精确值,所以 2px 的倍数都能改。 */
const STEP = 4;
const HALF = STEP / 2;
const NUM = String.raw`\d+(?:\.\d+)?`;
const FONT = new RegExp(`^text-\\[(${NUM})px\\](?:/(.+))?$`);
const SPACING_PREFIXES = String.raw`m[trblxyse]?|p[trblxyse]?|gap(?:-[xy])?|space-[xy]|top|right|bottom|left|start|end|inset(?:-[xy])?`;
const SPACING = new RegExp(`^(-?)(${SPACING_PREFIXES})-\\[(-?)(${NUM})px\\]$`);
const SIGNED_PREFIX = /^(?:m|space|top|right|bottom|left|start|end|inset)/;

const FONT_SIZE_NAMES = new Set([...TYPE_TOKENS.map((token) => token.name), "text-card-title", "text-body-plus", "text-label", "text-xs", "text-sm", "text-base", "text-lg", "text-xl"]);
const FONT_SIZE_ARBITRARY = /^text-(?:\[(?:length:)?-?\.?\d|\(length:)/;

/** 本体是不是字号类:token、Tailwind 内置字号、`text-[13px]` / `text-[1rem]` / `text-(length:--x)`(颜色类不算)。 */
function isFontSizeUtility(utility) {
  return FONT_SIZE_NAMES.has(utility) || /^text-[2-9]xl$/.test(utility) || FONT_SIZE_ARBITRARY.test(utility);
}

/** 一段文本里的字号类个数(任意变体都算)。 */
export function countFontSizes(text) {
  return text.split(/\s+/).filter((token) => token && isFontSizeUtility(baseUtility(token))).length;
}

const describeToken = (token) => `${token.name}(${token.px}/${token.lh})`;

/** `[20px]` -> 20;`5` -> 20(Tailwind 阶梯);其它写法(none / tight / rem 等)-> null。 */
export function lineHeightPx(spec) {
  const arbitrary = new RegExp(`^\\[(${NUM})px\\]$`).exec(spec);
  if (arbitrary) return Number(arbitrary[1]);
  return /^\d+$/.test(spec) ? Number(spec) * STEP : null;
}

/** 去掉变体前缀与 important 标记后的本体,连同被剥掉的前后缀:`md:!mt-[3px]` -> { prefix: "md:!", utility, suffix: "" }。 */
function splitToken(token) {
  const utility = baseUtility(token);
  const at = token.lastIndexOf(utility);
  return { prefix: token.slice(0, at), utility, suffix: token.slice(at + utility.length) };
}

// ---------- 间距 ----------

const stepName = (negative, prefix, step) => `${negative && step > 0 ? "-" : ""}${prefix}-${step}`;

/** 离 value 最近的 2px 倍数(并列时两个都给)。 */
function nearestSteps(value) {
  const low = Math.floor(value / HALF) * HALF;
  const below = value - low;
  const above = low + HALF - value;
  if (below === above) return [low, low + HALF];
  return [below < above ? low : low + HALF];
}

/** 任意像素间距本体 -> { to } | { skip } | null(不是间距写法)。 */
export function spacingPlan(utility) {
  const match = SPACING.exec(utility);
  if (!match) return null;
  const [, outer, prefix, inner, digits] = match;
  const negative = (outer === "-") !== (inner === "-");
  if (negative && !SIGNED_PREFIX.test(prefix)) return null;
  const value = Number(digits);
  if (value % HALF === 0) return { to: stepName(negative, prefix, value / STEP) };
  const near = nearestSteps(value).map((px) => `${stepName(negative, prefix, px / STEP)}(${px}px)`);
  return { skip: `${utility} 不是 ${HALF}px 的整数倍,没有精确的间距类,未改:最接近 ${near.join("、")}(像素微调多半是在补结构错位,优先改用 Card / ListRow 的定高槽位)` };
}

// ---------- 字号 ----------

function nearestFonts(px) {
  const best = Math.min(...TYPE_TOKENS.map((token) => Math.abs(token.px - px)));
  return TYPE_TOKENS.filter((token) => Math.abs(token.px - px) === best);
}

function pairedLeading(candidates, siblings) {
  for (const sibling of siblings) {
    const lineHeight = lineHeightPx(sibling.utility.slice("leading-".length));
    const token = candidates.find((candidate) => candidate.lh === lineHeight);
    if (token) return { token, item: sibling };
  }
  return null;
}

function slashPlan(utility, candidates, spec) {
  const lineHeight = lineHeightPx(spec);
  const token = candidates.find((candidate) => candidate.lh === lineHeight);
  if (token) return { name: token.name };
  return { skip: `${utility} 的行高写法与 ${candidates.map(describeToken).join("、")} 不一致,未改,请人工确认` };
}

/** 任意像素字号本体 -> { name, consume?, bare? } | { skip } | null;siblings 是同变体下可配对的 leading-* 条目。 */
export function fontPlan(utility, siblings) {
  const match = FONT.exec(utility);
  if (!match) return null;
  const px = Number(match[1]);
  const candidates = TYPE_TOKENS.filter((token) => token.px === px);
  if (candidates.length === 0) {
    return { skip: `${utility} 不在字号档内,未改:最接近 ${nearestFonts(px).map(describeToken).join("、")}` };
  }
  if (match[2] !== undefined) return slashPlan(utility, candidates, match[2]);
  const paired = pairedLeading(candidates, siblings);
  if (paired) return { name: paired.token.name, consume: paired.item };
  if (candidates.length === 1) return { name: candidates[0].name, bare: true };
  return { skip: `${utility} 对应多个字号档:${candidates.map(describeToken).join("、")},未改;按行高二选一(补写 leading-5 或 leading-[22px] 后重跑即可)` };
}

// ---------- 文本 ----------

function tokenize(text, { openStart, openEnd }) {
  const items = [];
  let previousEnd = 0;
  for (const match of text.matchAll(/\S+/g)) {
    const start = match.index;
    const end = start + match[0].length;
    const locked = (openStart && start === 0) || (openEnd && end === text.length);
    items.push({ text: match[0], start, gap: text.slice(previousEnd, start), locked, removed: false, ...splitToken(match[0]) });
    previousEnd = end;
  }
  return { items, tail: text.slice(previousEnd) };
}

const keyOf = (item) => `${item.prefix}\0${item.suffix}`;

function leadingSiblings(items, item) {
  return items.filter((other) => !other.locked && !other.removed && keyOf(other) === keyOf(item) && other.utility.startsWith("leading-"));
}

function applyFont(item, items, result, sole) {
  const plan = fontPlan(item.utility, leadingSiblings(items, item));
  if (!plan) return false;
  if (plan.skip) result.skips.push({ offset: item.start, message: plan.skip });
  else {
    item.next = `${item.prefix}${plan.name}${item.suffix}`;
    if (plan.consume && sole) plan.consume.removed = true;
    if (plan.bare) result.bare.push(item.start);
    result.fixes.push({ offset: item.start, from: item.text, to: item.next });
  }
  return true;
}

function applySpacing(item, result) {
  const plan = spacingPlan(item.utility);
  if (!plan) return;
  if (plan.skip) result.skips.push({ offset: item.start, message: plan.skip });
  else {
    item.next = `${item.prefix}${plan.to}${item.suffix}`;
    result.fixes.push({ offset: item.start, from: item.text, to: item.next });
  }
}

function render(items, tail) {
  const kept = items.filter((item) => !item.removed);
  let out = items[0].gap;
  kept.forEach((item, index) => {
    out += (index === 0 ? "" : item.gap) + (item.next ?? item.text);
  });
  return out + tail;
}

/**
 * 改写一段 className 静态文本。openStart / openEnd:文本两端紧贴模板的 `${}`(`bg-${tone}` 的半截 token 不是完整类名,不碰)。
 * extraFonts:同一元素(同一属性 / 同一 cn() 调用)里本段之外的字号类个数;只有整个元素就这一个字号类时才去掉配对的 leading-*。
 * 返回 { text, fixes: [{ offset, from, to }], skips: [{ offset, message }], bare: [offset] };
 * bare 是「改写后行高改由 token 给出」的字号(原写法没有配对行高),offset 是该 token 在文本里的位置。
 */
export function rewriteClassText(text, edges = { openStart: false, openEnd: false, extraFonts: 0 }) {
  const { items, tail } = tokenize(text, edges);
  const result = { text, fixes: [], skips: [], bare: [] };
  if (items.length === 0) return result;
  const sole = countFontSizes(text) + (edges.extraFonts ?? 0) <= 1;
  for (const item of items) {
    if (item.locked || item.removed) continue;
    if (!applyFont(item, items, result, sole)) applySpacing(item, result);
  }
  if (result.fixes.length > 0) result.text = render(items, tail);
  return result;
}
