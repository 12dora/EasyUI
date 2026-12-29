"use client";

/**
 * 列设置按钮放进筛选行(FilterBar `trailing` 最后一项),一页只有一行工具条:
 *
 *   const columnSettings = useColumnSettings({ columns, columnStorageKey: "orders", testId: "orders-table" });
 *   <ListPageTemplate filters={<FilterBar trailing={<>{line}{columnSettings.trigger}</>}>…</FilterBar>}>
 *     <DataTable columns={columns} columnSettings={columnSettings} … />
 *   </ListPageTemplate>
 *
 * 列状态(顺序 / 隐藏 / 列宽)由这里持有(受控 `columnState` 或按 `columnStorageKey` 存本地),表格拿同一份,
 * 表格上方不再画自己的列设置工具条;手机卡片形态同样读这份状态(隐藏的列卡片里也不出现),按钮仍在筛选行里。
 */

import type { ColumnsType } from "antd/es/table";
import { useCallback, useMemo, type ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { ColumnSettings } from "./column-settings";
import type { ColumnSettingsLabels } from "./column-settings-labels";
import { isEmptyColumnState, withForeignEntries, type ColumnState } from "./column-state";
import { useColumnState, type TableColumnStateProps } from "./use-column-state";

export interface UseColumnSettingsOptions<T> extends TableColumnStateProps {
  /** 与交给表格的 `columns` 同一份(表格 `actions` 生成的操作列不用算进来,它始终显示)。 */
  columns: ColumnsType<T>;
  labels?: Partial<ColumnSettingsLabels>;
  locale?: UiLocale;
  /** 表格的 testId:按钮 `${testId}-column-settings`,浮层与各项同表格自带的列设置。 */
  testId?: string;
}

/** `useColumnSettings` 的返回值:交给表格的 `columnSettings`,`trigger` 放进筛选行。 */
export interface ColumnSettingsHandle {
  readonly state: ColumnState;
  readonly setState: (next: ColumnState) => void;
  /** 列设置按钮 + 浮层;放 FilterBar `trailing` 的最后。 */
  readonly trigger: ReactNode;
}

export function useColumnSettings<T>(options: UseColumnSettingsOptions<T>): ColumnSettingsHandle {
  const { columns, labels, locale, testId } = options;
  const { state, setState: writeState, latest } = useColumnState(options);
  // 写回时保留本表不认识的列的条目(多张表共用一个键时互不删除);重置时不并回列宽(钩子的列不含表格 `actions` 生成的操作列)。
  const setState = useCallback((next: ColumnState) => writeState(withForeignEntries(next, latest(), columns, !isEmptyColumnState(next))), [writeState, latest, columns]);
  const trigger = useMemo(
    () => <ColumnSettings columns={columns} value={state} onChange={setState} labels={labels} locale={locale} testId={testId ? `${testId}-column-settings` : undefined} />,
    [columns, state, setState, labels, locale, testId],
  );
  return { state, setState, trigger };
}
