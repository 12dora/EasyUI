// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface FacetPanelLabels {
  /** 整个面板(`role="region"`)的读屏名。 */
  panel: string;
  /** 面板顶部的已选计数,如「已选 3 项」。 */
  selected: (count: number) => string;
  /** 「清除全部」按钮(给了 `onClearAll` 且有已选项时显示)。 */
  clearAll: string;
  /** 分组标题旁「清除」按钮的文字。 */
  clearGroup: string;
  /** 「清除」按钮的读屏名,参数为分组名。 */
  clearGroupLabel: (group: string) => string;
  /** 组内搜索框的占位与读屏名,参数为分组名。 */
  search: (group: string) => string;
  /** 「更多」按钮,参数为收起的选项数。 */
  more: (hidden: number) => string;
  /** 「收起」按钮。 */
  less: string;
  /** 组内搜索没有命中。 */
  noMatch: string;
  /** 分组没有任何选项。 */
  empty: string;
}

/** `FacetPanel` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const FACET_PANEL_LABEL_CATALOG: BilingualLabels<FacetPanelLabels> = {
  name: "facetPanel",
  "zh-CN": {
    panel: "筛选",
    selected: (count) => `已选 ${count} 项`,
    clearAll: "清除全部",
    clearGroup: "清除",
    clearGroupLabel: (group) => `清除「${group}」筛选`,
    search: (group) => `搜索${group}`,
    more: (hidden) => `更多（${hidden}）`,
    less: "收起",
    noMatch: "无匹配项",
    empty: "无可选项",
  },
  en: {
    panel: "Filters",
    selected: (count) => `${count} selected`,
    clearAll: "Clear all",
    clearGroup: "Clear",
    clearGroupLabel: (group) => `Clear ${group} filters`,
    search: (group) => `Search ${group}`,
    more: (hidden) => `More (${hidden})`,
    less: "Show less",
    noMatch: "No matches",
    empty: "No options",
  },
};
