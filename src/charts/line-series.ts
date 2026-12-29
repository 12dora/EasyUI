/**
 * 折线图的序列模型(纯函数):把 `data` 按 `series` 拆成一条或多条线,分类(x)对齐到同一组标签;
 * 多序列的提示框行与读屏摘要也在这里。单序列原样保留 `data` 的顺序与重复标签。
 */
import { seriesRangeSummary, type ChartShell } from "./chart-shell";
import { lineValue, seriesColorMap } from "./geometry";
import type { ChartTooltipContent } from "./tooltip";
import type { ChartPoint, ChartTooltipRow } from "./types";

export interface LineSeries {
  /** 序列名;单序列且点没写 `series` 时为 `""`。 */
  name: string;
  /** 各分类上的点(与 `labels` 对齐);该序列没有这个分类为 null。 */
  points: (ChartPoint | null)[];
  /** 各分类的值;缺失 / 非有限值为 null。 */
  values: (number | null)[];
}

export interface LineSeriesModel {
  /** 分类标签:单序列 = `data` 原样;多序列 = 各序列标签次序的稳定合并(见 `mergeCategories`)。 */
  labels: string[];
  /** 按 `series` 首次出现顺序。 */
  series: LineSeries[];
  /** 两个及以上有名序列:每序列一条线、出图例、提示框列出全部序列、不画面积。 */
  multi: boolean;
  /** 多序列时没写 `series` 而被丢弃的点数(开发期提示);单序列为 0。 */
  dropped: number;
}

/** 从未放置的标签里取首次出现最早的一个:优先取前驱都已放置的(`ready`),次序冲突(成环)时强取。 */
function nextCategory(order: readonly string[], placed: ReadonlySet<string>, pending: ReadonlyMap<string, number>): string | undefined {
  const open = order.filter((label) => !placed.has(label));
  return open.find((label) => (pending.get(label) ?? 0) === 0) ?? open[0];
}

/**
 * 各序列的标签次序做稳定拓扑合并:每条序列里「a 在 b 前」都保留,彼此无约束的按 `rank`(原始输入里的首次出现先后,
 * 缺省按各序列拼接后的先后)取。按分类排(`月 × 序列`,含各序列交错)与按序列排(`序列 × 月`,某序列缺月)都得到时间顺序;
 * 各序列次序互相冲突时按 `rank` 放置,不丢分类。
 */
export function mergeCategories(sequences: readonly (readonly string[])[], rank?: readonly string[]): string[] {
  const order = [...new Set([...(rank ?? []), ...sequences.flat()])];
  const after = new Map<string, Set<string>>(order.map((label) => [label, new Set<string>()]));
  const pending = new Map<string, number>(order.map((label) => [label, 0]));
  for (const sequence of sequences) {
    sequence.forEach((label, index) => {
      const prev = index > 0 ? sequence[index - 1] : undefined;
      const edges = prev === undefined ? undefined : after.get(prev);
      if (!edges || prev === label || edges.has(label)) return;
      edges.add(label);
      pending.set(label, (pending.get(label) ?? 0) + 1);
    });
  }
  const placed = new Set<string>();
  const result: string[] = [];
  for (let label = nextCategory(order, placed, pending); label !== undefined; label = nextCategory(order, placed, pending)) {
    placed.add(label);
    result.push(label);
    for (const next of after.get(label) ?? []) pending.set(next, (pending.get(next) ?? 0) - 1);
  }
  return result;
}

/** 每个序列自己的标签次序(序列内去重,取首次出现)。 */
function seriesSequences(points: readonly ChartPoint[], names: readonly string[]): string[][] {
  const sequences = names.map(() => new Set<string>());
  const seriesOf = new Map(names.map((name, index) => [name, index]));
  for (const point of points) sequences[seriesOf.get(point.series ?? "") ?? -1]?.add(point.label);
  return sequences.map((sequence) => [...sequence]);
}

/** 多序列:分类为各序列次序的合并;同一序列同一分类重复出现时取第一个点。`points` 都带序列名。 */
function multiSeries(points: readonly ChartPoint[], names: readonly string[], dropped: number): LineSeriesModel {
  const labels = mergeCategories(seriesSequences(points, names), points.map((point) => point.label));
  const categoryOf = new Map(labels.map((label, index) => [label, index]));
  const seriesOf = new Map(names.map((name, index) => [name, index]));
  const series: LineSeries[] = names.map((name) => ({ name, points: labels.map(() => null), values: labels.map(() => null) }));
  for (const point of points) {
    const line = series[seriesOf.get(point.series ?? "") ?? -1];
    const category = categoryOf.get(point.label) ?? -1;
    if (!line || category < 0 || line.points[category] !== null) continue;
    line.points[category] = point;
    line.values[category] = lineValue(point);
  }
  return { labels, series, multi: true, dropped };
}

/**
 * `data` → 序列模型。有两个及以上有名序列(`series` 非空)时为多序列,没写 `series` 的点丢弃(计入 `dropped`);
 * 否则是单序列,与单指标折线完全相同。
 */
export function lineSeries(data: readonly ChartPoint[]): LineSeriesModel {
  const named = data.filter((point) => Boolean(point.series));
  const names = [...seriesColorMap(named).keys()];
  if (names.length >= 2) return multiSeries(named, names, data.length - named.length);
  return { labels: data.map((point) => point.label), series: [{ name: names[0] ?? "", points: [...data], values: data.map(lineValue) }], multi: false, dropped: 0 };
}

export interface CategoryTooltipInput {
  model: LineSeriesModel;
  shell: ChartShell;
  /** 各序列的线色(与 `model.series` 对齐)。 */
  colors: readonly string[];
  unitLabel?: string;
  incomplete: boolean;
}

/** 多序列第 `index` 个分类的提示框:分类标签,各有值序列一行(序列名 + 数值 + 色块);全部缺失为 null。 */
export function categoryTooltip({ model, shell, colors, unitLabel, incomplete }: CategoryTooltipInput, index: number): ChartTooltipContent | null {
  const rows: ChartTooltipRow[] = model.series.flatMap((line, order) => {
    const value = line.values[index];
    return value === null || value === undefined ? [] : [{ series: line.name, valueText: shell.format(value), color: colors[order] }];
  });
  const label = model.labels[index];
  if (rows.length === 0 || label === undefined) return null;
  const valueText = rows.map((row) => `${row.series} ${row.valueText}`).join(" · ");
  return { label, series: incomplete ? shell.labels.incomplete : undefined, valueText, unitLabel, rows };
}

/**
 * 多序列读屏摘要:「共 N 项，M 条折线」+ 各序列最高 / 最低 + 负值项数 + `extras`(未完成期、参考线)。
 * 没有任何有效值返回 null。
 */
export function multiSeriesSummary(model: LineSeriesModel, shell: ChartShell, extras: readonly (string | null)[]): string | null {
  const values = model.series.flatMap((line) => line.values.filter((value): value is number => value !== null));
  if (values.length === 0) return null;
  const { labels } = shell;
  const head = labels.seriesSummary({ count: model.labels.length, series: model.series.length });
  const ranges = model.series.map((line) =>
    seriesRangeSummary(
      line.name,
      line.values.map((value, index) => ({ label: model.labels[index] ?? "", value })),
      shell.format,
      shell,
    ),
  );
  const negatives = values.filter((value) => value < 0).length;
  const negative = negatives > 0 ? labels.negativeSummary(negatives) : null;
  return [head, ...ranges, negative, ...extras].filter((part): part is string => Boolean(part)).join(labels.clauseJoiner);
}
