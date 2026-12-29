/**
 * `PlateInput` 编辑中的草稿:牵引车(省份格 + 输入框里的其余)+ 可选的挂车一段(省份 + 中间 + 尾字 挂 / 超)。
 * 只做结构拆合(`/` 两边、省份开头、挂车末位),车牌规则一律调 `../plate`(挂车尾字只取 `PLATE_TRAILER_SUFFIXES`);
 * 按键时只把英文字母转大写(等长,光标不动),其余原样,失焦后才规范;超出长度上限的一次编辑整次不收(`withinCap`)。
 * 值:「<牵引车>/<挂车>」(编辑过的一对一律用 `/` 连);牵引车省份之后还空着时只出牵引车(不出「/挂车」)。
 */

import {
  PLATE_MAX_LENGTH,
  PLATE_REST_MAX,
  PLATE_TRAILER_BODY_MAX,
  PLATE_TRAILER_SUFFIXES,
  isPlateProvince,
  plateText,
  splitPlate,
  splitTrailer,
  withPlateSuffix,
  type PlateTrailerParts,
} from "../plate/plate";

/** 挂车尾字(`PLATE_TRAILER_SUFFIXES` 之一)。 */
export type TrailerKind = Exclude<PlateTrailerParts["kind"], "">;

/** 新开挂车的缺省尾字。 */
export const DEFAULT_TRAILER_KIND: TrailerKind = PLATE_TRAILER_SUFFIXES[0];

export interface TrailerDraft {
  province: string;
  /** 省份与尾字之间(按键只转大写,其余原样)。 */
  body: string;
  /** 挂车尾字;已有值里缺尾字的(残缺写法)为 ""。 */
  kind: TrailerKind | "";
}

export interface PlateDraft {
  province: string;
  /** 牵引车省份之后(按键只转大写,其余原样)。 */
  rest: string;
  /** 挂车一段;没有为 null。 */
  trailer: TrailerDraft | null;
}

const isKind = (char: string): char is TrailerKind => (PLATE_TRAILER_SUFFIXES as readonly string[]).includes(char);

/** 按键时的改写:只把英文字母转大写(等长,不动空白与间隔符,光标位置不变)。 */
export const upperAscii = (raw: string): string => raw.replace(/[a-z]+/g, (letters) => letters.toUpperCase());

const lengthOf = (text: string | undefined): number => plateText(text).length;

/**
 * 一次编辑后的草稿是否在长度上限内:牵引车省份之后至多 `PLATE_REST_MAX`、挂车中间至多 `PLATE_TRAILER_BODY_MAX`、整值至多
 * `maxLength`(宿主只能调低;整值按实际要发出的字符串 `emitted` 量)。只看结果,不做截断合并:超限的这次编辑整次不收(保留原草稿);变短总是可以(已有超长值能逐字删)。
 */
export function withinCap(prev: PlateDraft, next: PlateDraft, maxLength: number = PLATE_MAX_LENGTH, emitted: string = draftValue(next)): boolean {
  const fits = (after: number, before: number, cap: number) => after <= cap || after <= before;
  return (
    fits(lengthOf(next.rest), lengthOf(prev.rest), PLATE_REST_MAX) &&
    fits(lengthOf(next.trailer?.body), lengthOf(prev.trailer?.body), PLATE_TRAILER_BODY_MAX) &&
    fits(emitted.length, draftValue(prev).length, Math.min(maxLength, PLATE_MAX_LENGTH))
  );
}

/** 挂车一段(规范写法)拆成 省份 + 中间 + 尾字。 */
function trailerOf(text: string, fallbackKind: TrailerKind | ""): TrailerDraft {
  const { province, rest } = splitPlate(text);
  const last = rest.slice(-1);
  return isKind(last) ? { province, body: rest.slice(0, -1), kind: last } : { province, body: rest, kind: fallbackKind };
}

/** 在第一个 `/` 处切开;没有 `/` 时挂车为 null。 */
function cut(text: string): [string, string | null] {
  const at = text.indexOf("/");
  return at < 0 ? [text, null] : [text.slice(0, at), text.slice(at + 1)];
}

/** 牵引车 + 挂车两段(规范写法):合格的一对按 `splitTrailer` 拆(含不带 `/` 的),否则按第一个 `/` 拆。 */
function pairOf(text: string): [string, string | null] {
  const pair = splitTrailer(text);
  return pair.kind ? [pair.tractor, pair.trailer] : cut(text);
}

