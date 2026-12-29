// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface FilterBarLabels {
  /** 单个条件胶囊 × 按钮的读屏名,参数为胶囊文字。 */
  clearChip: (label: string) => string;
  /** 胶囊没有纯文本(ReactNode label 且未给 textValue)时 × 按钮的读屏名。 */
  clearChipGeneric: string;
  /** 「清除全部」按钮文字(给了 onClearAll 才显示)。 */
  clearAll: string;
  /** 条件胶囊行(role="group")的读屏名。 */
  chips: string;
  /** 「展开」按钮文字(`collapsible`),参数为收起区里生效中的条件数(0 = 不带数字)。 */
  expand: (activeCount: number) => string;
  /** 「收起」按钮文字。 */
  collapse: string;
  /** 紧凑版式(手机)折叠开关的文字,数字徽标另外显示。 */
  filters: string;
  /** 绑定 `form` 时的提交按钮。 */
  submit: string;
  /** 绑定 `form` 时的重置按钮。 */
  reset: string;
}

/** `FilterBar` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖,`locale` 指定语言。 */
export const FILTER_BAR_LABEL_CATALOG: BilingualLabels<FilterBarLabels> = {
  name: "filterBar",
  "zh-CN": {
    clearChip: (label) => `删除筛选：${label}`,
    clearChipGeneric: "删除筛选",
    clearAll: "清除筛选",
    chips: "已选条件",
    expand: (count) => (count > 0 ? `展开（${count}）` : "展开"),
    collapse: "收起",
    filters: "筛选",
    submit: "查询",
    reset: "重置",
  },
  en: {
    clearChip: (label) => `Remove filter: ${label}`,
    clearChipGeneric: "Remove filter",
    clearAll: "Clear filters",
    chips: "Active filters",
    expand: (count) => (count > 0 ? `More (${count})` : "More"),
    collapse: "Less",
    filters: "Filters",
    submit: "Search",
    reset: "Reset",
  },
};
