"use client";

/**
 * 智能识别:从邮件、文件、文字里识别出要登记的内容,对照原文核对后逐条确认写入。
 * 库内不取数、不判权限、不调用模型:数据与回调都经 props,匹配、检查、写入由宿主服务端负责。
 */

export type {
  AiApplyResult,
  AiAssistantSurfaceProps,
  AiCellKind,
  AiCellValue,
  AiCheckResult,
  AiConnection,
  AiConnectPanelProps,
  AiCellRef,
  AiDetail,
  AiEntityContext,
  AiEntityValue,
  AiEvidence,
  AiField,
  AiFieldColumn,
  AiFieldKind,
  AiFieldOption,
  AiFileRules,
  AiInboxItem,
  AiIssue,
  AiLimit,
  AiLimitReason,
  AiMatch,
  AiMatchCandidate,
  AiProposal,
  AiProposalActions,
  AiProposalCardProps,
  AiRenderEntity,
  AiRow,
  AiRun,
  AiSegment,
  AiSource,
  AiSourceFile,
  AiTableEdit,
  AiTableEdits,
  AiTarget,
  AiValue,
  AiValues,
} from "./types";
export type {
  AiModelChoice,
  AiModelOption,
  AiSettings,
  AiSettingsDraft,
  AiSettingsSurfaceProps,
  AiTaskSettings,
  AiTestResult,
  AiUsage,
  AiUsageRow,
} from "./ai-settings-types";
export { AI_ASSISTANT_LABEL_CATALOG, type AiAssistantLabels } from "./ai-labels";
export { AI_SETTINGS_LABEL_CATALOG, type AiSettingsLabels } from "./ai-settings-labels";
export { AiAssistantSurface } from "./assistant-surface";
export { AiProposalCard } from "./proposal-card";
export { AiConnectPanel } from "./connect-panel";
export { AiSettingsSurface } from "./settings-surface";
