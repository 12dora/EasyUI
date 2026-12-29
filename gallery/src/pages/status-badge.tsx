import { StatusBadge, defineStatusMap, registerStatusCatalog, statusKindOf, type StatusKind } from "@easy-enterprise/ui";

import { Demo, StateGrid, Variant } from "../demo";

/*
 * StatusBadge 陈列页:宿主给状态键与文案,颜色由语义类别(StatusKind)决定,没有 tone 逃生口。
 * 键大小写、空格、连字符不敏感;宿主自有的状态键在模块作用域注册一次。
 * 新代码优先用 defineStatusMap:文案与色调一处定义,`map={…}` 传给 StatusBadge。
 * 正常态(已通过 / 已付款 / 已启用…)是 `none`:只显示淡色文字,不画徽标;徽标留给待处理 / 进行中 / 失败这类要人跟进的状态。
 */

// 宿主目录:模块作用域、首次渲染之前注册(在组件 / effect 里注册会造成服务端与客户端标记不一致)。
registerStatusCatalog({
  awaiting_sign: "pending",
  partially_shipped: "progress",
  on_hold: "danger",
});

const LABELS: Readonly<Record<string, string>> = {
  draft: "草稿",
  pending: "待审批",
  in_progress: "进行中",
  approved: "已通过",
  rejected: "已驳回",
  archived: "已归档",
  custom_flag: "人工标记",
  approved_flag: "已达标",
  awaiting_sign: "待签署",
  partially_shipped: "部分发货",
  on_hold: "已冻结",
  APPROVED: "已通过",
  "In-Review": "审核中",
  "in progress": "进行中",
  CLOSED: "已关闭",
};

const KINDS: ReadonlyArray<{ kind: StatusKind; statuses: readonly string[] }> = [
  { kind: "draft", statuses: ["draft"] },
  { kind: "pending", statuses: ["pending"] },
  { kind: "progress", statuses: ["in_progress"] },
  { kind: "none", statuses: ["approved"] },
  { kind: "success", statuses: ["approved_flag"] },
  { kind: "danger", statuses: ["rejected"] },
  { kind: "archived", statuses: ["archived"] },
  { kind: "neutral", statuses: ["custom_flag"] },
];

function KindsDemo() {
  return (
    <Demo title="语义类别" description="八种类别覆盖常见业务状态;none = 正常态,纯文字;内置表里的 approved / paid / active 等都是 none;未知键落到 neutral。success 徽标只在宿主明确写 tone: success 时出现。">
      <StateGrid columns={4}>
        {KINDS.map((entry) => (
          <Variant key={entry.kind} label={entry.kind}>
            <span className="flex flex-wrap items-center gap-2">
              {entry.statuses.map((status) => (
                <StatusBadge key={status} status={status} labels={LABELS} kindOf={() => entry.kind} />
              ))}
            </span>
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

const CASE_SAMPLES = ["APPROVED", "In-Review", "in progress", "CLOSED"] as const;

function CaseDemo() {
  return (
    <Demo title="键不区分大小写" description="后端枚举原样传入,按小写下划线归一后查表;文案仍按原始键取。">
      <div className="flex flex-col gap-2">
        {CASE_SAMPLES.map((status) => (
          <div key={status} className="flex min-w-0 flex-wrap items-center gap-3 text-body">
            <code className="min-w-0 break-all text-caption text-ink-soft">{status}</code>
            <span className="text-caption text-ink-faint">→ {statusKindOf(status)}</span>
            <StatusBadge status={status} labels={LABELS} />
          </div>
        ))}
      </div>
    </Demo>
  );
}

function CatalogDemo() {
  return (
    <Demo title="宿主目录" description="registerStatusCatalog 补充业务专有的状态键,后注册的优先。">
      <StateGrid columns={3}>
        <Variant label="awaiting_sign → pending">
          <StatusBadge status="awaiting_sign" labels={LABELS} />
        </Variant>
        <Variant label="partially_shipped → progress">
          <StatusBadge status="partially_shipped" labels={LABELS} />
        </Variant>
        <Variant label="on_hold → danger">
          <StatusBadge status="on_hold" labels={LABELS} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

// 推荐写法:业务状态 → 文案 + 色调在一处定义,页面只传 status。
const ORDER_STATUS = defineStatusMap({
  draft: { label: "草稿", tone: "muted" },
  wait_pay: { label: "待付款", tone: "warning" },
  shipping: { label: "配送中", tone: "progress" },
  paid: { label: "已付款", tone: "none" },
  voided: { label: "已作废", tone: "danger" },
});

const ORDER_SAMPLES = ["draft", "WAIT_PAY", "shipping", "paid", "voided"] as const;

function StatusMapDemo() {
  return (
    <Demo title="defineStatusMap" description="一处定义状态的文案与色调，页面只写 <StatusBadge status={…} map={ORDER_STATUS} />；progress 显示为「进行中」靛蓝，muted 为淡色，none（如「已付款」）是正常态，只显示淡色文字。">
      <div className="flex flex-col gap-2">
        {ORDER_SAMPLES.map((status) => (
          <div key={status} className="flex min-w-0 flex-wrap items-center gap-3 text-body">
            <code className="min-w-0 break-all text-caption text-ink-soft">{status}</code>
            <span className="text-caption text-ink-faint">→ {ORDER_STATUS.kindOf(status)}</span>
            <StatusBadge status={status} map={ORDER_STATUS} />
          </div>
        ))}
      </div>
    </Demo>
  );
}

function FallbackDemo() {
  return (
    <Demo title="缺省与覆盖">
      <StateGrid columns={2}>
        <Variant label="缺少文案时显示原始键">
          <StatusBadge status="queued" labels={LABELS} />
        </Variant>
        <Variant label="kindOf 覆盖单个徽章的类别">
          <StatusBadge status="custom_flag" labels={LABELS} kindOf={() => "danger"} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}

export default function StatusBadgePage() {
  return (
    <div data-gallery-page="status-badge" className="flex flex-col gap-8">
      <StatusMapDemo />
      <KindsDemo />
      <CaseDemo />
      <CatalogDemo />
      <FallbackDemo />
    </div>
  );
}
