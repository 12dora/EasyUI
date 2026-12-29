/**
 * SectionNav 的双语默认文案(纯数据,服务端也可 import)。宿主可用 `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface SectionNavLabels {
  /** 宽屏目录的标题,也是导航的读屏名(传了 `aria-label` 时两者都用 `aria-label`)。 */
  title?: string;
}

const zhCN = { title: "本页目录" } satisfies Required<SectionNavLabels>;
const en = { title: "On this page" } satisfies Required<SectionNavLabels>;

export const SECTION_NAV_LABEL_CATALOG: BilingualLabels<Required<SectionNavLabels>> = { name: "sectionNav", "zh-CN": zhCN, en };
