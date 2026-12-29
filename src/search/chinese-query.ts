/**
 * 中文检索工具:全库唯一的中文 / 拼音匹配实现(人员选择、表头检索、下拉过滤都走它),并给出「命中类型」和「排序」。
 *
 * 为什么要有命中类型:选人 / 选客户 / 选物料的下拉里,「完全相同」「别名命中」「名称命中」
 * 「编码命中」「拼音命中」「首字母命中」的相关度完全不同,调用方只做 filter 会把
 * 王小明排在王小明明后面。`chineseHitOf` 给出单条记录的最佳命中类型,
 * `rankChineseHits` 据此稳定排序。
 *
 * 规则:
 * - 查询先 trim + NFKC(全角 `ｗｘｍ`、`ＡＢ１２` 折成半角)+ 小写,字段同样折叠后再比较;
 * - 空查询命中全部(类型记为 `name`),排序时保持原顺序;
 * - 只有「纯 ASCII 字母/数字(可含空格、`-`、撇号)」的查询才会走拼音 / 首字母通道,
 *   含汉字的查询只比 名称 / 别名 / 编码 —— 拼音列里永远没有汉字;
 * - 拼音列里的空格、`-`、撇号一律忽略(`wang xiao ming` 与 `wangxiaoming` 等价)。
 *
 * 不带拼音字典:拼音与首字母由服务端 pypinyin 生成并落库(多音字、覆盖面客户端做不好),
 * 这里只对已落库的列做子串匹配,列缺失时回退到名称,保证记录不会从列表里消失。
 *
 * 纯函数、无 React,服务端也可导入。
 */
/** 可被拼音检索的记录:名称必填,两个拼音列都可缺省(缺省时回退到名称,记录不会从列表里消失)。 */
export interface PersonQuerySubject {
  name: string;
  namePinyin?: string | null;
  namePinyinInitials?: string | null;
}

/** 一条可被检索的记录:名称必填,其余字段都可缺省 / 为 null。 */
export interface ChineseQuerySubject extends PersonQuerySubject {
  /** `wangxiaoming` 或 `wang xiao ming`;空格 / `-` / 撇号会被忽略。 */
  namePinyin?: string | null;
  /** `wxm`。 */
  namePinyinInitials?: string | null;
  /** 别名 / 简称 / 客户自有叫法。 */
  aliases?: readonly (string | null | undefined)[];
  /** 编码 / 料号 / 工号:按 ASCII 子串、忽略大小写匹配。 */
  codes?: readonly (string | null | undefined)[];
}

/** 相关度从高到低:完全相同 > 别名 > 名称 > 编码 > 拼音 > 首字母。 */
export type ChineseHitKind = "exact" | "alias" | "name" | "code" | "pinyin" | "initials";

const KIND_ORDER: readonly ChineseHitKind[] = ["exact", "alias", "name", "code", "pinyin", "initials"];

/** 只有这类查询允许碰拼音列(另允许 `xi'an`、`wang-xiao-ming`)。 */
export const LATIN_QUERY = /^[a-z0-9 '’-]+$/;
export const PINYIN_NOISE = /[\s'’-]/g;

/** 折叠:NFKC(全角 → 半角)+ trim + 小写(高亮也用它,保证「命中」与「标出」同一套规则)。 */
export function fold(text: string | null | undefined): string {
  return (text ?? "").normalize("NFKC").trim().toLowerCase();
}

function foldAll(values: readonly (string | null | undefined)[] | undefined): string[] {
  const out: string[] = [];
  for (const value of values ?? []) {
    const folded = fold(value);
    if (folded) out.push(folded);
  }
  return out;
}

/** 单个类型内的强弱:前缀命中优于包含命中。 */
type Strength = "prefix" | "contains";

function strengthIn(haystacks: readonly string[], needle: string): Strength | null {
  let found: Strength | null = null;
  for (const hay of haystacks) {
    if (hay.startsWith(needle)) return "prefix";
    if (found === null && hay.includes(needle)) found = "contains";
  }
  return found;
}

interface Hit {
  kind: ChineseHitKind;
  strength: Strength;
}

/** 拼音通道:返回 pinyin / initials 的命中,不适用时返回 null。 */
function phoneticHit(needle: string, subject: ChineseQuerySubject): Hit | null {
  if (!LATIN_QUERY.test(needle)) return null;
  const spaceless = needle.replace(PINYIN_NOISE, "");
  if (!spaceless) return null;
  const pinyin = strengthIn([fold(subject.namePinyin).replace(PINYIN_NOISE, "")], spaceless);
  if (pinyin) return { kind: "pinyin", strength: pinyin };
  const initials = strengthIn([fold(subject.namePinyinInitials).replace(PINYIN_NOISE, "")], spaceless);
  return initials ? { kind: "initials", strength: initials } : null;
}

function textHit(needle: string, subject: ChineseQuerySubject): Hit | null {
  const name = fold(subject.name);
  const aliases = foldAll(subject.aliases);
  if (name === needle || aliases.includes(needle)) return { kind: "exact", strength: "prefix" };
  const alias = strengthIn(aliases, needle);
  if (alias) return { kind: "alias", strength: alias };
  const byName = strengthIn([name], needle);
  if (byName) return { kind: "name", strength: byName };
  const code = strengthIn(foldAll(subject.codes), needle);
  return code ? { kind: "code", strength: code } : null;
}

function hitOf(query: string, subject: ChineseQuerySubject): Hit | null {
  const needle = fold(query);
  if (!needle) return { kind: "name", strength: "prefix" };
  return textHit(needle, subject) ?? phoneticHit(needle, subject);
}

/** 这条记录对查询的最佳命中类型;没命中返回 null,空查询返回 `name`。 */
export function chineseHitOf(query: string, subject: ChineseQuerySubject): ChineseHitKind | null {
  return hitOf(query, subject)?.kind ?? null;
}

/** 是否命中(名称 / 别名 / 编码 / 拼音 / 首字母任一)。 */
export function matchesChineseQuery(query: string, subject: ChineseQuerySubject): boolean {
  return hitOf(query, subject) !== null;
}

interface Ranked<T> {
  item: T;
  index: number;
  rank: number;
}

/**
 * 单条记录的相关度序号(越小越靠前:类型 exact → initials,同类型前缀命中在前);没命中返回 null。
 * 给只能写比较函数的场合(antd `filterSort`)用,与 `rankChineseHits` 同一口径。
 */
export function chineseHitRank(query: string, subject: ChineseQuerySubject): number | null {
  const hit = hitOf(query, subject);
  if (!hit) return null;
  return KIND_ORDER.indexOf(hit.kind) * 2 + (hit.strength === "prefix" ? 0 : 1);
}

/**
 * 过滤并稳定排序:exact > alias > name > code > pinyin > initials;
 * 同类型内前缀命中在前,其余保持原顺序。
 */
export function rankChineseHits<T>(
  query: string,
  items: readonly T[],
  subjectOf: (item: T) => ChineseQuerySubject,
): T[] {
  const ranked: Ranked<T>[] = [];
  items.forEach((item, index) => {
    const rank = chineseHitRank(query, subjectOf(item));
    if (rank !== null) ranked.push({ item, index, rank });
  });
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.map((entry) => entry.item);
}
