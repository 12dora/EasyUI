"use client";

/**
 * 列预设:日期 / 金额 / 数量 / 数值(整数 · 小数 · 百分比)/ 指标(数值 + 细条 + 样本)/ 状态 / 人员 / 操作列。
 *
 * 和 `searchColumn` 一样是装饰器 —— 展开复制传入的列,补上 `kind`、默认宽度、对齐与 `render`。
 * 预设拥有 `render`(宿主传 `pick` 取值函数而不是自己写渲染),宽度可以用 `width` 覆盖。
 *
 * 空值:桌面表格永远渲染淡色占位(`fallback` > `TableDefaultsProvider` 的 `emptyPlaceholder` > 「—」)(`<span data-part="cell-empty">`)—— 留白会让真实的 0 / 缺失数据难以分辨。
 * `empty` 只管手机卡片:`"hide"` 不写 `column.emptyValue`,卡片自己把只包着「—」的元素当空值丢掉;
 * `"show"` 写 `emptyValue: "show"`,卡片保留这一行。缺省(不传)沿用传入列自己的 `emptyValue`。
 * 自定义 `fallback` 不是「—」时卡片认不出它是占位,会照常展示。
 */

import type { CSSProperties, ReactNode } from "react";

import type { DateInput } from "../format-date";
import { toFiniteNumber, type NumericInput } from "../format";
import { UserAvatar } from "../primitives/avatar";
import { MetricValue, type MetricFormat, type MetricSense, type MetricThresholds } from "../primitives/metric-value";
import { StatusBadge, type StatusKind, type StatusMap } from "../primitives/status-badge";
import { textWidthUnits } from "../primitives/content-width";
import { COLUMN_WIDTH, base, placeholder, resolveRow, type EmptyPolicy } from "./column-preset-base";
import { metricFitWidth } from "./metric-column-width";
import { withFittedHeaderWidth } from "./node-text";
import type { ColumnKind, MobileColumn } from "./table-columns";

export type { ColumnKind } from "./table-columns";
export { COLUMN_WIDTH, type EmptyPolicy } from "./column-preset-base";
export * from "./column-presets-value";
export { actionsColumn, type ActionsColumnBase, type ActionsColumnOptions, type RowActionsSource } from "./column-preset-actions";

/* ---------------------------------------------------------------- metric */

export interface MetricColumnOptions<T> {
  pick: (row: T) => NumericInput;
  /** 缺省 `"percent"`(输入是比值)。 */
  format?: MetricFormat;
  decimals?: number;
  unit?: ReactNode | ((row: T) => ReactNode);
  /** 缺省 `"higher"`;重大错误率、延迟这类越低越好的指标传 `"lower"`,好坏色调与读屏随之反过来。 */
  sense?: MetricSense;
  /** 数字下方 2px 细条;percent 以 1 为满值,其余格式要给 `max`。 */
  bar?: boolean | { max?: number };
  thresholds?: MetricThresholds;
  /** 同组最优 / 当前选用:强调态,不是徽标。 */
  best?: (row: T) => boolean;
  current?: (row: T) => boolean;
  sample?: (row: T) => number | null | undefined;
  asOf?: (row: T) => DateInput;
  /** 样本量 / 日期旁的来源补充(悬停说明里)。 */
  source?: (row: T) => ReactNode;
  /** 缺省 `"hover"`(密集表格);`"caption"` 在数字下方多占一行。 */
  meta?: "hover" | "caption";
  /** 按数值排序(客户端):缺省 `true`,空值始终排最后。服务端排序请用 `sortColumn`(它会改写 `sorter`)。 */
  sortable?: boolean;
  width?: number;
  /**
   * 按这些行里最宽的一格定宽:列宽只升不降(`width` / 缺省宽度、表头需求、内容宽度取最大),
   * 内容含当前点、数字、单位、最优勾与单元格内边距;开了细条时不小于细条轨道。
   * 数字右对齐,放不下会向左溢出被裁成错数,所以单位长、数值可能很大的指标列要传全量行(或含最大值的行)。
   * 只估数字主行:`meta="caption"` 的说明行、宿主改写的 `--easy-metric-bar-width` 不计入(这些情况自己给 `width`)。不传则只按表头定宽。
   */
  fitRows?: readonly T[];
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  fallback?: string;
}

/** 空值(null / 无法解析)始终排最后:antd 对降序会反转比较结果,所以降序时把空值比较成「更小」。 */
function metricCompare<T>(pick: (row: T) => NumericInput): (a: T, b: T, order?: "ascend" | "descend" | null) => number {
  return (a, b, order) => {
    const x = toFiniteNumber(pick(a));
    const y = toFiniteNumber(pick(b));
    if (x === null || y === null) return x === y ? 0 : (x === null ? 1 : -1) * (order === "descend" ? -1 : 1);
    return x - y;
  };
}

