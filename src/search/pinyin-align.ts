/**
 * 把服务端落库的全拼按「一字一段」切开:第 i 段必须以第 i 个首字母开头(首字母与字数相等时),
 * 且是合法音节;拉丁字母 / 数字原样占一段(「王小明A」→ wang xiao ming a)。
 * 拼音列自带分隔符(`wang xiao ming`、`xi'an`)且段数等于字数时直接按分隔符切。
 * 首字母约束切不开(多音字与首字母不一致)时不带首字母再切一次;仍切不开(儿化、字数对不上)
 * 或有多种切法时返回 null,调用方退回整段高亮。标点 / 符号不占字,两列里的也一并去掉。
 */
import { fold } from "./chinese-query";
import { MAX_SYLLABLE_LENGTH, PINYIN_SYLLABLES } from "./pinyin-syllables";

const ASCII_ALNUM = /^[a-z0-9]$/;
const SEPARATORS = /[\s'’-]+/;
/** 对齐时忽略的字符:拼音分隔符 + 标点 / 符号(「阿依古丽·买买提」的「·」不占字,列里的也去掉)。 */
const ALIGN_NOISE = /[\s'’\p{P}\p{S}]/gu;

export function stripAlignNoise(text: string): string {
  return text.replace(ALIGN_NOISE, "");
}

interface AlignInput {
  /** 每个参与对齐的字(已折叠),空白已剔除。 */
  slots: readonly string[];
  /** 已折叠、去分隔符的全拼。 */
  pinyin: string;
  /** 已折叠、去分隔符的首字母;长度与字数不等时不作约束。 */
  initials: string;
}

function pieceFits(piece: string, slot: string, initial: string | undefined): boolean {
  if (ASCII_ALNUM.test(slot)) return piece === slot;
  if (!PINYIN_SYLLABLES.has(piece)) return false;
  return initial === undefined || piece.startsWith(initial);
}

function candidateSizes(input: AlignInput, useInitials: boolean, i: number, p: number): number[] {
  const { slots, pinyin, initials } = input;
  const out: number[] = [];
  const initial = useInitials ? initials[i] : undefined;
  for (let size = 1; size <= MAX_SYLLABLE_LENGTH && p + size <= pinyin.length; size += 1) {
    if (pieceFits(pinyin.slice(p, p + size), slots[i] ?? "", initial)) out.push(size);
  }
  return out;
}

/** 记忆化计数:从第 i 字、拼音第 p 位起有几种切法(数到 2 为止,只需分辨「唯一 / 有歧义」)。 */
function splitCount(input: AlignInput, useInitials: boolean, memo: Map<number, number>, i: number, p: number): number {
  const { slots, pinyin } = input;
  if (i === slots.length) return p === pinyin.length ? 1 : 0;
  const key = i * (pinyin.length + 1) + p;
  const known = memo.get(key);
  if (known !== undefined) return known;
  let total = 0;
  for (const size of candidateSizes(input, useInitials, i, p)) {
    total = Math.min(2, total + splitCount(input, useInitials, memo, i + 1, p + size));
    if (total === 2) break;
  }
  memo.set(key, total);
  return total;
}

function countSplits(input: AlignInput, useInitials: boolean) {
  const memo = new Map<number, number>();
  return {
    count: (i: number, p: number) => splitCount(input, useInitials, memo, i, p),
    sizesAt: (i: number, p: number) => candidateSizes(input, useInitials, i, p),
  };
}

/** 唯一的切法 → 每段长度;切不开或有多种切法(如 wanan = wa|nan / wan|an)→ null,宁可整段标也不标错。 */
function solve(input: AlignInput, useInitials: boolean): number[] | null {
  const { count, sizesAt } = countSplits(input, useInitials);
  if (count(0, 0) !== 1) return null;
  const lengths: number[] = [];
  let p = 0;
  for (let i = 0; i < input.slots.length; i += 1) {
    const size = sizesAt(i, p).find((candidate) => count(i + 1, p + candidate) === 1) ?? 0;
    lengths.push(size);
    p += size;
  }
  return lengths;
}

/** 拼音列自带分隔符且段数等于字数:直接按分隔符切。 */
function splitBySeparators(rawPinyin: string, count: number): number[] | null {
  const parts = rawPinyin.split(SEPARATORS).map(stripAlignNoise).filter(Boolean);
  return parts.length === count ? parts.map((part) => part.length) : null;
}

/** 每个字在去分隔符全拼里占几位;对不齐返回 null。 */
export function alignPinyin(slots: readonly string[], namePinyin: string | null | undefined, namePinyinInitials: string | null | undefined): number[] | null {
  const raw = fold(namePinyin);
  if (!raw || slots.length === 0) return null;
  const bySeparator = splitBySeparators(raw, slots.length);
  if (bySeparator) return bySeparator;
  const initials = stripAlignNoise(fold(namePinyinInitials));
  const input = { slots, pinyin: stripAlignNoise(raw), initials };
  // 首字母与全拼不一致(多音字「单」= d / shan)时,不带首字母再按全拼切一次:命中的是全拼列。
  const constrained = initials.length === slots.length ? solve(input, true) : null;
  return constrained ?? solve(input, false);
}
