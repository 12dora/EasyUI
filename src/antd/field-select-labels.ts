/** FieldSelect 的双语默认文案(纯数据,不拉 antd)。 */
import type { BilingualLabels } from "../label-locale";

export interface FieldSelectLabels {
  /** 宿主没给 placeholder 时的占位。 */
  placeholder: string;
  /** 依赖的父字段还没选时的占位(宿主可按业务写成「请先选择客户」)。 */
  parentPlaceholder: string;
  /** 已选值的名字还没到(选项在加载)。 */
  loading: string;
  /** 已选值查无记录(已删除 / 无权限);绝不显示原始编码。 */
  unknown: string;
}

export const FIELD_SELECT_LABEL_CATALOG: BilingualLabels<FieldSelectLabels> = {
  name: "fieldSelect",
  "zh-CN": { placeholder: "请选择", parentPlaceholder: "请先选择…", loading: "正在加载", unknown: "已删除或无权限" },
  en: { placeholder: "Select", parentPlaceholder: "Select a parent first…", loading: "Loading", unknown: "Deleted or no access" },
};
