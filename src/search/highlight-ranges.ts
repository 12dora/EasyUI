/**
 * 搜索关键词高亮区间:给出 `text` 里应标出的 `[start, end)`(UTF-16 下标,可直接 slice)。
 *
 * 与 `chineseHitOf` 同一套折叠规则(NFKC 全角 → 半角 + 小写),命中什么就标什么:
 * - 文字子串(名称 / 别名 / 编码出现在显示文字里):逐字折叠后找子串,再映射回原文下标 ——
 *   全角输入「ＷＸＭ」能标出半角的「WXM」,反之亦然;所有出现处都标;
 * - 「字」= 基字符连同其后的组合附加符(NFD 文字、半角浊音符也能标);
 * - 首字母:首字母个数与(去空白 / 标点后的)字数相等时一字一母,命中片段 1:1 映射到字;
 * - 全拼:按首字母与音节表把落库全拼逐字切开(见 `pinyin-align.ts`;首字母与全拼不一致时只按全拼切),
 *   命中片段覆盖到的字都标;
 * - 拼音 / 首字母列命中但切不开或有多种切法(儿化、列与名称不一致、无首字母时的 wanan):整段标出 ——
 *   粗,但不会标错;
 * - 显示文字里没有子串命中时才看拼音列:纯 ASCII 关键字在拼音 / 首字母列里命中就标到对应的字上,
 *   即使这一项其实是靠别名 / 编码命中的(如编码 WX-01 与 王小明 的首字母 wx);
 *   拼音列也不命中(只靠别名 / 编码)时不标。
 *
 * API 命名参照 Semi `Highlight`:多个关键字即 `searchWords`(传数组),`caseSensitive` 默认 false。
 * 纯函数、无 React,服务端也可导入。
 */
import { fold, LATIN_QUERY, PINYIN_NOISE, type ChineseQuerySubject } from "./chinese-query";
import { alignPinyin, stripAlignNoise } from "./pinyin-align";

/** 一段高亮:`text.slice(start, end)`。 */
export interface HighlightRange {
  start: number;
  end: number;
}

export interface HighlightRangesOptions {
  /** 区分大小写,默认 false。只影响文字子串;拼音列本就是小写。 */
  caseSensitive?: boolean;
}

/** 被高亮的对象:纯文字,或带拼音列的记录(`name` 即显示文字,对应 Semi 的 `sourceString`)。 */
export type HighlightSubject = string | ChineseQuerySubject;

interface Char {
  start: number;
  end: number;
  folded: string;
}

function foldChar(text: string, caseSensitive: boolean): string {
  const nfkc = text.normalize("NFKC");
  return caseSensitive ? nfkc : nfkc.toLowerCase();
}

/**
 * 一个「字」= 基字符 + 其后的组合附加符(NFD 的 é = e + U+0301)/ 半角浊音、半浊音符(ｶﾞ):
 * 这些只有和前一个字一起 NFKC 才会合成,逐码点折叠会漏标(「café」搜不到 NFD 的 Café)。
 */
const GRAPHEME = /[\uFF9E\uFF9F\p{M}]+|[^\uFF9E\uFF9F\p{M}][\uFF9E\uFF9F\p{M}]*/gu;

function charsOf(text: string, caseSensitive: boolean): Char[] {
  return Array.from(text.matchAll(GRAPHEME), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
    folded: foldChar(match[0], caseSensitive),
  }));
}

/** 不占「字」位的字符:空白、标点、符号(「阿依古丽·买买提」的「·」、「(离职)」的括号)。 */
const NOT_A_SLOT = /^[\s\p{P}\p{S}]*$/u;

