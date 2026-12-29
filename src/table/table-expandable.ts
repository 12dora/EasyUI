/**
 * 表格组件的 `expandable`:antd `ExpandableConfig` + 整行点击切换 `toggleOnRowClick`。
 */

import { useMemo } from "react";

import type { ExpandableConfig } from "antd/es/table/interface";

import type { ToggleOnRowClick } from "./row-toggle";

/**
 * antd 展开列专用的 `columnTitle` / `columnWidth` / `fixed` 不在其中:EasyUI 箭头画进首个数据格
 * (树形行与 `expandedRowRender` 明细行都是),没有独立展开列,这三项从不生效。
 * antd 的 `expandRowByClick` 也不在其中:整行点击只由 `toggleOnRowClick` 决定。
 */
export type TableExpandable<T> = Omit<ExpandableConfig<T>, "columnTitle" | "columnWidth" | "fixed" | "expandRowByClick"> & {
  /**
   * 点行本身是否切换展开。未给时缺省开启(只要表格 / 该行没有别的行动作:`rowHref` / `onRowActivate` / 宿主 `onRow.onClick`),
   * 可展开的行带手形指针,手机卡片点整张卡同样切换(未传 `expandable` 的纯 `children` 树同样如此)。
   * 显式 `true` / `false` / 谓词 `(row) => boolean` 始终优先;行不可展开时不带手形指针也不切换。
   * 行内链接 / 按钮 / 输入框 / `data-row-click="ignore"`、嵌套表格、拖选文字都不触发;宿主 `onRow.onClick` 先跑,
   * `preventDefault()` 即拦下。替行点它的展开箭头(EasyUI 或 antd 自带的);`showExpandColumn: false` 或宿主自定义 `expandIcon`
   * 时没有箭头可点,整表不开(不带手形指针);不转给 antd。
   */
  toggleOnRowClick?: ToggleOnRowClick<T>;
};

export interface SplitExpandable<T> {
  /** 去掉 `toggleOnRowClick` 后转给 antd 的配置。 */
  expandable: ExpandableConfig<T> | undefined;
  toggleOnRowClick: ToggleOnRowClick<T> | undefined;
}

/**
 * 拆出 `toggleOnRowClick`(按 `expandable` 身份缓存,下游按 expandable 做的缓存不失效)。
 */
export function useSplitExpandable<T>(expandable: TableExpandable<T> | undefined): SplitExpandable<T> {
  return useMemo(() => {
    if (!expandable || !("toggleOnRowClick" in expandable)) {
      return { expandable, toggleOnRowClick: undefined };
    }
    const { toggleOnRowClick, ...rest } = expandable;
    return { expandable: rest, toggleOnRowClick };
  }, [expandable]);
}

/** 转给手机卡片的展开配置:保留 `toggleOnRowClick`(点整张卡切换)。 */
export function cardsExpandable<T>(
  expandable: SplitExpandable<T>["expandable"],
  toggleOnRowClick: SplitExpandable<T>["toggleOnRowClick"],
): TableExpandable<T> | undefined {
  if (!expandable || toggleOnRowClick === undefined) return expandable;
  return { ...expandable, toggleOnRowClick };
}
