import { defineStatusMap } from "@easy-enterprise/ui";
import type { ChartPoint } from "@easy-enterprise/ui/charts";
import type { EnterpriseNotification, EnterpriseUserSummary } from "@easy-enterprise/ui/enterprise";
import type { IconGlyph } from "@easy-enterprise/ui/icons";

/** 示例应用的固定数据时间:保证页面与截图的时间戳稳定可复现。 */
export const SHOWCASE_AS_OF = "2026-10-15T10:30:00+08:00";
export const SHOWCASE_NOW = new Date(SHOWCASE_AS_OF);

export const SHOWCASE_USER: EnterpriseUserSummary = {
  name: "王小明",
  identity: "管理员",
  permissionSummary: "12 项权限",
};

export interface ShowcaseNavItem {
  key: string;
  label: string;
  href: string;
  glyph: IconGlyph;
  badge?: number;
  badgeLabel?: string;
}

export const PRIMARY_NAV_ITEMS: readonly ShowcaseNavItem[] = [
  { key: "workbench", label: "工作台", href: "/workbench", glyph: "layoutGrid" },
  { key: "customers", label: "客户", href: "/customers", glyph: "folder" },
  { key: "contracts", label: "合同", href: "/contracts", glyph: "file" },
  { key: "orders", label: "订单", href: "/orders", glyph: "table" },
  { key: "approvals", label: "审批", href: "/approvals", glyph: "checkCircle", badge: 5, badgeLabel: "5 项待审批" },
];

export const MANAGE_NAV_ITEMS: readonly ShowcaseNavItem[] = [
  { key: "reports", label: "报表", href: "/reports", glyph: "trendingUp" },
  { key: "members", label: "成员", href: "/members", glyph: "list" },
  { key: "settings", label: "设置", href: "/settings", glyph: "key" },
];

export const SHOWCASE_NOTIFICATIONS: readonly EnterpriseNotification[] = [
  {
    id: "sn-1",
    title: "合同审批待处理",
    detail: "王小明提交的 HT-2026-108（示例科技）等待审批。",
    urgent: true,
    unread: true,
    href: "#/showcase",
    createdAt: "2026-10-15T10:20:00+08:00",
    createdAtLabel: "今天 10:20",
  },
  {
    id: "sn-2",
    title: "应收款逾期提醒",
    detail: "远航贸易 HT-2026-106 逾期应收 ¥180,000，请及时跟进。",
    unread: true,
    href: "#/showcase",
    createdAt: "2026-10-15T09:00:00+08:00",
    createdAtLabel: "今天 09:00",
  },
  {
    id: "sn-3",
    title: "月度汇总已生成",
    detail: "2026 年 9 月回款与履约统计报表已归档。",
    unread: false,
    readAt: "2026-10-14T16:00:00+08:00",
    createdAt: "2026-10-14T15:30:00+08:00",
    createdAtLabel: "昨天 15:30",
  },
];

/** 12 个月回款趋势(单位:元);2026-09 为 200 万,2026-10 为 224 万(+12.0%,与指标卡一致)。 */
export const MONTHLY_COLLECTIONS: readonly ChartPoint[] = [
  { label: "2025-11", value: 1_450_000 },
  { label: "2025-12", value: 1_780_000 },
  { label: "2026-01", value: 1_320_000 },
  { label: "2026-02", value: 1_260_000 },
  { label: "2026-03", value: 1_540_000 },
  { label: "2026-04", value: 1_680_000 },
  { label: "2026-05", value: 1_820_000 },
  { label: "2026-06", value: 1_960_000 },
  { label: "2026-07", value: 1_740_000 },
  { label: "2026-08", value: 1_880_000 },
  { label: "2026-09", value: 2_000_000 },
  { label: "2026-10", value: 2_240_000 },
];

/** 近 7 个月回款走势(万元),与月度回款图末 7 期一致。 */
export const COLLECTION_SPARKLINE: readonly number[] = [168, 182, 196, 174, 188, 200, 224];

export type ApprovalStatus = "pending" | "review" | "urgent";

export const APPROVAL_STATUS = defineStatusMap({
  pending: { label: "待审批", tone: "warning" },
  review: { label: "待复核", tone: "progress" },
  urgent: { label: "加急", tone: "danger" },
});

export interface PendingApproval {
  id: string;
  title: string;
  meta: string;
  status: ApprovalStatus;
}

export const PENDING_APPROVALS: readonly PendingApproval[] = [
  { id: "ap-1", title: "HT-2026-108 · 示例科技", meta: "王小明 · ¥420,000", status: "pending" },
  { id: "ap-2", title: "HT-2026-107 · 星河物流", meta: "李娜 · ¥360,000", status: "pending" },
  { id: "ap-3", title: "开票申请 · 远航贸易", meta: "张三 · ¥180,000", status: "review" },
  { id: "ap-4", title: "付款审批 · 宏达机电", meta: "李四 · ¥95,000", status: "urgent" },
  { id: "ap-5", title: "框架续签 · 青松医疗", meta: "王小明 · ¥280,000", status: "pending" },
];

export type ShowcaseContractStatus = "review" | "active" | "overdue" | "completed";

export const CONTRACT_STATUS = defineStatusMap({
  review: { label: "审批中", tone: "warning" },
  active: { label: "履约中", tone: "progress" },
  overdue: { label: "逾期", tone: "danger" },
  completed: { label: "已回款", tone: "none" },
});

export const CONTRACT_STATUS_OPTIONS: ReadonlyArray<{ value: ShowcaseContractStatus; label: string }> = [
  { value: "review", label: "审批中" },
  { value: "active", label: "履约中" },
  { value: "overdue", label: "逾期" },
  { value: "completed", label: "已回款" },
];

export interface ShowcaseContract {
  id: string;
  code: string;
  customer: string;
  owner: string;
  status: ShowcaseContractStatus;
  amount: number;
  signedAt: string;
}

/** 8 份最近合同:总额 ¥2,240,000(与本月回款一致),其中逾期 1 笔 ¥180,000(与逾期应收一致)。 */
export const RECENT_CONTRACTS: readonly ShowcaseContract[] = [
  { id: "sc-108", code: "HT-2026-108", customer: "示例科技", owner: "王小明", status: "review", amount: 420_000, signedAt: "2026-10-14" },
  { id: "sc-107", code: "HT-2026-107", customer: "星河物流", owner: "李娜", status: "review", amount: 360_000, signedAt: "2026-10-13" },
  { id: "sc-106", code: "HT-2026-106", customer: "远航贸易", owner: "张三", status: "overdue", amount: 180_000, signedAt: "2026-10-11" },
  { id: "sc-105", code: "HT-2026-105", customer: "青松医疗", owner: "王小明", status: "active", amount: 280_000, signedAt: "2026-10-10" },
  { id: "sc-104", code: "HT-2026-104", customer: "宏达机电", owner: "李四", status: "active", amount: 320_000, signedAt: "2026-10-08" },
  { id: "sc-103", code: "HT-2026-103", customer: "示例科技", owner: "李娜", status: "completed", amount: 240_000, signedAt: "2026-10-06" },
  { id: "sc-102", code: "HT-2026-102", customer: "星河物流", owner: "张三", status: "completed", amount: 160_000, signedAt: "2026-10-04" },
  { id: "sc-101", code: "HT-2026-101", customer: "远航贸易", owner: "李四", status: "completed", amount: 280_000, signedAt: "2026-10-02" },
];