/** 相邻(或重叠)的区间合并,按起点排序。 */
function mergeRanges(ranges: readonly HighlightRange[]): HighlightRange[] {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: HighlightRange[] = [];
  for (const range of sorted) {
    const last = out[out.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else out.push({ ...range });
  }
  return out;
}

function spanOf(chars: readonly Char[], from: number, to: number): HighlightRange[] {
  const first = chars[from];
  const last = chars[to - 1];
  return first && last ? [{ start: first.start, end: last.end }] : [];
}

/** 折叠后的子串,映射回原文:folded 每个 code unit 记下来自第几个字。 */
function substringRanges(chars: readonly Char[], needle: string): HighlightRange[] {
  const origin: number[] = [];
  let folded = "";
  chars.forEach((char, index) => {
    folded += char.folded;
    for (let k = 0; k < char.folded.length; k += 1) origin.push(index);
  });
  const out: HighlightRange[] = [];
  let at = folded.indexOf(needle);
  while (at >= 0) {
    out.push(...spanOf(chars, origin[at] ?? 0, (origin[at + needle.length - 1] ?? 0) + 1));
    at = folded.indexOf(needle, at + needle.length);
  }
  return out;
}

/** 字下标集合 → 区间(连续的字合并成一段)。 */
function slotRanges(slots: readonly Char[], from: number, to: number): HighlightRange[] {
  return mergeRanges(slots.slice(from, to).map((slot) => ({ start: slot.start, end: slot.end })));
}

/** 整段(去掉首尾空白;标点 / 括号算在内):对不齐时的退路。 */
function wholeRange(chars: readonly Char[]): HighlightRange[] {
  const body = chars.filter((char) => char.folded.trim() !== "");
  return spanOf(body, 0, body.length);
}

/** 拼音通道的对齐上下文:参与对齐的字 + 对不齐时标的整段。 */
interface Slots {
  slots: readonly Char[];
  whole: HighlightRange[];
}

/** 全拼命中片段 [at, at+len) → 覆盖到的字。 */
function pinyinSlots({ slots, whole }: Slots, lengths: readonly number[], at: number, len: number): HighlightRange[] {
  let offset = 0;
  let from = -1;
  let to = -1;
  lengths.forEach((size, index) => {
    const overlaps = offset < at + len && offset + size > at;
    if (overlaps && from < 0) from = index;
    if (overlaps) to = index + 1;
    offset += size;
  });
  return from < 0 ? whole : slotRanges(slots, from, to);
}

function pinyinRanges(ctx: Slots, needle: string, subject: ChineseQuerySubject): HighlightRange[] | null {
  const at = stripAlignNoise(fold(subject.namePinyin)).indexOf(needle);
  if (at < 0) return null;
  const lengths = alignPinyin(
    ctx.slots.map((slot) => slot.folded.toLowerCase()),
    subject.namePinyin,
    subject.namePinyinInitials,
  );
  return lengths ? pinyinSlots(ctx, lengths, at, needle.length) : ctx.whole;
}

function initialsRanges({ slots, whole }: Slots, needle: string, subject: ChineseQuerySubject): HighlightRange[] | null {
  const initials = stripAlignNoise(fold(subject.namePinyinInitials));
  const at = initials.indexOf(needle);
  if (at < 0) return null;
  if (initials.length !== slots.length) return whole;
  return slotRanges(slots, at, at + needle.length);
}

/** 拼音通道:只有纯 ASCII 关键字才碰拼音列(与 chineseHitOf 一致)。 */
function phoneticRanges(chars: readonly Char[], word: string, subject: ChineseQuerySubject): HighlightRange[] {
  const needle = fold(word);
  if (!LATIN_QUERY.test(needle)) return [];
  const spaceless = needle.replace(PINYIN_NOISE, "");
  if (!spaceless) return [];
  const ctx: Slots = { slots: chars.filter((char) => !NOT_A_SLOT.test(char.folded)), whole: wholeRange(chars) };
  return pinyinRanges(ctx, spaceless, subject) ?? initialsRanges(ctx, spaceless, subject) ?? [];
}

function wordRanges(chars: readonly Char[], word: string, subject: ChineseQuerySubject, caseSensitive: boolean): HighlightRange[] {
  const needle = foldChar(word, caseSensitive).trim();
  if (!needle) return [];
  const direct = substringRanges(chars, needle);
  return direct.length > 0 ? direct : phoneticRanges(chars, word, subject);
}

/**
 * `query` 在 `subject` 显示文字里应标出的区间(已合并、按起点排序);空查询 / 未命中返回 []。
 * `query` 可传数组(多个关键字,区间取并集)。
 */
export function highlightRanges(
  query: string | readonly string[],
  subject: HighlightSubject,
  options: HighlightRangesOptions = {},
): HighlightRange[] {
  const record: ChineseQuerySubject = typeof subject === "string" ? { name: subject } : subject;
  const caseSensitive = options.caseSensitive === true;
  const chars = charsOf(record.name, caseSensitive);
  const words = typeof query === "string" ? [query] : query;
  return mergeRanges(words.flatMap((word) => wordRanges(chars, word, record, caseSensitive)));
}

/** 按区间把文字切成「普通 / 命中」片段,渲染层直接 map。 */
export function splitByRanges(text: string, ranges: readonly HighlightRange[]): { text: string; hit: boolean }[] {
  const out: { text: string; hit: boolean }[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) out.push({ text: text.slice(cursor, range.start), hit: false });
    out.push({ text: text.slice(range.start, range.end), hit: true });
    cursor = range.end;
  }
  if (cursor < text.length) out.push({ text: text.slice(cursor), hit: false });
  return out;
}

