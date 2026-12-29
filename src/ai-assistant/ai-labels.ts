import type { BilingualLabels } from "../label-locale";
import type { AiLimitReason, AiSegment } from "./types";

interface ConnectText {
  title: string;
  description: string;
  action: string;
}

/** `AiAssistantSurface` / `AiProposalCard` / `AiConnectPanel` 的文案。 */
export interface AiAssistantLabels {
  title: string;
  segments: Record<AiSegment, string>;
  segmentsLabel: string;
  search: string;
  listLabel: string;
  listEmpty: Record<AiSegment, string>;
  listNoResults: string;
  loadFailed: string;
  retry: string;
  states: { queued: string; running: string; failed: string };
  pendingItems: (count: number) => string;
  attachments: (names: string) => string;
  drop: string;
  chooseFiles: string;
  pasteText: string;
  pastePlaceholder: string;
  cancel: string;
  submitFailed: string;
  fileType: (name: string) => string;
  fileSize: (name: string, limit: string) => string;
  fileCount: (limit: number) => string;
  fileTotal: (limit: string) => string;
  connect: { consent: ConnectText; none: ConnectText; reauth: ConnectText };
  limit: (used: number, total: number) => string;
  limitReasons: Record<AiLimitReason, string>;
  back: string;
  selectHint: string;
  recognise: string;
  recogniseAgain: string;
  running: string;
  runningHint: string;
  failed: string;
  failedHint: string;
  nothingFound: string;
  source: string;
  proposals: string;
  openCount: (count: number) => string;
  allHandled: string;
  viewSource: string;
  quote: (text: string) => string;
  page: (page: number) => string;
  notLocated: string;
  noText: string;
  confirm: string;
  dismiss: string;
  applied: string;
  dismissed: string;
  applyFailed: string;
  updated: (names: string) => string;
  reviewUpdated: string;
  toFix: (count: number) => string;
  dependsOn: (title: string) => string;
  matched: (noun: string) => string;
  isNew: (noun: string) => string;
  ambiguous: (noun: string, count: number) => string;
  createNew: (name: string) => string;
  existing: (text: string) => string;
  original: (text: string) => string;
  changed: string;
  empty: string;
  yes: string;
  no: string;
  missing: string;
  missingChoice: string;
  rowsSelected: (selected: number, total: number) => string;
  keepOneRow: string;
  rowIssue: (row: number, column: string | undefined, message: string) => string;
  moreIssues: (count: number) => string;
}

