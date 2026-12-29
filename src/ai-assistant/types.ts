import type { ReactNode } from "react";

import type { UiLocale } from "../label-locale";
import type { AiAssistantLabels } from "./ai-labels";

/**
 * 智能识别(邮件 / 文件 / 粘贴文字 → 待确认的登记内容)的界面契约。
 * 库内不取数、不判权限:数据与回调都经 props;匹配、检查、写入由宿主服务端负责。
 */

// ── 字段 ─────────────────────────────────────────────────────────────────────

/** 表格里的单元格种类;`AiFieldKind` 另有整块的 `table`。 */
export type AiCellKind = "text" | "textarea" | "number" | "money" | "date" | "select" | "entity" | "bool";
export type AiFieldKind = AiCellKind | "table";

export interface AiFieldOption {
  value: string;
  label: string;
}

/** 关联已有记录的值;`id` 为 `null` = 按 `label` 新建。 */
export interface AiEntityValue {
  id: string | null;
  label: string;
}

/** `date` 为 `YYYY-MM-DD`;`entity` 为 `AiEntityValue`;`table` 为行对象数组。空值用 `null`。 */
export type AiCellValue = string | number | boolean | AiEntityValue | null;
export type AiRow = Readonly<Record<string, AiCellValue | undefined>>;
export type AiValue = AiCellValue | readonly AiRow[];
export type AiValues = Readonly<Record<string, AiValue | undefined>>;

interface AiFieldBase {
  key: string;
  label: string;
  required?: boolean;
  /** 只显示文字,不可改,不算缺项;单个字段与表格列都可用。值照常取自 `values`,由服务端给。 */
  readOnly?: boolean;
  /** `select` 的选项。 */
  options?: readonly AiFieldOption[];
  /** `entity` 的对象类型(宿主自定,如 `customer`),交给 `renderEntity` 选用哪种选择器。 */
  entity?: string;
  /** 数字的单位 / 金额的币种,显示为输入框后缀。 */
  unit?: string;
  /** `number` / `money` 最多几位小数(0–10)。不写时 `number` 照原值显示,`money` 为两位:精度更高的单价必须写。 */
  decimals?: number;
}

/** 表格字段的一列。 */
export interface AiFieldColumn extends AiFieldBase {
  kind: AiCellKind;
  /** 列宽(px);不写按种类取。 */
  width?: number;
}

export interface AiField extends AiFieldBase {
  kind: AiFieldKind;
  /** 长内容(法定名称、地址)占两列。 */
  wide?: boolean;
  /** 已有记录里的当前值;与识别值不同时在字段下显示。 */
  existing?: AiValue;
  /** 改了它,其他字段的值可能随之不同(客户、发货单等):一改就调用 `onCheck`,不等停止输入。 */
  reload?: boolean;
  /** `table` 的列。 */
  columns?: readonly AiFieldColumn[];
}

// ── 登记内容 ──────────────────────────────────────────────────────────────────

/** 识别依据:原文里的一段话。 */
export interface AiEvidence {
  quote: string;
  page?: number;
  /** 附件 id;不写 = 正文。 */
  file?: string;
}

export interface AiIssue {
  level: "error" | "warning";
  /** 字段路径:`price`,表格单元格为 `rates.0.price`、整行为 `rates.0`;不写 = 整张卡片。 */
  field?: string;
  message: string;
  /** 相关记录在本应用内的路径(以一个 `/` 开头),说明文字随之成为链接;其他地址不生成链接。 */
  href?: string;
}

export interface AiMatchCandidate {
  id: string;
  label: string;
  detail?: string;
}

/** 与已有记录的匹配结果。 */
export interface AiMatch {
  /** 对应的 `entity` 字段 key;选中候选项即写入该字段。 */
  field: string;
  /** 对象名,如「客户」。 */
  noun: string;
  state: "matched" | "new" | "ambiguous";
  /** `matched` 的记录。 */
  record?: AiMatchCandidate & { href?: string };
  /** `ambiguous` 的候选。 */
  candidates?: readonly AiMatchCandidate[];
  /** 允许「都不是,新建」时给新记录的名称。 */
  newLabel?: string;
}

