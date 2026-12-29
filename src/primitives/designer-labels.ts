/**
 * 设计器工作区无头件(`IssueList`)的双语默认文案(纯数据, 服务端也可 import)。
 */
import type { BilingualLabels } from "../label-locale";

export interface DesignerIssueLabels {
  /** 问题总数(按钮文案,也是读屏播报)。 */
  summary: (count: number) => string;
  /** 按钮的悬停提示:点一下跳到第一个问题。 */
  locate: string;
}

const zhCN = {
  summary: (count: number) => `${count} 个问题`,
  locate: "定位到第一个问题",
} satisfies DesignerIssueLabels;

const en = {
  summary: (count: number) => (count === 1 ? "1 issue" : `${count} issues`),
  locate: "Go to first issue",
} satisfies DesignerIssueLabels;

export const DESIGNER_ISSUE_LABEL_CATALOG: BilingualLabels<DesignerIssueLabels> = { name: "designerIssues", "zh-CN": zhCN, en };

/** `DesignerWorkspace` 全屏层的文案。 */
export interface DesignerWorkspaceLabels {
  /** 全屏层(`role="dialog"`)的无障碍名;宿主通常用 `aria-label` 传具体名称(如「表单设计 · 采购申请」)。 */
  name: string;
}

export const DESIGNER_WORKSPACE_LABEL_CATALOG: BilingualLabels<DesignerWorkspaceLabels> = {
  name: "designerWorkspace",
  "zh-CN": { name: "设计器" },
  en: { name: "Designer" },
};
