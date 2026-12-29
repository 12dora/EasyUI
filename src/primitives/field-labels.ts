/**
 * 说明浮层(Field / Checkbox `help`、`FieldHelp`、`InfoTooltip`、`FieldSwitch` 状态文字)的双语默认文案(纯数据,服务端也可 import)。
 * 宿主可用各组件的 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface FieldLabels {
  /** 说明按钮的读屏名,参数为被说明对象的标签文字:「说明：数量」/ "About Qty"。不与控件本身同名。 */
  help?: (label: string) => string;
  /** 标签没有纯文本(如只有图标的 ReactNode)时说明按钮的读屏名。 */
  helpGeneric?: string;
  /** `FieldSwitch` 开启时的状态文字。 */
  switchOn?: string;
  /** `FieldSwitch` 关闭时的状态文字。 */
  switchOff?: string;
  /** 必填的读屏文字:控件写不了 `aria-required`(勾选组、分段切换)时补在标签里,视觉上隐藏(星号只给眼睛看)。 */
  required?: string;
}

const zhCN = { help: (label: string) => `说明：${label}`, helpGeneric: "说明", switchOn: "开启", switchOff: "关闭", required: "必填" } satisfies Required<FieldLabels>;
const en = { help: (label: string) => `About ${label}`, helpGeneric: "Help", switchOn: "On", switchOff: "Off", required: "required" } satisfies Required<FieldLabels>;

export const FIELD_LABEL_CATALOG: BilingualLabels<Required<FieldLabels>> = { name: "field", "zh-CN": zhCN, en };