export interface AiTarget {
  href: string;
  label: string;
}

export interface AiProposal {
  id: string;
  /** 要做的事,如「新建客户」。 */
  title: string;
  /** 识别对象的一句话摘要,如公司名;收起后用于辨认。 */
  subject?: string;
  state: "pending" | "applied" | "dismissed";
  fields: readonly AiField[];
  values: AiValues;
  /** 键为字段路径(同 `AiIssue.field`)。 */
  evidence?: Readonly<Record<string, AiEvidence>>;
  issues?: readonly AiIssue[];
  matches?: readonly AiMatch[];
  /** 须先处理的其他登记内容 id。 */
  dependsOn?: readonly string[];
  /** 写入后的记录。 */
  target?: AiTarget;
}

/** 检查结果;`issues` 必给,其余给了才替换。行号按收到的行算。 */
export interface AiCheckResult {
  issues: readonly AiIssue[];
  fields?: readonly AiField[];
  /**
   * 按当前目标重算后的**全部**值(`fields` 里有而这里没有的键 = 空)。没改过的字段与单元格换成这里的值并提示哪些变了,
   * 本人改过的保留。改过的表格只给收到的那些行,次序不变。
   */
  values?: AiValues;
  /** 当前目标下没有本人修改时的全部值,照内核返回的给:与它不同的才算本人改过,改回它即取消修改。 */
  baseline?: AiValues;
  /** 行数与重算结果不同、保留了本人各行的表格(键 → 标记),照内核返回的给:请本人核对后随 `tables` 带回。 */
  unaligned?: Readonly<Record<string, string>>;
}

export interface AiCellRef {
  row: number;
  column: string;
}

/** 一张改过的表格里哪些是本人改的;行号按界面上的行,含取消勾选的。 */
export interface AiTableEdit {
  /** 界面上的行数。 */
  total: number;
  /** `values` 里各行在界面上的行号。 */
  kept: readonly number[];
  cells: readonly AiCellRef[];
  acknowledged?: string;
}

/** `edited` 里的表格 → 具体改动;原样交给服务端,没改过的格由服务端重算。 */
export type AiTableEdits = Readonly<Record<string, AiTableEdit>>;

export type AiApplyResult =
  | { ok: true; target?: AiTarget }
  | {
      ok: false;
      /** 将写入的值与界面上的不同(内核的 `PROPOSAL_CHANGED`):再调用一次 `onCheck`,显示新值并请本人核对。 */
      changed?: boolean;
      message?: string;
      issues?: readonly AiIssue[];
    };

/** 实体选择器插槽的附加信息。 */
export interface AiEntityContext {
  /** 读屏名(表格单元格没有可见标签)。 */
  label: string;
  size?: "sm" | "md";
  testId?: string;
}

export type AiRenderEntity = (field: AiField | AiFieldColumn, value: AiEntityValue | null, onChange: (value: AiEntityValue | null) => void, context: AiEntityContext) => ReactNode;

export interface AiProposalActions {
  /**
   * 修改后检查(停止输入 0.6 秒后调用,改 `reload` 字段时立即调用;确认前必先完成)。
   * `values` = 界面上的全部值,不含取消勾选的表格行;`edited` = 其中本人改过的键(取消勾选过行的表格也算),
   * 不含由 `AiCheckResult.values` 换上的键。`tables` = 改过的表格里具体改了哪些格。
   * 不给 = 只做必填检查。
   */
  onCheck?: (id: string, values: AiValues, edited: readonly string[], signal: AbortSignal, tables: AiTableEdits) => Promise<AiCheckResult>;
  /** 确认写入;一次一张,`values` / `edited` / `tables` 同 `onCheck`。业务上不能写入时返回 `ok: false`,抛错按通用失败提示处理。 */
  onApply: (id: string, values: AiValues, edited: readonly string[], tables: AiTableEdits) => Promise<AiApplyResult>;
  onDismiss: (id: string) => Promise<void>;
  /** 关联已有记录的选择器;不给时只读显示名称。 */
  renderEntity?: AiRenderEntity;
}

