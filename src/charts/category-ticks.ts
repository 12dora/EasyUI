/**
 * 分类轴刻度(纯函数,无 React / DOM):标签文字 → 按估算宽度抽样,相邻标签不重叠、不因拥挤截断成「…」。
 * 宿主可用 `categoryTick` 自定刻度文字(如日序列只在月初写 `10月`),抽样仍在其上生效。
 */
import { AXIS_FONT, fitLabel, labelWidth } from "./geometry";
import type { ChartCategoryTick } from "./types";

/** 相邻两个标签之间至少留的像素。 */
export const TICK_GAP = 6;
/** 标签宽度上限:更长的分类名(产品、地区全称)截断到这个宽度,不为它把轴抽得过稀。 */
const TICK_LABEL_CAP = AXIS_FONT * 6;

export interface CategoryTick {
  /** 分类下标。 */
  index: number;
  /** 显示的文字(超过 `TICK_LABEL_CAP` 才截断;一般就是完整文字)。 */
  text: string;
  /** 文字中心 x:分类中心夹在图区内,首尾标签不伸出图外。 */
  x: number;
}

/** `YYYY-MM-DD`:首个与元旦写 `YYYY/M/D`,其余 `M/D`(不补零)。 */
function dailyText(label: string, index: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
  if (!match) return null;
  const [, year = "", month = "", day = ""] = match;
  const text = `${Number(month)}/${Number(day)}`;
  return index === 0 || (month === "01" && day === "01") ? `${year}/${text}` : text;
}

/** `YYYY-MM`:首个与一月写年份,其余只写月。 */
function monthlyText(label: string, index: number): string | null {
  const match = /^(\d{4})-(\d{2})$/.exec(label);
  if (!match) return null;
  const [, year = "", month = ""] = match;
  return index === 0 || month === "01" ? year : month;
}

/** `YYYY-Qn`:首个与一季度写年份,其余 `Qn`。 */
function quarterlyText(label: string, index: number): string | null {
  const match = /^(\d{4})-Q([1-4])$/i.exec(label);
  if (!match) return null;
  const [, year = "", quarter = ""] = match;
  return index === 0 || quarter === "1" ? year : `Q${quarter}`;
}

/**
 * 缺省刻度文字:日 / 月 / 季序列紧凑书写(普通刻度只写周期,日序列 `M/D`;首个与年初带年份,
 * 密集轴才不会全部是同一个年份前缀);其余标签原样。
 */
export function defaultCategoryTick(label: string, index: number): string {
  return dailyText(label, index) ?? monthlyText(label, index) ?? quarterlyText(label, index) ?? label;
}

/** 缺省刻度抽样时优先落的周期起点:日序列 = 换月处,月序列 = 季度起点,季序列 = 每季。 */
function isPeriodStart(labels: readonly string[], index: number): boolean {
  const label = labels[index] ?? "";
  const day = /^(\d{4}-\d{2})-\d{2}$/.exec(label);
  if (day) return day[1] !== /^(\d{4}-\d{2})-\d{2}$/.exec(labels[index - 1] ?? "")?.[1];
  const month = /^\d{4}-(\d{2})$/.exec(label)?.[1];
  if (month !== undefined) return ["01", "04", "07", "10"].includes(month);
  return /^\d{4}-Q[1-4]$/i.test(label);
}

/** 在首尾之间贪心挑选:与上一个已选标签、与末尾都放得下(`fits`)才选(首尾另行保留)。 */
function pickSpaced(middle: readonly CategoryTick[], first: CategoryTick, last: CategoryTick, fits: (a: CategoryTick, b: CategoryTick) => boolean): CategoryTick[] {
  const picked: CategoryTick[] = [];
  let previous = first;
  for (const candidate of middle) {
    if (fits(previous, candidate) && fits(candidate, last)) {
      picked.push(candidate);
      previous = candidate;
    }
  }
  return picked;
}

/** 文字(超过 `TICK_LABEL_CAP` 的截断)+ 宽度 + 位置:中心夹在 `range` 内,首尾标签不伸出图区。 */
function candidatesOf(labels: readonly string[], centers: readonly number[], range: readonly [number, number], tick: ChartCategoryTick | undefined): CategoryTick[] {
  const [start, end] = range;
  return labels.flatMap((label, index) => {
    const raw = tick ? tick(label, index, labels) : defaultCategoryTick(label, index);
    if (!raw) return [];
    const text = fitLabel(raw, TICK_LABEL_CAP, AXIS_FONT);
    const width = labelWidth(text, AXIS_FONT);
    const x = Math.min(Math.max(centers[index] ?? start, start + width / 2), end - width / 2);
    return [{ index, text, x }];
  });
}

/** 周期起点太稀时(含首尾不足该数)才用等距刻度补空档;够多就只留周期起点。 */
const MIN_PERIOD_TICKS = 5;

interface Spacing {
  fits: (a: CategoryTick, b: CategoryTick) => boolean;
  /** 相邻两个刻度中心的最小间距。 */
  need: number;
}

