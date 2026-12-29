"use client";

import type { TableProps } from "antd/es/table";
import { useMemo, useState, type Key, type RefObject } from "react";

import { rowKeyGetter, useRowMotion, type RowMotion, type RowMotionOptions } from "./row-motion";

/**
 * DensityTable / DataTable / ClientTable / TableCards 的 `rowMotion` 属性:
 * `true` = 全部缺省(入场 + 自动退场 + 重排);对象 = 细调(见 `RowMotionOptions`);缺省 / `false` = 关闭。
 */
export type RowMotionProp<T> = boolean | RowMotionOptions<T>;

const OFF = { enter: false, exit: false, reorder: false } as const;
const EMPTY: readonly never[] = [];
const NO_EXITING: ReadonlySet<string> = new Set();
const NO_PROPS = {};
const noRowProps = () => NO_PROPS;
const notExiting = () => false;
/** 关闭时的 `withRowMotion`:原样交回宿主的 `onRow`(模块级,身份恒定)。 */
export function passOnRow<T>(onRow: TableProps<T>["onRow"]): NonNullable<TableProps<T>["onRow"]> {
  return onRow ?? noRowProps;
}

/** 属性 → 钩子选项;关闭时得到全关的选项。 */
export function rowMotionOptions<T>(prop: RowMotionProp<T> | undefined, active = true): RowMotionOptions<T> {
  if (!active || !prop) return OFF;
  return prop === true ? {} : prop;
}

export interface TableRowMotionArgs<T> {
  rowKey: TableProps<T>["rowKey"];
  prop: RowMotionProp<T> | undefined;
  /** 表格 / 卡片列表的根节点(FLIP 容器)。 */
  containerRef: RefObject<HTMLElement | null>;
  /** 当前形态是否由这一层渲染行(DataTable 换成卡片时表格层关掉,卡片层自己接)。默认 true。 */
  active?: boolean;
  /** 树形子行字段(`expandable.childrenColumnName`),退场行带走子行用;`false` 见 `UseRowMotionOptions`。 */
  childrenColumnName?: string | false;
}

/**
 * antd rowKey(字段名 / keyof / 函数)→ 取 key 的函数;缺省字段 `key`,与 antd 一致。
 * 函数 `rowKey(record, index)` 拿到行在列表里的序号(与 antd、手机卡片同一口径);序号按记录记住,
 * 已经不在列表里、还在退场的行仍取它在场时的 key。
 * 行动画按 key 认行:key 要随记录走(id 一类)。按序号取的 key 在排序 / 翻页 / 删行后指向别的行,
 * 动画会把它当成「换了一行」(退场 + 入场)而不是平移。
 */
function useKeyGetter<T extends object>(rowKey: TableProps<T>["rowKey"], rows: readonly T[]): (record: T) => Key {
  const [seen] = useState(() => new WeakMap<T, Key>());
  return useMemo(() => {
    if (typeof rowKey !== "function") return rowKeyGetter<T>(String(rowKey ?? "key"));
    rows.forEach((row, index) => seen.set(row, rowKey(row, index) as Key));
    return (record: T) => seen.get(record) ?? (rowKey(record, 0) as Key);
  }, [rowKey, rows, seen]);
}

/** 关闭时的结果:原样交出行,没有任何行属性。 */
function passthrough<T>(rows: readonly T[], containerRef: RefObject<HTMLElement | null>): RowMotion<T> {
  return {
    rows,
    exitingRowKeys: NO_EXITING,
    isExiting: notExiting,
    rowProps: noRowProps,
    withRowMotion: passOnRow,
    containerRef,
  };
}

/**
 * 四种表格形态共用的接线:rowKey 记忆化,选项按属性解析。
 *
 * 关闭(缺省)时钩子照常调用(hooks 不能条件调用),但交给它的是空列表:进出场 / FLIP / 闪烁的
 * 簿记都是 O(1),行原样返回,`withRowMotion` 原样交回宿主的 `onRow`。从关到开等于「首批数据」,不播入场。
 */
export function useTableRowMotion<T extends object>(rows: readonly T[] | undefined, args: TableRowMotionArgs<T>): RowMotion<T> {
  const { rowKey, prop, containerRef, active = true, childrenColumnName } = args;
  const on = active && Boolean(prop);
  const source = rows ?? EMPTY;
  const tracked = on ? source : EMPTY;
  const keyOf = useKeyGetter<T>(rowKey, tracked);
  const motion = useRowMotion<T>(tracked, keyOf, { ...rowMotionOptions(prop, active), containerRef, childrenColumnName });
  const off = useMemo(() => passthrough<T>(source, containerRef), [source, containerRef]);
  return on ? motion : off;
}