/**
 * 指标列(模型正确率、完成率、重大错误率):数字 + 可选细条 + 样本量 / 日期,右对齐、等宽数字,空值「—」。
 * 比较同一指标时用它,不要在数值列的 `render` 里手写条和徽标;宽度同 `numericColumn`(带单位 / 当前点 / 最优勾的列另传 `fitRows` 按内容定宽)。
 */
export function metricColumn<T>(column: MobileColumn<T>, options: MetricColumnOptions<T>): MobileColumn<T> {
  const { pick, format = "percent", empty, fallback } = options;
  const kind: ColumnKind = format === "percent" ? "percent" : "number";
  const given = options.width ?? COLUMN_WIDTH[kind];
  const width = options.fitRows ? Math.max(given, metricFitWidth(options.fitRows, { ...options, format })) : given;
  return withFittedHeaderWidth({
    ...base(column, kind, width, empty),
    align: "right",
    ...(options.sortable === false ? {} : { sorter: metricCompare(pick) }),
    render: (_value: unknown, row: T) => {
      if (toFiniteNumber(pick(row)) === null) return placeholder(fallback);
      return (
        <MetricValue
          value={pick(row)}
          format={format}
          decimals={options.decimals}
          unit={resolveRow<T, ReactNode>(options.unit, row)}
          sense={options.sense}
          bar={options.bar}
          thresholds={options.thresholds}
          best={options.best?.(row)}
          current={options.current?.(row)}
          sample={options.sample?.(row)}
          asOf={options.asOf?.(row)}
          source={options.source?.(row)}
          meta={options.meta}
        />
      );
    },
  });
}

/* ---------------------------------------------------------------- status */

/**
 * 徽标几何(`badge.tsx`):12px 说明字(汉字 12px = 2 units,6px/unit)+ 左右内边距 6+6 + 边框 1+1;
 * 正常态(`none`)是 14px 正文纯文字(7px/unit),没有徽标外框。单元格水平内边距 8+8,再留 4px 字宽估算余量(同表头预算)。
 */
const TAG_UNIT_PX = 6;
const TAG_CHROME_PX = 14;
const TAG_PLAIN_UNIT_PX = 7;
const TAG_CELL_PADDING_PX = 20;
const TAG_WIDTH_STEP_PX = 4;

export interface TagColumnWidthOptions {
  /** 这些文案渲染成纯文字而不是徽标(`StatusBadge` 的正常态 `none`):按 14px 正文、无外框计宽。 */
  plain?: readonly string[];
}

/**
 * 状态 / 标签列按内容定宽(px):最宽一枚徽标 + 单元格内边距,向上取到 4px 栅格;文案为空时回落 `COLUMN_WIDTH.tag`。
 * 三个汉字的徽标 = 36 + 14 + 20 = 70 → 72;四个汉字 84;五个汉字 96。只算单元格内容,不看表头 ——
 * 列预设(`statusColumn`)会再抬到不小于表头标题 + 图标槽;宿主自己写 `width` 时请配 `withFittedHeaderWidth`。
 */
export function tagColumnWidth(labels: readonly string[], options: TagColumnWidthOptions = {}): number {
  const badge = labels.reduce((max, label) => Math.max(max, textWidthUnits(label) * TAG_UNIT_PX + TAG_CHROME_PX), 0);
  const plain = (options.plain ?? []).reduce((max, label) => Math.max(max, textWidthUnits(label) * TAG_PLAIN_UNIT_PX), 0);
  const content = Math.max(badge, plain);
  if (content <= 0) return COLUMN_WIDTH.tag;
  return Math.ceil((content + TAG_CELL_PADDING_PX) / TAG_WIDTH_STEP_PX) * TAG_WIDTH_STEP_PX;
}

interface StatusColumnBaseOptions<T> {
  pick: (row: T) => string | null | undefined;
  /**
   * 像素值;或 `"fit"` = 按本列全部状态文案的徽标宽度定宽(`tagColumnWidth`,`map` 里的正常态按纯文字算),
   * 文案短的列(「待签收」)不再留一截空白。缺省 `COLUMN_WIDTH.status`(104)。任何取值都不小于表头标题 + 图标槽的需求。
   */
  width?: number | "fit";
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  fallback?: string;
}

