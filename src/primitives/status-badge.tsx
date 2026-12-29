import { Badge, type BadgeTone } from "./badge";
import { STATUS_TEXT_CLASS } from "./status-text";

/**
 * Semantic status bucket. Hosts map their enums to a kind; the kit owns the colour.
 * `none` = 正常 / 缺省状态(已启用、已完成、已付款…):渲染为普通淡色文字,不画徽标;
 * 徽标只留给需要人处理的流程状态(待处理 / 进行中 / 失败 / 逾期)。
 */
export type StatusKind = "draft" | "pending" | "progress" | "success" | "danger" | "archived" | "neutral" | "none";

interface StatusBadgeBaseProps {
  status: string;
  testId?: string;
}

/** 文案与类别分开给:`labels` + 可选 `kindOf`(缺省走登记目录与内置表)。 */
export interface StatusBadgeLabelsProps extends StatusBadgeBaseProps {
  /** Translated label per status key. A missing key falls back to the raw status. */
  labels: Readonly<Record<string, string>>;
  kindOf?: (status: string) => StatusKind;
  map?: never;
}

/** 一处定义:`map={defineStatusMap({...})}`,文案与色调都从这张表取。 */
export interface StatusBadgeMapProps extends StatusBadgeBaseProps {
  map: StatusMap;
  labels?: never;
  kindOf?: never;
}

export type StatusBadgeProps = StatusBadgeLabelsProps | StatusBadgeMapProps;

const KIND_TONE: Readonly<Record<Exclude<StatusKind, "none">, BadgeTone>> = {
  draft: "muted",
  pending: "warning",
  progress: "progress",
  success: "success",
  danger: "danger",
  archived: "muted",
  neutral: "neutral",
};

/**
 * Built-in common status keys (lower snake case). Lookup is case-insensitive.
 * 正常态(approved / active / paid / completed …)与终态 / 停用(archived / closed / cancelled / inactive / disabled …)一律 `none`
 * (纯文字),不画徽标;需要人跟进的 pending / progress / danger 与流程中的 draft 仍是徽标。要给某个正常态强调,宿主自己用 `defineStatusMap` 写 `tone: "success"`。
 */
export const STATUS_KIND: Readonly<Record<string, StatusKind>> = Object.freeze({
  draft: "draft",
  pending: "pending",
  submitted: "pending",
  in_review: "pending",
  unpaid: "pending",
  scheduled: "pending",
  open: "pending",
  running: "progress",
  processing: "progress",
  in_progress: "progress",
  shipped: "progress",
  sent: "progress",
  approved: "none",
  accepted: "none",
  confirmed: "none",
  issued: "none",
  invoiced: "none",
  paid: "none",
  active: "none",
  enabled: "none",
  published: "none",
  succeeded: "none",
  completed: "none",
  done: "none",
  delivered: "none",
  rejected: "danger",
  overdue: "danger",
  failed: "danger",
  expired: "danger",
  voided: "danger",
  archived: "none",
  closed: "none",
  cancelled: "none",
  canceled: "none",
  withdrawn: "none",
  // 终态 / 停用不是需要人处理的状态:纯文字,与 ActiveBadge / EnabledBadge 的「关」一致;草稿仍是淡色徽标。
  inactive: "none",
  disabled: "none",
});

type KindIndex = ReadonlyMap<string, StatusKind>;

