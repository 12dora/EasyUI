"use client";

/**
 * 手机卡片的行选择:`rowSelection` 的读写两端 + 「全选本页」那一行。
 * 与表格同一口径 —— 选中集合来自 `selectedRowKeys`,改动原样喂回 `onChange`。
 */

import { Checkbox } from "antd";
import type { TableProps } from "antd/es/table";
import type { RowSelectMethod } from "antd/es/table/interface";
import type { Key } from "react";

import type { CardRowKey } from "./table-cards-columns";

interface SelectAllProps<T extends object> {
  label: string;
  testId: string;
  rows: readonly T[];
  keys: Map<T, CardRowKey>;
  selection: CardsSelection<T> | null;
}

/**
 * 本页全选 —— 表格里是表头那一格,卡片里就得单独有一行。
 *
 * 只数**可选**的行:被 `getCheckboxProps` 禁用的行既不该被全选勾上,也不该让"全选"永远
 * 停在半选态。`hideSelectAll` 与表格一样直接把这一行藏掉。
 */
export function SelectAllRow<T extends object>({ label, testId, rows, keys, selection }: SelectAllProps<T>) {
  if (!selection || selection.hideSelectAll) return null;
  const selectable = rows.filter((row) => !selection.disabled(row));
  if (selectable.length === 0) return null;
  const pageKeys = selectable.map((row, index) => keys.get(row) ?? index);
  const selected = pageKeys.filter((key) => selection.keys.includes(key));
  return (
    <div className="mb-2 flex items-center gap-2 text-caption text-ink-soft">
      <Checkbox
        checked={selected.length > 0 && selected.length === pageKeys.length}
        indeterminate={selected.length > 0 && selected.length < pageKeys.length}
        data-test-id={`${testId}-select-all`}
        onChange={(event) => selection.toggleAll(selectable, event.target.checked)}
      >
        {label}
      </Checkbox>
    </div>
  );
}

export interface CardsSelection<T extends object> {
  keys: Key[];
  toggle: (record: T, checked: boolean) => void;
  toggleAll: (records: readonly T[], checked: boolean) => void;
  disabled: (record: T) => boolean;
  hideSelectAll: boolean;
}

/** `rowSelection` 的读写两端:选中集合来自 `selectedRowKeys`,改动原样喂回 `onChange`。 */
export function selectionOf<T extends object>(
  rowSelection: TableProps<T>["rowSelection"],
  rows: readonly T[],
  keys: Map<T, CardRowKey>,
): CardsSelection<T> | null {
  if (!rowSelection) return null;
  const selected = [...(rowSelection.selectedRowKeys ?? [])];
  const emit = (next: Key[], type: RowSelectMethod) => {
    const chosen = new Set<Key>(next);
    rowSelection.onChange?.(
      next,
      rows.filter((row) => {
        const key = keys.get(row);
        return key !== undefined && chosen.has(key);
      }),
      { type },
    );
  };
  const disabled = (record: T) => rowSelection.getCheckboxProps?.(record)?.disabled === true;
  return {
    keys: selected,
    disabled,
    hideSelectAll: rowSelection.hideSelectAll === true,
    toggle: (record, checked) => {
      const key = keys.get(record);
      if (key === undefined) return;
      emit(checked ? [...selected, key] : selected.filter((entry) => entry !== key), "single");
    },
    toggleAll: (records, checked) => {
      const pageKeys = records.filter((record) => !disabled(record)).flatMap((record) => keys.get(record) ?? []);
      const onPage = new Set<Key>(pageKeys);
      const rest = selected.filter((key) => !onPage.has(key));
      emit(checked ? [...rest, ...pageKeys] : rest, "all");
    },
  };
}