/** 值 → 草稿(失焦、外部改值时):挂车照原样拆,不补尾字。 */
export function draftOf(value: string | null | undefined): PlateDraft {
  const [tractor, trailer] = pairOf(plateText(value));
  return { ...splitPlate(tractor), trailer: trailer === null ? null : trailerOf(trailer, "") };
}

/** 挂车一段的规范写法;中间还没填为 ""(空挂车不进值)。 */
export function trailerText(trailer: TrailerDraft | null): string {
  if (!trailer || plateText(trailer.body) === "") return "";
  return plateText(trailer.province + trailer.body + trailer.kind);
}

/** 牵引车的规范写法。 */
export function tractorText(draft: PlateDraft): string {
  return plateText(draft.province + draft.rest);
}

/** 草稿 → 值:牵引车;牵引车省份之后有字且挂车非空时接 `/` + 挂车(主车牌清空时挂车留在草稿里,不进值)。 */
export function draftValue(draft: PlateDraft): string {
  const trailer = plateText(draft.rest) === "" ? "" : trailerText(draft.trailer);
  return trailer ? `${tractorText(draft)}/${trailer}` : tractorText(draft);
}

/** 新开的挂车一段:省份缺省同牵引车,尾字缺省 挂。 */
export function newTrailer(province: string): TrailerDraft {
  return { province, body: "", kind: DEFAULT_TRAILER_KIND };
}

/**
 * 主输入框打的 / 粘贴的文字:开头的省份落进省份格;带 `/` 或本身是一整对(牵引车 + 挂车)时拆出挂车一段
 * (`split: true`,焦点该去挂车)。`/` 后面还没字时保留已有的挂车。
 */
export function typedMain(draft: PlateDraft, raw: string): { draft: PlateDraft; split: boolean } {
  const normal = plateText(raw);
  const own = isPlateProvince(normal.charAt(0));
  const full = own ? normal : draft.province + normal;
  const [tractor, trailer] = pairOf(full);
  if (trailer !== null) {
    const head = splitPlate(tractor);
    const next = trailer === "" && draft.trailer ? draft.trailer : trailerOf(trailer, DEFAULT_TRAILER_KIND);
    return { draft: { ...head, trailer: { ...next, province: next.province || head.province } }, split: true };
  }
  const head = own ? { province: normal.charAt(0), rest: normal.slice(1) } : { province: draft.province, rest: upperAscii(raw) };
  return { draft: { ...head, trailer: draft.trailer }, split: false };
}

/** 粘贴进挂车输入框的是一整对(带 `/` 或牵引车 + 挂车相连):整对替换两段。 */
function pastedPair(draft: PlateDraft, raw: string): PlateDraft | null {
  const normal = plateText(raw);
  const full = isPlateProvince(normal.charAt(0)) ? normal : draft.province + normal;
  if (!normal.includes("/") && !splitTrailer(full).kind) return null;
  return typedMain({ ...draft, trailer: null }, raw).draft;
}

/** 挂车输入框里打的 / 粘贴的:整对拆成两段;否则开头的省份落进挂车省份,末位尾字落进尾字,其余原样。 */
export function typedTrailerBox(draft: PlateDraft, raw: string): PlateDraft {
  if (!draft.trailer) return draft;
  return pastedPair(draft, raw) ?? { ...draft, trailer: typedTrailer(draft.trailer, raw) };
}

/** 挂车一段里打的:开头的省份落进挂车省份,末位尾字落进尾字,其余原样。 */
function typedTrailer(trailer: TrailerDraft, raw: string): TrailerDraft {
  const normal = plateText(raw);
  const own = isPlateProvince(normal.charAt(0));
  const province = own ? normal.charAt(0) : trailer.province;
  const body = own ? normal.slice(1) : upperAscii(raw);
  const last = plateText(body).slice(-1);
  if (isKind(last)) return { province, body: plateText(body).slice(0, -1), kind: last };
  return { province, body, kind: trailer.kind };
}

/** 主车牌换尾字(`""` 去掉)。 */
export function withSuffix(draft: PlateDraft, suffix: string): PlateDraft {
  return { ...draft, rest: withPlateSuffix(draft.rest, suffix) };
}

/** 挂车尾字切换:按 `PLATE_TRAILER_SUFFIXES` 轮转(缺尾字的取第一个)。 */
export function toggledKind(kind: TrailerKind | ""): TrailerKind {
  if (!kind) return DEFAULT_TRAILER_KIND;
  const at = PLATE_TRAILER_SUFFIXES.indexOf(kind);
  return PLATE_TRAILER_SUFFIXES[(at + 1) % PLATE_TRAILER_SUFFIXES.length] ?? DEFAULT_TRAILER_KIND;
}
