/** TreePicker 的双语默认文案(纯数据,只引类型,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";
import type { TreePickerLabels } from "./tree-picker-model";

const zhCN = { placeholder: "选择", loading: "正在加载", empty: "暂无数据", failed: "加载失败", retry: "重试" } satisfies TreePickerLabels;
const en = { placeholder: "Select", loading: "Loading", empty: "No data", failed: "Failed to load", retry: "Retry" } satisfies TreePickerLabels;

export const TREE_PICKER_LABEL_CATALOG: BilingualLabels<TreePickerLabels> = { name: "treePicker", "zh-CN": zhCN, en };
