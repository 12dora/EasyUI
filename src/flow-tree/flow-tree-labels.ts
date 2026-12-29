/**
 * FlowTreeCanvas 双语默认文案(纯数据,服务端也可 import)。
 */
import type { BilingualLabels } from "../label-locale";

export interface FlowTreeLabels {
  /** 在步骤或分叉之后添加。 */
  insertAfter: (label: string) => string;
  /** 在分支开头添加。 */
  insertBranchStart: (label: string) => string;
  /** 在首个步骤之前添加。 */
  insertBefore: (label: string) => string;
  /** 空画布添加首个步骤。 */
  insertFirst: string;
  /** 为分叉添加新分支(无障碍名称)。 */
  addBranch: string;
  /** 添加分支按钮的简短可见文字。 */
  addBranchShort: string;
  /** 删除步骤、分叉或分支。 */
  remove: (label: string) => string;
  /** 分支左移。 */
  moveBranchLeft: (label: string) => string;
  /** 分支右移。 */
  moveBranchRight: (label: string) => string;
  /** 折叠分支。 */
  collapseBranch: (label: string) => string;
  /** 展开分支。 */
  expandBranch: (label: string) => string;
  /** 折叠占位按钮文案(按分支内所有层级卡片计数)。 */
  expandSteps: (count: number) => string;
  /** 分支移位后的礼貌读屏播报。 */
  branchMoved: (position: number, total: number) => string;
  /** 有序分叉下非固定分支的顺位无障碍名称前缀。 */
  branchOrder: (position: number) => string;
  /** 高亮路径上的读屏补充说明。 */
  onPath: string;
  /** 错误语气文字标识。 */
  issueError: string;
  /** 警告语气文字标识。 */
  issueWarning: string;
  /** 折叠分支内含错误时的文字标识。 */
  nestedIssueError: string;
  /** 折叠分支内含警告时的文字标识。 */
  nestedIssueWarning: string;
}

const zhCN: FlowTreeLabels = {
  insertAfter: (label) => `在「${label}」后添加`,
  insertBranchStart: (label) => `在「${label}」开头添加`,
  insertBefore: (label) => `在「${label}」前添加`,
  insertFirst: "添加步骤",
  addBranch: "添加分支",
  addBranchShort: "分支",
  remove: (label) => `删除「${label}」`,
  moveBranchLeft: (label) => `向左移动「${label}」`,
  moveBranchRight: (label) => `向右移动「${label}」`,
  collapseBranch: (label) => `折叠「${label}」`,
  expandBranch: (label) => `展开「${label}」`,
  expandSteps: (count) => (count > 0 ? `展开 ${count} 个步骤` : "展开分支"),
  branchMoved: (position, total) => `已移到第 ${position} 位，共 ${total} 位`,
  branchOrder: (position) => `第 ${position} 顺位`,
  onPath: "在当前路径上",
  issueError: "错误",
  issueWarning: "警告",
  nestedIssueError: "分支内存在错误",
  nestedIssueWarning: "分支内存在警告",
};

const en: FlowTreeLabels = {
  insertAfter: (label) => `Add after "${label}"`,
  insertBranchStart: (label) => `Add at start of "${label}"`,
  insertBefore: (label) => `Add before "${label}"`,
  insertFirst: "Add step",
  addBranch: "Add branch",
  addBranchShort: "Branch",
  remove: (label) => `Remove "${label}"`,
  moveBranchLeft: (label) => `Move "${label}" left`,
  moveBranchRight: (label) => `Move "${label}" right`,
  collapseBranch: (label) => `Collapse "${label}"`,
  expandBranch: (label) => `Expand "${label}"`,
  expandSteps: (count) => (count > 0 ? `Expand ${count} ${count === 1 ? "step" : "steps"}` : "Expand branch"),
  branchMoved: (position, total) => `Moved to position ${position} of ${total}`,
  branchOrder: (position) => `Priority ${position}`,
  onPath: "On highlighted path",
  issueError: "Error",
  issueWarning: "Warning",
  nestedIssueError: "Branch contains errors",
  nestedIssueWarning: "Branch contains warnings",
};

export const FLOW_TREE_LABEL_CATALOG: BilingualLabels<FlowTreeLabels> = {
  name: "flowTree",
  "zh-CN": zhCN,
  en,
};
