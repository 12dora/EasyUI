import type { ReactNode } from "react";

import {
  createEnterpriseLabelCatalog,
  type EnterpriseDeliveryStatusValue,
  type EnterpriseIntegrationCard,
  type EnterpriseLinkRenderer,
  type EnterpriseLocaleOption,
  type EnterpriseNotification,
  type EnterprisePermissionOnboardingIdentity,
  type EnterpriseUserSummary,
} from "@easy-enterprise/ui/enterprise";

/*
 * 「企业设置」各陈列页共用的夹具:文案目录、假链接、示例数据与延时工具。
 * 文案一律取自库自带的 `createEnterpriseLabelCatalog`,与宿主接线方式一致;
 * 适配器(假后端)在 enterprise-adapters.ts。
 */

export const CATALOG = createEnterpriseLabelCatalog("zh-CN", {
  appName: "企业管理平台",
  appDescription: "合同、客户与审批的统一工作台。",
  footerText: "企业管理平台 · 内部使用",
});

/** 目录里少数分组是可选字段(手工拼文案的宿主可以不给);陈列站要求它们必须存在。 */
export function required<T>(value: T | undefined, name: string): T {
  if (value === undefined) throw new Error(`文案目录缺少 ${name}`);
  return value;
}

export const DIRECTORY_LABELS = required(CATALOG.access.directory, "access.directory");
export const CHANNEL_LABELS = required(CATALOG.notificationSettings.channel, "notificationSettings.channel");

/** 假后端的统一延时:约 300ms,足够看清加载态。 */
export const FAKE_LATENCY_MS = 300;

export function delay<T>(value: T, ms: number = FAKE_LATENCY_MS): Promise<T> {
  return new Promise((resolve) => window.setTimeout(() => resolve(value), ms));
}

export function failAfter(message: string, ms: number = FAKE_LATENCY_MS): Promise<never> {
  return new Promise((_, reject) => window.setTimeout(() => reject(new Error(message)), ms));
}

/** 相对现在的 ISO 时间;负数 = 过去。 */
export function minutesFromNow(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString();
}

/**
 * 陈列站是 hash 路由,真跳转会离开当前页;所有链接都拦下默认行为,只保留宿主回调。
 */
export const renderLink: EnterpriseLinkRenderer = ({ href, className, testId, role, onClick, children }) => (
  <a
    href={href}
    className={className}
    data-test-id={testId}
    role={role}
    onClick={(event) => {
      event.preventDefault();
      onClick?.(event);
    }}
  >
    {children}
  </a>
);

export function renderBrandLink({ href, className, children, testId }: { href: string; className: string; children: ReactNode; testId?: string }) {
  return renderLink({ href, className, testId, children });
}

export const LOCALE_OPTIONS: readonly EnterpriseLocaleOption[] = [
  { code: "zh-CN", label: "简体中文" },
  { code: "en", label: "English" },
];

export const USER: EnterpriseUserSummary = {
  name: "王小明",
  identity: "管理员",
  permissionSummary: CATALOG.common.permissionCount(12),
};

export const IDENTITY: EnterprisePermissionOnboardingIdentity = {
  displayName: "王小明",
  secondaryLabel: "wangxm · 华东销售部",
};

export const LONG_IDENTITY: EnterprisePermissionOnboardingIdentity = {
  displayName: "欧阳晓明（华东区域销售运营与渠道管理中心）",
  secondaryLabel: "ouyang.xiaoming.east-region-operations",
};

export const NOTIFICATIONS: readonly EnterpriseNotification[] = [
  { id: "n1", title: "合同审批待处理", detail: "张三提交的「华东年度框架合同」等待你审批。", urgent: true, unread: true, href: "#/notifications/n1", createdAt: minutesFromNow(-3), createdAtLabel: "今天 10:27" },
  { id: "n2", title: "回款提醒", detail: "客户回款计划今日到期，应收 12.8 万元。", unread: true, href: "#/notifications/n2", createdAt: minutesFromNow(-95), createdAtLabel: "今天 08:55" },
  { id: "n3", title: "周报已生成", detail: "第 41 周销售周报已生成。", unread: false, readAt: minutesFromNow(-60), createdAt: minutesFromNow(-60 * 26), createdAtLabel: "昨天 08:30" },
  { id: "n4", title: "系统维护通知", detail: "本周六 22:00–23:00 进行例行维护，期间暂停登录。维护完成后自动恢复，无需任何操作。", unread: false, readAt: minutesFromNow(-3000), createdAt: minutesFromNow(-60 * 24 * 6), createdAtLabel: "10 月 11 日 09:00" },
];

