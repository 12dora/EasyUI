import type { SelectProps } from "antd";

/**
 * 选择类控件的只读展示:无边框、不弹下拉、无箭头 / 清除 / 搜索,文字保持正文色(不是灰掉的 disabled)。
 * `FieldSelect` / `EntityPicker` 的 `readOnly` 共用;已选值显示名字(选项 / 记录里能解析出的 label),不露编码。
 * 用于「由上下文锁定 / 预填」的值:客户由入口固定、编辑态下不可改的公司等。
 */
export const READ_ONLY_SELECT_PROPS = {
  open: false,
  variant: "borderless",
  suffixIcon: null,
  allowClear: false,
  showSearch: false,
  "aria-readonly": true,
} as const satisfies SelectProps;

const NOOP = () => undefined;

/**
 * 只读时一切变更入口都是空操作:键盘(多选 Backspace 删最后一项)、清除、选中 / 取消选中都不回调宿主;
 * 点开也不触发搜索。值由宿主受控(只读展示一律按受控值渲染),空操作之后界面不变。
 */
export const READ_ONLY_SELECT_HANDLERS = {
  onChange: NOOP,
  onSelect: NOOP,
  onDeselect: NOOP,
  onClear: NOOP,
  onOpenChange: NOOP,
} as const satisfies SelectProps;

/** 只读时不接收指针(没有可点的东西,也不出现手形 / 聚焦环),多选标签的删除图标隐藏。 */
export const READ_ONLY_SELECT_CLASS = "pointer-events-none [&_.ant-select-selection-item-remove]:hidden";

/** 只读且没有值时显示的占位。 */
export const READ_ONLY_EMPTY = "—";
