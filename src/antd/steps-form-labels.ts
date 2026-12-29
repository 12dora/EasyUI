/**
 * StepsForm 的双语默认文案(纯数据, 服务端也可 import)。
 * `stepOf` 收到从 1 起的当前步序号与总步数;`otherStepErrors` 收到其余有错步骤数。两者只在紧凑版式的步骤头里用。
 */
import type { BilingualLabels } from "../label-locale";

export interface StepsFormLabels {
  prev: string;
  next: string;
  submit: string;
  /** 本步错误汇总的标题。 */
  errorSummaryTitle: string;
  stepOf: (current: number, total: number) => string;
  /** 紧凑步骤头:其余步骤里还有错误。 */
  otherStepErrors: (count: number) => string;
}

const zhCN = {
  prev: "上一步",
  next: "下一步",
  submit: "提交",
  errorSummaryTitle: "请修正以下问题",
  stepOf: (current, total) => `第 ${current} 步，共 ${total} 步`,
  otherStepErrors: (count) => `另有 ${count} 步待修正`,
} satisfies StepsFormLabels;

const en = {
  prev: "Back",
  next: "Next",
  submit: "Submit",
  errorSummaryTitle: "Fix the following",
  stepOf: (current, total) => `Step ${current} of ${total}`,
  otherStepErrors: (count) => (count === 1 ? "1 more step needs fixes" : `${count} more steps need fixes`),
} satisfies StepsFormLabels;

export const STEPS_FORM_LABEL_CATALOG: BilingualLabels<StepsFormLabels> = { name: "stepsForm", "zh-CN": zhCN, en };