/** 文案与类别分开给(同 `StatusBadge` 的 `labels` + `kindOf`)。 */
export interface StatusColumnLabelsOptions<T> extends StatusColumnBaseOptions<T> {
  /** 状态值 → 文案(库不内置文案)。 */
  labels: Readonly<Record<string, string>>;
  /** 状态值 → 语义类别,缺省走 `StatusBadge` 内置映射。 */
  kindOf?: (status: string) => StatusKind;
  map?: never;
}

/** 一处定义(推荐):`map: defineStatusMap({...})`,文案与色调都从这张表取,同 `<StatusBadge map={…} />`。 */
export interface StatusColumnMapOptions<T> extends StatusColumnBaseOptions<T> {
  map: StatusMap;
  labels?: never;
  kindOf?: never;
}

export type StatusColumnOptions<T> = StatusColumnLabelsOptions<T> | StatusColumnMapOptions<T>;

function statusBadgeFor<T>(status: string, options: StatusColumnOptions<T>): ReactNode {
  if (options.map) return <StatusBadge status={status} map={options.map} />;
  const { labels, kindOf } = options;
  return kindOf ? <StatusBadge status={status} labels={labels} kindOf={kindOf} /> : <StatusBadge status={status} labels={labels} />;
}

/**
 * 状态列:渲染 `<StatusBadge>`,没有 tone / 颜色逃生口 —— 颜色由语义类别决定;`none`(正常态)与 StatusBadge 一样是淡色纯文字。
 * 推荐 `statusColumn(col, { pick, map: ORDER_STATUS })`(`ORDER_STATUS = defineStatusMap({...})`)。
 */
/** `width: "fit"` 的列宽:`map` 按色调分徽标 / 纯文字(正常态);`labels` 全按徽标(类别运行时才知道,取宽的一侧)。 */
function statusFitWidth<T>(options: StatusColumnOptions<T>): number {
  if (!options.map) return tagColumnWidth(Object.values(options.labels));
  const { map } = options;
  const keys = Object.keys(map.entries);
  const isPlain = (key: string) => map.kindOf(key) === "none";
  return tagColumnWidth(
    keys.filter((key) => !isPlain(key)).map((key) => map.labelOf(key)),
    { plain: keys.filter(isPlain).map((key) => map.labelOf(key)) },
  );
}

export function statusColumn<T>(column: MobileColumn<T>, options: StatusColumnOptions<T>): MobileColumn<T> {
  const { pick, empty, fallback } = options;
  const width = options.width === "fit" ? statusFitWidth(options) : (options.width ?? COLUMN_WIDTH.status);
  return {
    ...base(column, "status", width, empty),
    render: (_value: unknown, row: T) => {
      const status = pick(row);
      if (!status) return placeholder(fallback);
      return statusBadgeFor(status, options);
    },
  };
}

/* ---------------------------------------------------------------- person */

export interface PersonValue {
  name: string;
  avatarUrl?: string | null;
}

export interface PersonColumnOptions<T> {
  pick: (row: T) => PersonValue | null | undefined;
  /** 名字前带头像,缺省 false。 */
  avatar?: boolean;
  width?: number;
  /** 仅手机卡片:"hide"(缺省)空值整行丢掉,"show" 保留。桌面永远显示占位。 */
  empty?: EmptyPolicy;
  fallback?: string;
}

/** 人员列:单行钳位 + 完整姓名进 `title`;钳位只在 `md:` 以上,手机卡片不受影响。 */
export function personColumn<T>(column: MobileColumn<T>, options: PersonColumnOptions<T>): MobileColumn<T> {
  const { pick, avatar = false, empty, fallback } = options;
  const col = base(column, "person", options.width ?? COLUMN_WIDTH.person, empty);
  const width = typeof col.width === "number" ? col.width : COLUMN_WIDTH.person;
  return {
    ...col,
    render: (_value: unknown, row: T) => {
      const person = pick(row);
      const name = person?.name?.trim();
      if (!person || !name) return placeholder(fallback);
      return <PersonCell name={name} avatarUrl={person.avatarUrl} avatar={avatar} width={width} />;
    },
  };
}

function PersonCell({ name, avatarUrl, avatar, width }: { name: string; avatarUrl?: string | null; avatar: boolean; width: number }) {
  return (
    <span
      data-part="person-cell"
      className="flex min-w-0 items-center gap-2 md:max-w-[var(--cell-clamp-w)]"
      style={{ "--cell-clamp-w": `${width}px` } as CSSProperties}
    >
      {avatar ? <UserAvatar name={name} avatarUrl={avatarUrl} size="xs" /> : null}
      <span data-part="person-name" className="min-w-0 break-words md:truncate" title={name}>
        {name}
      </span>
    </span>
  );
}
