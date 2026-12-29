/**
 * 拼音音节表(无声调,ü 写作 v):声母 × 韵母组合 + 少量拼读规则排除。
 * 只用于把服务端落库的无分隔全拼(`wangxiaoming`)按字切开,以便把拼音命中映射回汉字下标;
 * 允许少量「不存在但合规则」的组合 —— 切分还受首字母逐字约束,多出来的组合几乎不会造成误切。
 */

const INITIALS = ["", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "zh", "ch", "sh", "r", "z", "c", "s", "y", "w"];

const FINALS = (
  "a o e i u v ai ei ao ou an en ang eng ong er " +
  "ia ie iao iu ian in iang ing iong ua uo uai ui uan un uang ue ve"
).split(" ");

/** j / q / x 只拼 i 系与 u(ü)系韵母。 */
const JQX = new Set(["j", "q", "x"]);
/** 这些声母不拼 i 系复韵母(ia / ie / ian ……)。 */
const NO_I_MEDIAL = new Set(["zh", "ch", "sh", "r", "z", "c", "s", "g", "k", "h", "f", "w"]);

function jqxFinal(final: string): boolean {
  return final.startsWith("i") || final.startsWith("u");
}

function veInitial(initial: string): boolean {
  return initial === "n" || initial === "l";
}

function iMedialBlocked(initial: string, final: string): boolean {
  return final.length > 1 && final.startsWith("i") && NO_I_MEDIAL.has(initial);
}

/** 零声母音节在规范拼写里由 y / w 打头;i / u 系韵母单独出现不成音节。 */
function bareVowelBlocked(initial: string, final: string): boolean {
  if (initial !== "") return false;
  return final.startsWith("i") || final.startsWith("u") || final === "v";
}

function allowed(initial: string, final: string): boolean {
  if (JQX.has(initial)) return jqxFinal(final);
  if (final === "v" || final === "ve") return veInitial(initial);
  if (iMedialBlocked(initial, final)) return false;
  if (bareVowelBlocked(initial, final)) return false;
  return true;
}

function buildSyllables(): ReadonlySet<string> {
  const out = new Set<string>();
  for (const initial of INITIALS) {
    for (const final of FINALS) if (allowed(initial, final)) out.add(initial + final);
  }
  // pypinyin 也可能输出 lue / nue(ü 写成 u)
  out.add("lue");
  out.add("nue");
  return out;
}

export const PINYIN_SYLLABLES: ReadonlySet<string> = buildSyllables();

/** 最长音节长度(zhuang / shuang / chuang = 6)。 */
export const MAX_SYLLABLE_LENGTH = 6;
