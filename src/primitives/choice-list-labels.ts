/**
 * ChoiceList 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface ChoiceListLabels {
  /** 选项组的读屏名(宿主未给 `aria-label` / `aria-labelledby` 时)。 */
  group?: string;
}

const zhCN = { group: "选项" } satisfies Required<ChoiceListLabels>;
const en = { group: "Options" } satisfies Required<ChoiceListLabels>;

export const CHOICE_LIST_LABEL_CATALOG: BilingualLabels<Required<ChoiceListLabels>> = { name: "choiceList", "zh-CN": zhCN, en };
