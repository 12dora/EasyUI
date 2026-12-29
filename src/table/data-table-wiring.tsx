"use client";

/**
 * `DataTable` / `ClientTable` / `DataTableShell` 交给 antd `Table` 的回调与配置对象,按输入记忆化。
 *
 * antd `Table` 是很重的子树:每次渲染给新的 `onRow` / `locale` / `pagination` / `onChange`,它就整张表重新协调。
 * 这里的钩子只在真正的输入(宿主回调、文案、页码……)变了才换身份。
 */

import type { TableProps } from "antd";
import type { ExpandableConfig } from "antd/es/table/interface";
import { useCallback, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

import { EmptyState } from "../primitives/empty-state";
import type { DataTableLabels } from "./data-table";
import { emptyWhileLoading } from "./data-table-refresh";
import { withRowActivation, type RowActivation } from "./row-activation";
import type { RowMotion } from "./row-motion";
import { withRowToggle, type ToggleOnRowClick } from "./row-toggle";

type LocaleLabels = Pick<DataTableLabels, "empty" | "sortAsc" | "sortDesc">;

/** 空状态 + 排序提示文案(DataTable / ClientTable 共用)。 */
export function tableLocale(empty: ReactNode, labels: LocaleLabels, testId: string, spinner = false): TableProps<object>["locale"] {
  // 首次加载转圈时不显示「暂无数据」(缺省空状态也不挂 testId,免得被当成已加载的空表)。
  const node = empty ?? <EmptyState size="compact" title={labels.empty} testId={spinner ? undefined : `${testId}-empty`} />;
  return {
    emptyText: emptyWhileLoading(node, spinner),
    triggerAsc: labels.sortAsc,
    triggerDesc: labels.sortDesc,
  };
}

/** `tableLocale` 的记忆化版本:按三句文案(而不是整份 labels 对象)比较。 */
export function useTableLocale(empty: ReactNode, labels: LocaleLabels, testId: string, spinner: boolean): TableProps<object>["locale"] {
  const { empty: emptyLabel, sortAsc, sortDesc } = labels;
  return useMemo(
    () => tableLocale(empty, { empty: emptyLabel, sortAsc, sortDesc }, testId, spinner),
    [empty, emptyLabel, sortAsc, sortDesc, testId, spinner],
  );
}

export interface TableOnRowInput<T> {
  onRow: TableProps<T>["onRow"];
  withRowMotion: RowMotion<T>["withRowMotion"];
  toggleOnRowClick: ToggleOnRowClick<T> | undefined;
  expandable: ExpandableConfig<T> | undefined;
  activation: RowActivation<T> | null;
}

/** 宿主 `onRow` → 行动画 → 整行展开 → 行激活,串成一个 `onRow`;输入不变时同一个函数。 */
export function useTableOnRow<T>({ onRow, withRowMotion, toggleOnRowClick, expandable, activation }: TableOnRowInput<T>): TableProps<T>["onRow"] {
  return useMemo(
    () => withRowActivation(withRowToggle(withRowMotion(onRow), toggleOnRowClick, expandable, activation !== null), activation),
    [onRow, withRowMotion, toggleOnRowClick, expandable, activation],
  );
}


/**
 * 身份恒定的处理函数,调用时总是跑最近一次**已提交**渲染给的那份(antd `onChange` 一类:表格只在事件里调它,
 * 用不着随每次渲染换身份)。在 layout effect 里更新,不在渲染期写 ref:过渡(transition)里渲染了新查询
 * 又挂起时,屏上旧表格的点击仍走旧查询的处理函数,不会提前用上没提交的那份。
 */
export function useStableHandler<A extends unknown[], R>(handler: (...args: A) => R): (...args: A) => R {
  const latest = useRef(handler);
  useLayoutEffect(() => {
    latest.current = handler;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}
