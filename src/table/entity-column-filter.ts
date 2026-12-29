"use client";

/**
 * 实体列留在列上的标记类型与渲染处取文案的钩子(叶子模块,不加载选择器):手机卡片工具条只引这里,
 * 选择器本体只在 `entityColumn` 的 `renderPicker` 闭包里。`entity-column` 同名再导出。
 */

import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import { useDefaultLabels } from "../use-default-labels";
import { ENTITY_COLUMN_LABEL_CATALOG, type EntityColumnLabels } from "./entity-column-labels";

/** 渲染处交给选择器的绑定:当前 id、改动回调、testId 与解析好的占位文案。 */
export interface EntityPickerBinding {
  value: string | null;
  onChange: (id: string | null) => void;
  testId: string;
  placeholder: string;
}

/**
 * 实体列在列上留下的标记(表头下拉与手机工具条共用)。
 * 选择器的记录类型只活在 `renderPicker` 的闭包里,列类型因此不用多带一个泛型。
 */
export interface EntityFilter {
  /** 宿主文案覆盖;缺的键按 `locale` → `UiLocaleProvider` → 中文取 `ENTITY_COLUMN_LABEL_CATALOG`。 */
  labels?: Partial<EntityColumnLabels>;
  locale?: UiLocale;
  renderPicker: (binding: EntityPickerBinding) => ReactNode;
}

/** 渲染处的文案:列工厂不是组件、读不到 `UiLocaleProvider`,所以在这里取。 */
export function useEntityColumnLabels(filter: Pick<EntityFilter, "labels" | "locale">): EntityColumnLabels {
  return useDefaultLabels(ENTITY_COLUMN_LABEL_CATALOG, filter.labels, filter.locale);
}