function normalize(status: string): string {
  return status.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

/** 注册 / 模块加载时把键一次性归一化进 Map,渲染期查表是 O(1),未命中也不再逐键跑正则。 */
function indexOf(map: Readonly<Record<string, StatusKind>>): KindIndex {
  const index = new Map<string, StatusKind>();
  for (const [key, kind] of Object.entries(map)) index.set(normalize(key), kind);
  return index;
}

const BUILTIN_INDEX: KindIndex = indexOf(STATUS_KIND);
const catalogs: KindIndex[] = [];

/**
 * Register host-specific status keys; later registrations win. Returns an unregister function.
 *
 * 只能在模块作用域、首次渲染之前调用:目录是模块级的可变状态,已渲染的徽章不会因为后来的注册而重渲染;
 * 在组件 / effect 里调用会让服务端与客户端标记不一致,且每次挂载都叠加一份注册。
 */
export function registerStatusCatalog(map: Readonly<Record<string, StatusKind>>): () => void {
  const entry = indexOf(map);
  catalogs.push(entry);
  return () => {
    const i = catalogs.indexOf(entry);
    if (i >= 0) catalogs.splice(i, 1);
  };
}

/** Default `kindOf`: registered catalogs (most recent first) → STATUS_KIND → "neutral". */
export function statusKindOf(status: string): StatusKind {
  const key = normalize(status);
  for (let i = catalogs.length - 1; i >= 0; i--) {
    const hit = catalogs[i]?.get(key);
    if (hit) return hit;
  }
  return BUILTIN_INDEX.get(key) ?? "neutral";
}

function ownLabel(labels: Readonly<Record<string, string>>, status: string): string {
  return Object.prototype.hasOwnProperty.call(labels, status) ? (labels[status] ?? status) : status;
}

/**
 * defineStatusMap 的色调。语义名之外也可直接写 StatusKind(draft / pending / progress / archived …)。
 * progress = 进行中(靛蓝),muted = 草稿(淡色);已归档 / 已关闭 / 停用这类终态用 `none`(纯文字);与 `Badge` 的同名色调是同一套。
 * `none` 在 `StatusKind` 里:写 `tone: "none"` 表示正常 / 缺省状态,渲染为普通淡色文字(不是徽标)。
 */
export type StatusTone = "success" | "warning" | "danger" | "progress" | "neutral" | "muted";

export interface StatusMapEntry {
  /** 已翻译的状态词,约 6 个汉字以内(easy-ui/badge-usage 会查)。 */
  label: string;
  /** 色调;`"none"` = 正常态,只显示淡色文字,不画徽标。 */
  tone: StatusTone | StatusKind;
}

/** defineStatusMap 的返回值:交给 `<StatusBadge map={…} />`,也可单独取文案 / 类别。 */
export interface StatusMap<K extends string = string> {
  readonly entries: Readonly<Record<K, Readonly<StatusMapEntry>>>;
  /** 状态 → 类别:先查本表(键归一化,不分大小写 / 空格 / 连字符),未命中走 statusKindOf。 */
  readonly kindOf: (status: string) => StatusKind;
  /** 状态 → 文案:原键 → 归一化键 → 原始状态。 */
  readonly labelOf: (status: string) => string;
}

const TONE_KIND: Readonly<Record<StatusTone, StatusKind>> = {
  success: "success",
  warning: "pending",
  danger: "danger",
  progress: "progress",
  neutral: "neutral",
  muted: "archived",
};

function kindOfTone(tone: StatusTone | StatusKind): StatusKind {
  return Object.prototype.hasOwnProperty.call(TONE_KIND, tone) ? TONE_KIND[tone as StatusTone] : (tone as StatusKind);
}

/**
 * 宿主在一处把业务状态映射到文案与色调:
 * `const ORDER_STATUS = defineStatusMap({ draft: { label: "草稿", tone: "muted" }, paid: { label: "已付款", tone: "success" } })`,
 * 页面里只写 `<StatusBadge status={row.status} map={ORDER_STATUS} />`。模块作用域调用一次即可,表在创建时归一化并冻结。
 */
export function defineStatusMap<K extends string>(entries: Readonly<Record<K, StatusMapEntry>>): StatusMap<K> {
  const kinds = new Map<string, StatusKind>();
  const labels = new Map<string, string>();
  for (const [key, entry] of Object.entries(entries) as Array<[string, StatusMapEntry]>) {
    kinds.set(normalize(key), kindOfTone(entry.tone));
    labels.set(normalize(key), entry.label);
  }
  const frozen = Object.freeze({ ...entries }) as Readonly<Record<K, Readonly<StatusMapEntry>>>;
  return Object.freeze({
    entries: frozen,
    kindOf: (status: string) => kinds.get(normalize(status)) ?? statusKindOf(status),
    labelOf: (status: string) => {
      const own: Readonly<StatusMapEntry> | undefined = Object.prototype.hasOwnProperty.call(frozen, status) ? frozen[status as K] : undefined;
      if (own) return own.label;
      return labels.get(normalize(status)) ?? status;
    },
  });
}

/**
 * Semantic status pill: the host supplies the status key and its translated labels, the kit
 * picks the tone from the status kind. No tone/className escape hatch by design; hosts that
 * need extra styling can target `[data-part="status-badge"][data-kind=…]`.
 * 业务状态多时用 `map={defineStatusMap({...})}` 一处给齐文案与色调,不再分别维护 labels 与登记目录。
 *
 * `none`(正常态)渲染为 `<span class="text-ink-soft">`,不画徽标;`statusColumn` 与页头 / 行内共用本组件,列表与筛选读到的是同一个结果。
 *
 * 旧的 `statusTone()`(按后端枚举返回 Badge 色调)已删除:后端状态一律经 `defineStatusMap` / `StatusBadge` 映射,正常态与终态为 `none` 纯文字。
 */
export function StatusBadge(props: StatusBadgeProps) {
  const { status, testId } = props;
  const kind = props.map ? props.map.kindOf(status) : (props.kindOf ?? statusKindOf)(status);
  const label = props.map ? props.map.labelOf(status) : ownLabel(props.labels, status);
  if (kind === "none") {
    // 正常态:纯文字,字号 / 基线继承周围文字(表格单元、行内),不是徽标。
    return (
      <span className={STATUS_TEXT_CLASS} data-part="status-badge" data-kind="none" data-status={status} data-test-id={testId}>
        {label}
      </span>
    );
  }
  return (
    <Badge tone={KIND_TONE[kind]} data-part="status-badge" data-kind={kind} data-status={status} testId={testId}>
      {label}
    </Badge>
  );
}