export const INTEGRATIONS: readonly EnterpriseIntegrationCard[] = [
  { id: "database", name: CATALOG.upstream.dependencyNames.database, description: CATALOG.upstream.summaries.healthy, status: "healthy", statusLabel: CATALOG.upstream.status.healthy, lastChecked: "10:30" },
  { id: "easyauth", name: CATALOG.upstream.dependencyNames.easyauth, description: CATALOG.upstream.summaries.healthy, status: "healthy", statusLabel: CATALOG.upstream.status.healthy, lastChecked: "10:30" },
  { id: "authentik", name: CATALOG.upstream.dependencyNames.authentik, description: CATALOG.upstream.summaries.warning, status: "degraded", statusLabel: CATALOG.upstream.status.warning, lastChecked: "10:29" },
  { id: "dingtalk_notify", name: CATALOG.upstream.dependencyNames.dingtalk_notify, description: CATALOG.upstream.summaries.unhealthy, status: "offline", statusLabel: CATALOG.upstream.status.unhealthy, lastChecked: "10:28" },
  { id: "scheduler", name: CATALOG.upstream.dependencyNames.scheduler, description: CATALOG.upstream.summaries.notConfigured ?? CATALOG.upstream.summaries.unknown, status: "not-configured", statusLabel: CATALOG.upstream.status.unknown },
];

export const DELIVERY_VALUES: readonly EnterpriseDeliveryStatusValue[] = [
  { status: "queued" },
  { status: "accepted", acceptedAt: minutesFromNow(-2), recipientCount: 3 },
  { status: "sent", acceptedAt: minutesFromNow(-12), sentAt: minutesFromNow(-11), providerMessageId: "msg-20261017-0042", recipientCount: 3 },
  { status: "delivered", acceptedAt: minutesFromNow(-40), sentAt: minutesFromNow(-39), deliveredAt: minutesFromNow(-38), lastReconciledAt: minutesFromNow(-5), providerMessageId: "msg-20261017-0031", recipientCount: 12 },
  { status: "failed", acceptedAt: minutesFromNow(-8), lastError: "钉钉返回 40014:access_token 无效", recipientCount: 1 },
  { status: "superseded", acceptedAt: minutesFromNow(-120), recipientCount: 2 },
];

/** 发送超过 24 小时仍无投递回执:详情会多出一条提醒。 */
export const DELIVERY_UNCONFIRMED: EnterpriseDeliveryStatusValue = {
  status: "sent",
  acceptedAt: minutesFromNow(-60 * 30),
  sentAt: minutesFromNow(-60 * 30),
  providerMessageId: "msg-20261016-0007",
  recipientCount: 5,
};

/** 演示用 Logo:内联 SVG,不依赖任何外部资源。 */
export const DEMO_LOGO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1d4ed8"/><path d="M9 10h14v3H12.5v2.5H21v3h-8.5V22H23v3H9z" fill="#fff"/></svg>',
  );

/**
 * 外壳类组件(AppShell / PublicShell)按视口高度(h-dvh)排版;陈列时把它们关进定高框里。
 * `[&>div]:h-full` 让组件根节点改为撑满框高。
 */
export function ShellFrame({ children, height = "h-[560px]" }: { children: ReactNode; height?: "h-[560px]" | "h-[420px]" }) {
  return (
    <div className={`${height} overflow-hidden rounded-md border border-hairline [&>div]:h-full`} data-part="gallery-shell-frame">
      {children}
    </div>
  );
}
