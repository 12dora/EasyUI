/**
 * 大陆车牌的规范写法与格式(纯函数,不含 React / antd)。前端唯一的规则属主:`PlateInput` / `FieldPlate` 与宿主的提交前检查都调这里,
 * 宿主不再另写一份正则。宿主后端(Python)保留自己的属主,两边由共用用例 `plate-cases.json`(`@easy-enterprise/ui/plate/cases.json`)锁住。
 *
 * 规范写法:NFKC(全角折半角)、去空白与 `·` `・` `-` `.`、大写;空为 ""。
 * 一块车牌 = 省份 + 发牌机关字母 + 下列之一(末位可为尾字 `PLATE_SUFFIXES`:挂 / 超 / 学 / 警 / 港 / 澳;超 = 超限挂车):
 *   普通 5 位;新能源小型 6 位(第 1 位 A–H / J / K / D,第 2 位字母或数字,后 4 位数字);新能源大型 6 位(5 位数字 + D / F)。
 * 一栏里可写牵引车 + 一块以 挂 或 超 结尾的挂车,之间 `/` 或直接相连。新能源不用切换模式:按位数自动认。
 */

/** 省级简称(规则用的全集,顺序与后端一致)。 */
export const PLATE_PROVINCES = "京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼";

/** 省份选择的缺省常用(排在最前);宿主经 `PlateInput frequentProvinces` 改。 */
export const DEFAULT_FREQUENT_PROVINCES: readonly string[] = ["浙", "苏", "沪", "皖", "赣", "闽", "鲁", "粤"];

/** 发牌机关字母(1 位)。 */
const AUTHORITY_LENGTH = 1;

/** 普通车牌在发牌机关字母之后的号段位数(4 位 + 末位字母/数字/尾字)。 */
const ORDINARY_TAIL_LENGTH = 5;

/** 新能源车牌在发牌机关字母之后的号段位数(小型:2 位标识 + 4 位数字;大型:5 位数字 + D / F)。 */
const NEW_ENERGY_TAIL_LENGTH = 6;

/** 挂车在发牌机关字母与尾字(挂 / 超)之间的号段位数。 */
const TRAILER_BODY_TAIL_LENGTH = 4;

/** 车牌输入的上限(牵引车 + 挂车规范后至多 16 个字,留出空白与间隔符;同后端 `PLATE_MAX_LENGTH`)。 */
export const PLATE_MAX_LENGTH = 20;

/** 一辆车的最短规范写法(「京A12345」7 个字);更短的简写不当一辆车(同车比对、历史车牌)。 */
export const PLATE_MIN_LENGTH = 7;

/** 单块车牌在省份之后的最长位数(发牌机关字母 1 位 + 至多 6 位 = 7,覆盖普通含尾字与新能源)。 */
export const PLATE_REST_MAX = AUTHORITY_LENGTH + Math.max(ORDINARY_TAIL_LENGTH, NEW_ENERGY_TAIL_LENGTH);

/** 挂车在省份与尾字(挂 / 超)之间的最长位数(发牌机关字母 1 位 + 4 位 = 5)。 */
export const PLATE_TRAILER_BODY_MAX = AUTHORITY_LENGTH + TRAILER_BODY_TAIL_LENGTH;

/** 格式不正确时的缺省提示。 */
export const PLATE_INVALID_MESSAGE = "车牌格式不正确";

/** 单块车牌末位认的尾字:挂 挂车、超 超限挂车、学 教练车、警 警车、港 / 澳 粤港澳入出境车。打进来的都认。 */
export const PLATE_SUFFIXES: readonly string[] = ["挂", "超", "学", "警", "港", "澳"];

/** 车牌输入「尾字」选择里列的尾字:常见挂车尾字为 挂 / 超(其余尾字照样可打)。 */
export const PLATE_SUFFIX_CHOICES: readonly string[] = ["挂", "超"];

/** 挂车(一栏里牵引车之后那一块)的尾字。 */
export const PLATE_TRAILER_SUFFIXES = ["挂", "超"] as const;