export interface HighlightPart {
  text: string;
  hit: boolean;
}

/** 只影响区间结果的输入:文字、关键字、拼音列、大小写。 */
export interface HighlightPartsInput {
  text: string;
  query: string | readonly string[];
  namePinyin?: string | null;
  namePinyinInitials?: string | null;
  caseSensitive?: boolean;
}

const PARTS_CACHE_LIMIT = 4096;
/**
 * 只缓存当前关键字(含拼音列无关的部分)的结果:换关键字即清空,未分页大表里同一关键字的重渲染全部命中。
 * 满了按插入顺序丢最早的条目,而不是整体清空:超过上限的大表滚动时,刚画过的格子仍然命中。
 */
let partsQueryKey = "";
const partsCache = new Map<string, readonly HighlightPart[] | null>();

function queryKeyOf({ query, caseSensitive }: HighlightPartsInput): string {
  const words = typeof query === "string" ? query : query.join("\u0000");
  return `${caseSensitive === true ? 1 : 0}\u0001${words}`;
}

function partsKey({ text, namePinyin, namePinyinInitials }: HighlightPartsInput): string {
  return `${text}\u0001${namePinyin ?? ""}\u0001${namePinyinInitials ?? ""}`;
}

/**
 * `highlightRanges` + `splitByRanges` 的带缓存版:同一关键字下同一 (文字, 拼音列) 只算一次,无命中为 null。
 * 缓存只保留当前关键字的条目(换关键字即清空),上限 4096 条,满了丢最早写入的一条。返回的数组是共享的,调用方只读。
 */
export function highlightPartsOf(input: HighlightPartsInput): readonly HighlightPart[] | null {
  const queryKey = queryKeyOf(input);
  if (queryKey !== partsQueryKey) {
    partsCache.clear();
    partsQueryKey = queryKey;
  }
  const key = partsKey(input);
  const cached = partsCache.get(key);
  if (cached !== undefined) return cached;
  evictOldestParts();
  const subject: ChineseQuerySubject = { name: input.text, namePinyin: input.namePinyin, namePinyinInitials: input.namePinyinInitials };
  const ranges = highlightRanges(input.query, subject, { caseSensitive: input.caseSensitive });
  const parts = ranges.length > 0 ? splitByRanges(input.text, ranges) : null;
  partsCache.set(key, parts);
  return parts;
}

/** 写入新条目前腾出位置:Map 按插入顺序迭代,第一个键就是最早写入的。 */
function evictOldestParts(): void {
  if (partsCache.size < PARTS_CACHE_LIMIT) return;
  const oldest = partsCache.keys().next();
  if (!oldest.done) partsCache.delete(oldest.value);
}

/** 清空缓存(测试用)。 */
export function clearHighlightPartsCache(): void {
  partsCache.clear();
}

/** 当前缓存条数(测试用)。 */
export function highlightPartsCacheSize(): number {
  return partsCache.size;
}
