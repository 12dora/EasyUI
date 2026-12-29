/**
 * 页面模板的双语默认文案(纯数据, 服务端也可 import)。模板只排版,这里只有给读屏的说明。
 */
import type { BilingualLabels } from "../label-locale";

export interface TemplateLabels {
  /** 缺省骨架(`WorkbenchTemplate` 首屏加载)给读屏的说明;骨架块本身对读屏隐藏。 */
  loading: string;
}

const zhCN = { loading: "正在加载" } satisfies TemplateLabels;
const en = { loading: "Loading" } satisfies TemplateLabels;

export const TEMPLATE_LABEL_CATALOG: BilingualLabels<TemplateLabels> = { name: "template", "zh-CN": zhCN, en };
