"use client";

import { useMemo } from "react";
import { resolveUiLocale } from "../label-locale";
import { useShallowStableLabels } from "../use-default-labels";
import { useUiLocale } from "../ui-locale";
import type { DataTableLabels } from "./data-table";
import { tableLabelsOf, type ResolvedTableLabels } from "./table-labels";

/**
 * 表格文案:`TABLE_LABEL_CATALOG` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值,宿主 `labels` 逐键覆盖。
 * 语言不变且 `labels` 浅相等时返回同一个对象(只读,可能与其他表格共享)。
 */
export function useTableLabels(labels: Partial<DataTableLabels> | undefined, locale: string | undefined): Readonly<ResolvedTableLabels> {
  const resolved = resolveUiLocale(locale, useUiLocale());
  const stable = useShallowStableLabels(labels);
  return useMemo(() => tableLabelsOf(stable, resolved), [stable, resolved]);
}
