/**
 * `@easy-enterprise/ui/antd/period-picker` —— 期间选择器(日 / 周 / 月 / 季 / 年)单独入口。
 * 只加载 antd 日期面板与少量基础件,不经 `@easy-enterprise/ui/antd` 整个表单 / 选择器桶;后者同名再导出。
 */

export { PeriodPicker, type PeriodPickerLabels, type PeriodPickerProps } from "../primitives/period-picker";
export { PERIOD_PICKER_LABEL_CATALOG } from "../primitives/period-picker-labels";