/** 双语默认文案(纯数据);组件按 `locale` 取一份,宿主 `labels` 逐键覆盖。 */
export const AI_ASSISTANT_LABEL_CATALOG: BilingualLabels<AiAssistantLabels> = {
  name: "AiAssistant",
  "zh-CN": {
    title: "智能识别",
    segments: { mail: "邮件", pending: "待确认", handled: "已处理" },
    segmentsLabel: "来源",
    search: "搜索主题、发件人",
    listLabel: "来源列表",
    listEmpty: { mail: "暂无邮件", pending: "暂无待确认内容", handled: "暂无已处理内容" },
    listNoResults: "没有符合条件的内容",
    loadFailed: "加载失败",
    retry: "重试",
    states: { queued: "排队中", running: "识别中", failed: "识别失败" },
    pendingItems: (count) => `待确认 ${count}`,
    attachments: (names) => `附件：${names}`,
    drop: "拖入文件，或",
    chooseFiles: "选择文件",
    pasteText: "粘贴文字",
    pastePlaceholder: "粘贴邮件、聊天记录或报价内容",
    cancel: "取消",
    submitFailed: "提交失败，请重试",
    fileType: (name) => `不支持的文件类型：${name}`,
    fileSize: (name, limit) => `${name} 超过 ${limit}`,
    fileCount: (limit) => `一次最多 ${limit} 个文件`,
    fileTotal: (limit) => `文件合计超过 ${limit}`,
    connect: {
      consent: { title: "尚未授权读取邮箱", description: "授权后显示本人邮件，点击识别时才读取正文。", action: "前往授权" },
      none: { title: "尚未连接邮箱", description: "连接后显示本人邮件。", action: "连接邮箱" },
      reauth: { title: "邮箱登录已过期", description: "重新登录后继续使用。", action: "重新登录" },
    },
    limit: (used, total) => `今日已识别 ${used} / ${total} 次`,
    limitReasons: {
      daily: "今日识别次数已用完",
      concurrent: "正在识别的内容较多，请稍后再试",
      quota: "今日识别总量已用完",
      disabled: "识别功能已停用",
    },
    back: "返回列表",
    selectHint: "选择左侧内容查看",
    recognise: "识别",
    recogniseAgain: "重新识别",
    running: "正在识别",
    runningHint: "可先处理其他内容。",
    failed: "识别失败",
    failedHint: "请重新识别，或手工登记。",
    nothingFound: "未识别到可登记的内容",
    source: "原文",
    proposals: "识别结果",
    openCount: (count) => `${count} 项待确认`,
    allHandled: "已全部处理",
    viewSource: "查看原文",
    quote: (text) => `“${text}”`,
    page: (page) => `第 ${page} 页`,
    notLocated: "原文中未定位到该内容",
    noText: "该文件没有可显示的文字",
    confirm: "确认写入",
    dismiss: "忽略",
    applied: "已写入",
    dismissed: "已忽略",
    applyFailed: "写入失败，请重试",
    updated: (names) => `已更新：${names}`,
    reviewUpdated: "内容已更新，请核对后再确认",
    toFix: (count) => `${count} 项需处理`,
    dependsOn: (title) => `请先处理「${title}」`,
    matched: (noun) => `已匹配${noun}`,
    isNew: (noun) => `将新建${noun}`,
    ambiguous: (noun, count) => `有 ${count} 个相近的${noun}，请选择`,
    createNew: (name) => `新建「${name}」`,
    existing: (text) => `现有：${text}`,
    original: (text) => `识别值：${text}`,
    changed: "已修改",
    empty: "空",
    yes: "是",
    no: "否",
    missing: "未识别到，请填写",
    missingChoice: "请选择",
    rowsSelected: (selected, total) => `已选 ${selected} / ${total} 行`,
    keepOneRow: "至少选择一行",
    rowIssue: (row, column, message) => `第 ${row} 行${column ? ` ${column}` : ""}：${message}`,
    moreIssues: (count) => `另有 ${count} 处`,
  },
  en: {
    title: "Smart capture",
    segments: { mail: "Mail", pending: "To confirm", handled: "Done" },
    segmentsLabel: "Source",
    search: "Search subject or sender",
    listLabel: "Sources",
    listEmpty: { mail: "No mail", pending: "Nothing to confirm", handled: "Nothing processed yet" },
    listNoResults: "No matches",
    loadFailed: "Failed to load",
    retry: "Retry",
    states: { queued: "Queued", running: "In progress", failed: "Failed" },
    pendingItems: (count) => `${count} to confirm`,
    attachments: (names) => `Attachments: ${names}`,
    drop: "Drop files here, or",
    chooseFiles: "Choose files",
    pasteText: "Paste text",
    pastePlaceholder: "Paste a message, chat or quotation",
    cancel: "Cancel",
    submitFailed: "Submission failed. Try again.",
    fileType: (name) => `Unsupported file type: ${name}`,
    fileSize: (name, limit) => `${name} exceeds ${limit}`,
    fileCount: (limit) => `Up to ${limit} files at a time`,
    fileTotal: (limit) => `Files exceed ${limit} in total`,
    connect: {
      consent: { title: "Mailbox access not granted", description: "Once granted, your own mail is listed. Content is read only when you start recognition.", action: "Grant access" },
      none: { title: "No mailbox connected", description: "Connect a mailbox to list your own mail.", action: "Connect mailbox" },
      reauth: { title: "Mailbox sign-in expired", description: "Sign in again to continue.", action: "Sign in" },
    },
    limit: (used, total) => `${used} of ${total} used today`,
    limitReasons: {
      daily: "Daily limit reached",
      concurrent: "Too many in progress. Try again later.",
      quota: "Today's total quota is used up",
      disabled: "Recognition is turned off",
    },
    back: "Back to list",
    selectHint: "Select an item to view it",
    recognise: "Recognise",
    recogniseAgain: "Recognise again",
    running: "Recognising",
    runningHint: "You can continue with other items.",
    failed: "Recognition failed",
    failedHint: "Try again, or enter the record manually.",
    nothingFound: "Nothing to register was found",
    source: "Source",
    proposals: "Results",
    openCount: (count) => `${count} to confirm`,
    allHandled: "All processed",
    viewSource: "View source",
    quote: (text) => `“${text}”`,
    page: (page) => `Page ${page}`,
    notLocated: "Passage not located in the source",
    noText: "This file has no text to display",
    confirm: "Confirm",
    dismiss: "Dismiss",
    applied: "Saved",
    dismissed: "Dismissed",
    applyFailed: "Saving failed. Try again.",
    updated: (names) => `Updated: ${names}`,
    reviewUpdated: "Values have been updated. Review them before confirming.",
    toFix: (count) => (count === 1 ? "1 item to resolve" : `${count} items to resolve`),
    dependsOn: (title) => `Process “${title}” first`,
    matched: (noun) => `Matched ${noun}`,
    isNew: (noun) => `New ${noun}`,
    ambiguous: (noun, count) => `${count} similar records (${noun}). Select one.`,
    createNew: (name) => `Create “${name}”`,
    existing: (text) => `Current: ${text}`,
    original: (text) => `Recognised: ${text}`,
    changed: "Edited",
    empty: "Empty",
    yes: "Yes",
    no: "No",
    missing: "Not found. Enter a value.",
    missingChoice: "Select a value",
    rowsSelected: (selected, total) => `${selected} of ${total} rows selected`,
    keepOneRow: "Select at least one row",
    rowIssue: (row, column, message) => `Row ${row}${column ? `, ${column}` : ""}: ${message}`,
    moreIssues: (count) => `${count} more`,
  },
};