/** 挂车尾字之一。 */
type TrailerSuffix = (typeof PLATE_TRAILER_SUFFIXES)[number];

const AUTHORITY = `[A-Z]{${AUTHORITY_LENGTH}}`;
const ORDINARY_TAIL = `[A-Z0-9]{${ORDINARY_TAIL_LENGTH - 1}}[A-Z0-9${PLATE_SUFFIXES.join("")}]`;
const NEW_ENERGY_TAIL = `[DABCEFGHJK][A-HJ-NP-Z0-9][0-9]{${NEW_ENERGY_TAIL_LENGTH - 2}}|[0-9]{${NEW_ENERGY_TAIL_LENGTH - 1}}[DF]`;
const TRAILER_TAIL = `[A-Z0-9]{${TRAILER_BODY_TAIL_LENGTH}}[${PLATE_TRAILER_SUFFIXES.join("")}]`;

const ONE = `[${PLATE_PROVINCES}]${AUTHORITY}(?:${ORDINARY_TAIL}|${NEW_ENERGY_TAIL})`;
const TRAILER = `[${PLATE_PROVINCES}]${AUTHORITY}${TRAILER_TAIL}`;
const PLATE = new RegExp(`^${ONE}(?:/?${TRAILER})?$`);
/** 牵引车 + 挂车:两块分开取。 */
const PAIR = new RegExp(`^(${ONE})/?(${TRAILER})$`);
/** 新能源(第一块 8 个字):小型 D / F 等开头 6 位,或大型 5 位数字 + D / F。 */
const NEW_ENERGY = new RegExp(`^[${PLATE_PROVINCES}]${AUTHORITY}(?:${NEW_ENERGY_TAIL})(?:/|[${PLATE_PROVINCES}]|$)`);

/**
 * 去掉的空白 = Python `str.split()` 认的全部空白(含 `\x1c`–`\x1f`、`\x85`)再加 U+FEFF(BOM / 零宽不换行空格,粘贴常带):
 * JS `\s` 已含 U+FEFF,缺 `\x1c`–`\x1f` 与 `\x85`,这里补上。宿主后端属主同步去掉 U+FEFF。
 */
const PLATE_SPACES = /[\s\x1c-\x1f\x85]+/g;

/** 车牌规范写法(同后端 `plate_text`:NFKC、去空白与 `·` `・` `-` `.`、大写);空为 ""。 */
export function plateText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKC")
    .replace(PLATE_SPACES, "")
    .replace(/[·・.-]/g, "")
    .toUpperCase();
}

/** 规范后是合格车牌(空不算合格)。 */
export function isPlate(value: string | null | undefined): boolean {
  return PLATE.test(plateText(value));
}

/** 车牌格式不正确(空不算:车牌可以不填;同后端 `plate_problem` 非空)。 */
export function plateInvalid(value: string | null | undefined): boolean {
  const text = plateText(value);
  return text !== "" && !PLATE.test(text);
}

/** 格式不正确返回提示,没问题(含空)返回 null。 */
export function plateProblem(value: string | null | undefined, message: string = PLATE_INVALID_MESSAGE): string | null {
  return plateInvalid(value) ? message : null;
}

/** 预填用的车牌:合格才带规范写法,不合格的(「浙」「客户自提」…)为 undefined(同后端 `prefill_plate`)。 */
export function prefillPlate(value: string | null | undefined): string | undefined {
  const text = plateText(value);
  return text && PLATE.test(text) ? text : undefined;
}