/** 已选刻度之间能再放下一个的空档(间距 ≥ 2 × need),最宽的在前。 */
function wideGaps(picked: readonly CategoryTick[], need: number): { a: CategoryTick; b: CategoryTick }[] {
  const gaps = picked.flatMap((a, position) => {
    const b = picked[position + 1];
    return b && b.x - a.x >= 2 * need ? [{ a, b }] : [];
  });
  return gaps.sort((p, q) => q.b.x - q.a.x - (p.b.x - p.a.x));
}

/** 空档 (a, b) 中点附近、与两端都放得下的候选;没有则 null。 */
function midpointPick(pool: readonly CategoryTick[], a: CategoryTick, b: CategoryTick, fits: Spacing["fits"]): CategoryTick | null {
  const mid = (a.x + b.x) / 2;
  let best: CategoryTick | null = null;
  for (const candidate of pool) {
    if (candidate.index <= a.index || candidate.index >= b.index || !fits(a, candidate) || !fits(candidate, b)) continue;
    if (!best || Math.abs(candidate.x - mid) < Math.abs(best.x - mid)) best = candidate;
  }
  return best;
}

/** 在最宽的可补空档中点补一个刻度;没有可补的返回 null。 */
function insertOne(picked: readonly CategoryTick[], pool: readonly CategoryTick[], spacing: Spacing): CategoryTick[] | null {
  for (const { a, b } of wideGaps(picked, spacing.need)) {
    const pick = midpointPick(pool, a, b, spacing.fits);
    if (pick) return [...picked, pick].sort((p, q) => p.index - q.index);
  }
  return null;
}

/** 反复补宽空档(优先中点附近),直到没有放得下的空档;`seed` 含首尾,已有刻度不动。 */
function fillGaps(seed: readonly CategoryTick[], pool: readonly CategoryTick[], spacing: Spacing): CategoryTick[] {
  let current = [...seed];
  for (let next = insertOne(current, pool, spacing); next; next = insertOne(current, pool, spacing)) current = next;
  return current;
}

interface MiddleInput {
  head: CategoryTick;
  tail: CategoryTick;
  middle: readonly CategoryTick[];
  labels: readonly string[];
  preferStarts: boolean;
  spacing: Spacing;
}

/** 首尾之间的刻度:缺省文字时优先周期起点;起点太稀(或没有)时用等距刻度补宽空档。 */
function middleTicks({ head, tail, middle, labels, preferStarts, spacing }: MiddleInput): CategoryTick[] {
  const starts = preferStarts ? middle.filter((candidate) => isPeriodStart(labels, candidate.index)) : [];
  const picked = pickSpaced(starts, head, tail, spacing.fits);
  if (picked.length === 0) return pickSpaced(middle, head, tail, spacing.fits);
  if (picked.length + 2 >= MIN_PERIOD_TICKS) return picked;
  return fillGaps([head, ...picked, tail], middle, spacing).slice(1, -1);
}

/** 抽样:全部放得下就全显示;否则首个 + 中间(缺省时优先周期起点)+ 末个(与首个放得下时)。 */
function thin(candidates: readonly CategoryTick[], labels: readonly string[], preferStarts: boolean): CategoryTick[] {
  const need = Math.max(...candidates.map((candidate) => labelWidth(candidate.text, AXIS_FONT))) + TICK_GAP;
  const fits = (a: CategoryTick, b: CategoryTick): boolean => Math.abs(b.x - a.x) >= need;
  if (candidates.every((candidate, position) => position === 0 || fits(candidates[position - 1] ?? candidate, candidate))) return [...candidates];
  const head = candidates[0];
  const tail = candidates[candidates.length - 1];
  if (!head || !tail) return [];
  if (!fits(head, tail)) return [head];
  const middle = candidates.slice(1, -1);
  return [head, ...middleTicks({ head, tail, middle, labels, preferStarts, spacing: { fits, need } }), tail];
}


/**
 * 分类轴刻度:`tick`(宿主 `categoryTick`)给出每个分类的文字,`null` / 空串 = 该处不写;缺省按 `defaultCategoryTick`。
 * `centers` = 每个分类的中心 x,`range` = 图区 [左, 右]:标签中心夹在图区内(首尾标签不伸出图外)。
 * 按估算文字宽度抽样,保证相邻显示的标签不重叠(间距 ≥ 较宽者 + `TICK_GAP`);首尾放得下时总保留;
 * 缺省文字时优先落在周期起点(起点太稀时等距补足)。超过 `TICK_LABEL_CAP` 的长标签截断。
 */
export function categoryTicks(labels: readonly string[], centers: readonly number[], range: readonly [number, number], tick?: ChartCategoryTick): CategoryTick[] {
  const candidates = candidatesOf(labels, centers, range, tick);
  return candidates.length <= 1 ? candidates : thin(candidates, labels, !tick);
}
