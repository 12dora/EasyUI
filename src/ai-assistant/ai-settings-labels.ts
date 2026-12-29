import type { BilingualLabels } from "../label-locale";

/** `AiSettingsSurface` 的文案。 */
export interface AiSettingsLabels {
  title: string;
  connection: string;
  enabled: string;
  baseUrl: string;
  baseUrlInvalid: string;
  appId: string;
  token: string;
  tokenSaved: string;
  publicKey: string;
  test: string;
  testHint: string;
  testOk: string;
  testFailed: string;
  model: string;
  modelsEmpty: string;
  defaults: string;
  effort: string;
  efforts: Record<string, string>;
  maxOutputTokens: string;
  timeout: string;
  seconds: string;
  tasks: string;
  tasksHint: string;
  task: string;
  taskEnabled: string;
  followDefault: string;
  limits: string;
  dailyRuns: string;
  concurrentPerson: string;
  concurrentTotal: string;
  dailyTokens: string;
  timesUnit: string;
  itemsUnit: string;
  retention: string;
  retentionHelp: string;
  daysUnit: string;
  usage: string;
  usageRange: (days: number) => string;
  usageEmpty: string;
  runs: string;
  tokens: string;
  accepted: string;
  edited: string;
  dismissed: string;
  saveFailed: string;
}

export const AI_SETTINGS_LABEL_CATALOG: BilingualLabels<AiSettingsLabels> = {
  name: "AiSettings",
  "zh-CN": {
    title: "智能识别设置",
    connection: "连接",
    enabled: "启用智能识别",
    baseUrl: "服务地址",
    baseUrlInvalid: "请填写 https:// 开头的地址",
    appId: "应用标识",
    token: "访问令牌",
    tokenSaved: "已保存，留空不变",
    publicKey: "签名公钥",
    test: "测试连接",
    testHint: "请先保存修改",
    testOk: "连接正常",
    testFailed: "连接失败",
    model: "模型",
    modelsEmpty: "连接保存后可选择",
    defaults: "默认模型",
    effort: "推理强度",
    efforts: { minimal: "最低", low: "低", medium: "中", high: "高", xhigh: "很高", max: "最高" },
    maxOutputTokens: "输出上限",
    timeout: "超时",
    seconds: "秒",
    tasks: "识别任务",
    tasksHint: "未指定的任务使用默认模型。",
    task: "任务",
    taskEnabled: "启用",
    followDefault: "默认",
    limits: "用量限制",
    dailyRuns: "每人每日",
    concurrentPerson: "每人同时进行",
    concurrentTotal: "全部同时进行",
    dailyTokens: "每日 Token 总量",
    timesUnit: "次",
    itemsUnit: "项",
    retention: "原文保留",
    retentionHelp: "到期后删除邮件正文与文件，登记内容与操作记录保留。",
    daysUnit: "天",
    usage: "用量",
    usageRange: (days) => `近 ${days} 天`,
    usageEmpty: "暂无用量",
    runs: "识别次数",
    tokens: "Token",
    accepted: "直接确认",
    edited: "修改后确认",
    dismissed: "忽略",
    saveFailed: "保存失败，请重试",
  },
  en: {
    title: "Smart capture settings",
    connection: "Connection",
    enabled: "Enable smart capture",
    baseUrl: "Service URL",
    baseUrlInvalid: "Enter a URL starting with https://",
    appId: "Application ID",
    token: "Access token",
    tokenSaved: "Saved. Leave blank to keep.",
    publicKey: "Signing public key",
    test: "Test connection",
    testHint: "Save changes first",
    testOk: "Connection works",
    testFailed: "Connection failed",
    model: "Model",
    modelsEmpty: "Available once the connection is saved",
    defaults: "Default model",
    effort: "Reasoning effort",
    efforts: { minimal: "Minimal", low: "Low", medium: "Medium", high: "High", xhigh: "Very high", max: "Maximum" },
    maxOutputTokens: "Output limit",
    timeout: "Timeout",
    seconds: "s",
    tasks: "Tasks",
    tasksHint: "Tasks without a model use the default.",
    task: "Task",
    taskEnabled: "Enabled",
    followDefault: "Default",
    limits: "Usage limits",
    dailyRuns: "Per person per day",
    concurrentPerson: "In progress per person",
    concurrentTotal: "In progress in total",
    dailyTokens: "Tokens per day",
    timesUnit: "runs",
    itemsUnit: "items",
    retention: "Keep source for",
    retentionHelp: "Mail text and files are deleted afterwards. Registered data and the activity log are kept.",
    daysUnit: "days",
    usage: "Usage",
    usageRange: (days) => `Last ${days} days`,
    usageEmpty: "No usage",
    runs: "Runs",
    tokens: "Tokens",
    accepted: "Confirmed as is",
    edited: "Confirmed after edits",
    dismissed: "Dismissed",
    saveFailed: "Saving failed. Try again.",
  },
};