/** 同车比对用的键:规范写法去掉 `/`;不合格或短于 `PLATE_MIN_LENGTH` 的为 undefined(同后端 `plate_key`)。 */
export function plateKey(value: string | null | undefined): string | undefined {
  const text = prefillPlate(value);
  if (text === undefined) return undefined;
  const key = text.replace(/\//g, "");
  return key.length >= PLATE_MIN_LENGTH ? key : undefined;
}

/** 合格且第一块是新能源(8 个字)。 */
export function isNewEnergyPlate(value: string | null | undefined): boolean {
  const text = plateText(value);
  return PLATE.test(text) && NEW_ENERGY.test(text);
}

/** 单个字是省级简称。 */
export function isPlateProvince(char: string | null | undefined): boolean {
  return typeof char === "string" && char.length === 1 && PLATE_PROVINCES.includes(char);
}

/** 拆成 省份 + 其余(都按规范写法);不以省份开头的(残缺 / 历史写法)省份为 ""、其余为整串。 */
export function splitPlate(value: string | null | undefined): { province: string; rest: string } {
  const text = plateText(value);
  const head = text.charAt(0);
  return isPlateProvince(head) ? { province: head, rest: text.slice(1) } : { province: "", rest: text };
}

/** `splitTrailer` 的结果:`tractor` 牵引车(或唯一一块)、`trailer` 挂车,都按规范写法;`kind` 挂车末位(挂 / 超)。 */
export interface PlateTrailerParts {
  tractor: string;
  trailer: string;
  kind: TrailerSuffix | "";
}

/**
 * 拆出牵引车与挂车(按规范写法,去掉中间的 `/`):合格的「牵引车 + 挂车」才拆;单块车牌、不合格的写法
 * `tractor` 为整串规范写法、`trailer` 与 `kind` 为 ""。窄格子里的车牌输入靠它把挂车收成「+挂」。
 */
export function splitTrailer(value: string | null | undefined): PlateTrailerParts {
  const text = plateText(value);
  const match = PAIR.exec(text);
  const tractor = match?.[1];
  const trailer = match?.[2];
  if (!tractor || !trailer) return { tractor: text, trailer: "", kind: "" };
  return { tractor, trailer, kind: trailer.slice(-1) as TrailerSuffix };
}

/** 末位是尾字(`PLATE_SUFFIXES`)就返回它,否则 ""。 */
export function plateSuffixOf(value: string | null | undefined): string {
  const last = plateText(value).slice(-1);
  return PLATE_SUFFIXES.includes(last) ? last : "";
}

/** 写满的普通车牌(发牌机关字母之后 5 位):选尾字时尾字占第 5 位。 */
const FULL_BODY = new RegExp(`^${AUTHORITY}[A-Z0-9]{${ORDINARY_TAIL_LENGTH}}$`);

/**
 * 换尾字:`text`(原样,不规范;可带省份)末位已是尾字就换成 `suffix`;写满的普通车牌(字母 + 5 位)尾字占第 5 位,替换末位;
 * 否则接在后面。`suffix` 为 "" 时只去掉末位尾字。车牌输入的「尾字」选择用它(只改末位,其余按键原样保留)。
 */
export function withPlateSuffix(text: string, suffix: string): string {
  const trimmed = text.replace(PLATE_SPACES, "");
  const replaces = PLATE_SUFFIXES.includes(trimmed.slice(-1)) || (suffix !== "" && FULL_BODY.test(splitPlate(trimmed).rest));
  return (replaces ? trimmed.slice(0, -1) : trimmed) + suffix;
}

/** 省份选择的顺序:常用(去掉非省份与重复)在前,其余按全集顺序。 */
export function orderedProvinces(frequent: readonly string[] = DEFAULT_FREQUENT_PROVINCES): { frequent: string[]; others: string[] } {
  const first = [...new Set(frequent.filter((char) => isPlateProvince(char)))];
  return { frequent: first, others: [...PLATE_PROVINCES].filter((char) => !first.includes(char)) };
}

/** antd 表单规则(`FormField rules`):格式不正确时报 `message`;空不报(必填另写 `required`)。 */
export function plateRule(message: string = PLATE_INVALID_MESSAGE) {
  return {
    validator: async (_rule: unknown, value: unknown): Promise<void> => {
      if (typeof value === "string" && plateInvalid(value)) throw new Error(message);
    },
  };
}
