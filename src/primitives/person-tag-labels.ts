/**
 * PersonTagGroup 的双语默认文案(纯数据,服务端也可 import)。
 * `more` = 折叠按钮「+N」的无障碍名称与文字模式的读屏前缀。
 */
import type { BilingualLabels } from "../label-locale";

export interface PersonTagLabels {
  /** 折叠触发器「+N」的读屏名称,如「另有 3 人」。 */
  more: (count: number) => string;
}

const zhCN = {
  more: (count: number) => `另有 ${count} 人`,
} satisfies PersonTagLabels;

const en = {
  more: (count: number) => `${count} more`,
} satisfies PersonTagLabels;

export const PERSON_TAG_LABEL_CATALOG: BilingualLabels<PersonTagLabels> = {
  name: "personTag",
  "zh-CN": zhCN,
  en,
};
