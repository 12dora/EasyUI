import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import type { AiSettingsLabels } from "./ai-settings-labels";

/** 模型与推理强度;任务里不写 = 用缺省。 */
export interface AiModelChoice {
  model?: string;
  effort?: string;
}

export interface AiTaskSettings extends AiModelChoice {
  key: string;
  name: string;
  enabled: boolean;
}

export interface AiSettings {
  enabled: boolean;
  baseUrl: string;
  appId: string;
  /** 已保存过令牌;令牌本身从不下发。 */
  tokenSaved: boolean;
  /** 本应用签名公钥,登记到服务方。 */
  publicKey?: string;
  model: string;
  effort?: string;
  maxOutputTokens: number;
  timeoutSeconds: number;
  tasks: readonly AiTaskSettings[];
  dailyRunsPerPerson: number;
  concurrentPerPerson: number;
  concurrentTotal: number;
  dailyTokens: number;
  retentionDays: number;
}

/** 保存的内容;`token` 只在重新填写时才有。 */
export type AiSettingsDraft = Omit<AiSettings, "tokenSaved" | "publicKey"> & { token?: string };

export interface AiModelOption {
  id: string;
  name: string;
  /** 可用的推理强度,如 `low` / `medium` / `high`;空 = 不支持设置。 */
  efforts: readonly string[];
}

export interface AiTestResult {
  ok: boolean;
  /** 结果说明,如失败原因。 */
  message?: string;
}

export interface AiUsageRow {
  key: string;
  name: string;
  runs: number;
  tokens: number;
  /** 未改动直接确认。 */
  accepted: number;
  /** 修改后确认。 */
  edited: number;
  dismissed: number;
}

export interface AiUsage {
  days: number;
  rows: readonly AiUsageRow[];
}

export interface AiSettingsSurfaceProps {
  title?: string;
  settings: AiSettings;
  /** 服务方允许本应用使用的模型;取不到时给空数组。 */
  models: readonly AiModelOption[];
  onSave: (settings: AiSettingsDraft) => Promise<void>;
  /** 用已保存的连接试一次。 */
  onTest?: () => Promise<AiTestResult>;
  /** 近期用量;不给则不显示这一组。 */
  usage?: AiUsage;
  /** 不能修改时只读。 */
  canEdit?: boolean;
  /** 页头页签。 */
  headerTabs?: ReactNode;
  labels?: Partial<AiSettingsLabels>;
  locale?: UiLocale;
  testId?: string;
}