export interface AiProposalCardProps extends AiProposalActions {
  proposal: AiProposal;
  /** 须先处理的登记内容名称;有值时不能确认。 */
  blockedBy?: string;
  /** 字段获得焦点时给出对应原文;没有依据的字段给 `null`。 */
  onEvidence?: (evidence: AiEvidence | null) => void;
  labels?: Partial<AiAssistantLabels>;
  locale?: UiLocale;
  testId?: string;
}

// ── 来源 ─────────────────────────────────────────────────────────────────────

export interface AiSourceFile {
  id: string;
  name: string;
  /** 字节数。 */
  size?: number;
  /** 提取出的文字;分页文件给 `pages`。 */
  text?: string;
  pages?: readonly string[];
}

/** 原文;一律按纯文字显示,不解析 HTML,链接不可点。 */
export interface AiSource {
  title: string;
  from?: string;
  /** ISO 时间。 */
  at?: string;
  text?: string;
  files?: readonly AiSourceFile[];
}

export interface AiRun {
  id: string;
  state: "queued" | "running" | "done" | "failed";
  /** 失败原因(可直接给人看的说明)。 */
  message?: string;
}

export interface AiDetail {
  /** 与列表项 id 相同。 */
  id: string;
  source: AiSource;
  /** 没有 = 尚未识别。 */
  run?: AiRun;
  proposals: readonly AiProposal[];
}

// ── 列表与整页 ────────────────────────────────────────────────────────────────

export type AiSegment = "mail" | "pending" | "handled";

export interface AiInboxItem {
  id: string;
  title: string;
  from?: string;
  at: string;
  /** 附件名。 */
  files?: readonly string[];
  /** 识别状态;没有 = 尚未识别。 */
  state?: AiRun["state"];
  /** 待确认数。 */
  pending?: number;
}

/** 邮箱接入状态:`consent` 未授权、`none` 未连接邮箱、`reauth` 登录已过期。 */
export type AiConnection = "ready" | "consent" | "none" | "reauth";

export interface AiConnectPanelProps {
  state: Exclude<AiConnection, "ready">;
  /** 授权 / 连接 / 重新登录的页面地址。 */
  href: string;
  size?: "section" | "compact";
  labels?: Partial<AiAssistantLabels>;
  locale?: UiLocale;
  testId?: string;
}

/** 不能识别的原因:今日次数用完、同时进行的过多、应用总量用完、已停用。 */
export type AiLimitReason = "daily" | "concurrent" | "quota" | "disabled";

export interface AiLimit {
  used: number;
  total: number;
  reason?: AiLimitReason;
}

/** 上传前的文件检查;服务端仍按内容复核。 */
export interface AiFileRules {
  /** 扩展名,小写不带点。 */
  extensions?: readonly string[];
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
}

export interface AiAssistantSurfaceProps extends AiProposalActions {
  title?: string;
  /** 页头右侧操作(如「设置」)。 */
  actions?: ReactNode;
  segment: AiSegment;
  onSegmentChange: (segment: AiSegment) => void;
  /** 「待确认」页签上的数字。 */
  pendingCount?: number;
  query: string;
  onQueryChange: (query: string) => void;
  /** 当前页签的列表。 */
  items: readonly AiInboxItem[];
  listLoading?: boolean;
  /** 列表加载失败。 */
  listFailed?: boolean;
  onListRetry?: () => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** 选中项的内容;`undefined` = 加载中。 */
  detail: AiDetail | null | undefined;
  detailFailed?: boolean;
  onDetailRetry?: () => void;
  connection?: AiConnection;
  /** 授权 / 连接邮箱的页面地址(`connection` 不是 `ready` 时必给)。 */
  connectHref?: string;
  limit?: AiLimit;
  /** 识别选中的邮件;`again` = 重新识别。 */
  onRecognise: (id: string, again: boolean) => Promise<void>;
  onSubmitFiles?: (files: File[]) => Promise<void>;
  onSubmitText?: (text: string) => Promise<void>;
  fileRules?: AiFileRules;
  labels?: Partial<AiAssistantLabels>;
  locale?: UiLocale;
  testId?: string;
}
