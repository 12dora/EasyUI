// 纯数据,不带 "use client":服务端与文案一致性测试都可直接导入。
import type { BilingualLabels } from "../label-locale";

export interface QueryInputLabels {
  /** 输入框占位。 */
  placeholder: string;
  /** 输入框读屏名(占位文字消失后仍可识别)。 */
  input: string;
  /** 提交按钮。 */
  submit: string;
  /** 重置按钮。 */
  reset: string;
  /** 语法说明按钮的读屏名与浮层标题。 */
  help: string;
  /** 展开为多行。 */
  expand: string;
  /** 收起为单行。 */
  collapse: string;
  /** 字段建议列表的读屏名。 */
  suggestions: string;
}

/** `QueryInput` 默认文案(zh-CN / en);宿主 `labels` 逐键覆盖。 */
export const QUERY_INPUT_LABEL_CATALOG: BilingualLabels<QueryInputLabels> = {
  name: "queryInput",
  "zh-CN": {
    placeholder: "输入关键词或检索式",
    input: "检索式",
    submit: "检索",
    reset: "重置",
    help: "检索语法",
    expand: "展开输入框",
    collapse: "收起输入框",
    suggestions: "检索字段",
  },
  en: {
    placeholder: "Enter keywords or a query",
    input: "Query",
    submit: "Search",
    reset: "Reset",
    help: "Query syntax",
    expand: "Expand input",
    collapse: "Collapse input",
    suggestions: "Search fields",
  },
};
