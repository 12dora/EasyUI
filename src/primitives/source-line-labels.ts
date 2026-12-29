/**
 * SourceLine(口径 / 来源行)的双语默认文案(纯数据, 服务端也可 import)。
 * `SourceLine` 按 组件 `locale` → `UiLocaleProvider` → 中文 取值, `labels` 逐键覆盖。
 */
import type { BilingualLabels } from "../label-locale";

export interface SourceLineLabels {
  /** 口径前缀(含冒号)。 */
  basis: string;
  /** 样本量,参数是已格式化的数字。 */
  sample: (n: string) => string;
  /** 给了 `href` 又没传 `linkLabel` 时的链接文字。 */
  link: string;
}

export const SOURCE_LINE_LABEL_CATALOG: BilingualLabels<SourceLineLabels> = {
  name: "sourceLine",
  "zh-CN": { basis: "口径：", sample: (n) => `样本 ${n}`, link: "查看口径" },
  en: { basis: "Basis: ", sample: (n) => `n = ${n}`, link: "View basis" },
};
