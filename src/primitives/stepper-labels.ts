/**
 * Stepper 的双语默认文案(纯数据, 服务端也可 import):各状态给读屏的说明。
 */
import type { BilingualLabels } from "../label-locale";

export interface StepperLabels {
  done: string;
  current: string;
  upcoming: string;
  error: string;
}

const zhCN = { done: "已完成", current: "当前步骤", upcoming: "未开始", error: "出错" } satisfies StepperLabels;
const en = { done: "Completed", current: "Current step", upcoming: "Not started", error: "Error" } satisfies StepperLabels;

export const STEPPER_LABEL_CATALOG: BilingualLabels<StepperLabels> = { name: "stepper", "zh-CN": zhCN, en };
