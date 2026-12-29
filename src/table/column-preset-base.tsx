"use client";

/**
 * 列预设共用的骨架:默认列宽、卡片空值策略、空值占位与按行取值。只依赖格式化与表头测宽,
 * 不碰表格组件本身;`column-presets-value.tsx`(值列)与 `column-presets.tsx`(指标 / 状态 / 人员 / 操作列)都从这里取。
 */

import type { ReactNode } from "react";

import { DEFAULT_TABLE_DEFAULTS, useTableDefaults } from "../table-defaults";
import { headerMinWidthOf } from "./node-text";
import type { ColumnKind, MobileColumn } from "./table-columns";

/**
 * 各形态列的默认宽度(px)。都只是默认值,预设的 `width` 选项可以覆盖。
 * 操作列钉在右侧末列,宽度含格起始 8px(antd `cellPaddingInline`)+ `--eui-table-edge` 16px。
 * `COLUMN_WIDTH.actions` 是操作列实测时的**下限档位**（最终列宽 = `max(档位或宿主 width, 实测内容 + 格边距)`，
 * 除非宿主显式给 `maxWidth` 才封顶）：`one`(120)放下 5 个汉字的正文链接按钮(含 xs 档 `px-2`);`two`(168)放下两个 4 字按钮;
 * `twoPlusMenu`(200)再加 24px 图标钮与 8px 缝;不给档位时下限只取表头宽,列宽全由实测决定。
 * `status`(104)是状态列的通用缺省(放得下 5 个汉字的徽标);`tag`(72)是只有短标签(≤ 3 个汉字的徽标,
 * 如「待签收 / 已结清」)的列 —— 不知道全部文案时用它,知道就用 `tagColumnWidth(labels)` / `statusColumn(…, { width: "fit" })` 按文案算。
 */
export const COLUMN_WIDTH = {
  date: 112,
  datetime: 160,
  money: 128,
  quantity: 112,
  number: 112,
  percent: 104,
  status: 104,
  tag: 72,
  person: 120,
  actions: { one: 120, oneMenu: 120, two: 168, twoPlusMenu: 200 },
} as const;

export type EmptyPolicy = "hide" | "show";

export function joinClass(...parts: Array<string | undefined>): string | undefined {
  const text = parts.filter(Boolean).join(" ");
  return text || undefined;
}

/** 预设共有的列骨架:kind / 宽度(不小于表头标题 + 图标槽需求) / 卡片空值策略 / 不换行(+ 数值列右对齐)。 */
export function base<T>(column: MobileColumn<T>, kind: ColumnKind, width: number, empty: EmptyPolicy | undefined): MobileColumn<T> {
  const next: MobileColumn<T> = {
    ...column,
    kind,
    width: Math.max(width, headerMinWidthOf(column)),
    className: joinClass(column.className, "whitespace-nowrap"),
  };
  if (empty === "show") next.emptyValue = "show";
  else if (empty === "hide") delete next.emptyValue;
  return next;
}

/**
 * 桌面空值占位:永远渲染,是否在卡片上露出由 `emptyValue` 决定。
 * `children` 只给卡片判空用(卡片按「只包着 — 的元素」认占位,读不到上下文):
 * 没给 `fallback` 时恒为「—」,所以宿主配的 `emptyPlaceholder` 在卡片上同样按占位隐藏。
 */
function EmptyCell({ fallback }: { fallback: string | undefined; children: string }) {
  const defaults = useTableDefaults();
  return (
    <span data-part="cell-empty" className="text-ink-faint">
      {fallback ?? defaults.emptyPlaceholder ?? DEFAULT_TABLE_DEFAULTS.emptyPlaceholder}
    </span>
  );
}

export function placeholder(fallback: string | undefined): ReactNode {
  return <EmptyCell fallback={fallback}>{fallback ?? DEFAULT_TABLE_DEFAULTS.emptyPlaceholder}</EmptyCell>;
}

/** 选项可以是定值,也可以按行取。 */
export function resolveRow<T, V>(source: V | ((row: T) => V) | undefined, row: T): V | undefined {
  return typeof source === "function" ? (source as (row: T) => V)(row) : source;
}
