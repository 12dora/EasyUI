"use client";

import {
  EnterpriseNotificationSettingsSurface,
  NotificationChannelPanel,
  useDingtalkChannel,
  type DingtalkChannelSettings,
  type NotificationChannelStatus,
  type NotificationGroupView,
  type NotificationPolicyChange,
  type NotificationSettingsAdapter,
  type NotificationSwitchChange,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CATALOG, CHANNEL_LABELS, delay, failAfter, minutesFromNow } from "./enterprise-fixtures";

/*
 * 通知设置(场景开关 + 平台托管 + 钉钉渠道)的内存假后端与两个演示块。
 */

const SALES: NotificationGroupView = {
  key: "sales",
  title: { zh: "销售", en: "Sales" },
  description: { zh: "合同与回款相关的通知。", en: "Contract and payment notifications." },
  managed: false,
  editable: true,
  scenes: [
    {
      key: "contract.approval",
      title: { zh: "合同审批", en: "Contract approval" },
      description: { zh: "有合同等待你审批时提醒。", en: "When a contract awaits your approval." },
      channels: { dingtalk: true, in_app: true },
    },
    {
      key: "payment.due",
      title: { zh: "回款到期", en: "Payment due" },
      description: { zh: "客户回款计划到期当天提醒。", en: "On the due date of a payment plan." },
      channels: { dingtalk: false, in_app: true },
    },
    {
      key: "report.weekly",
      title: { zh: "销售周报", en: "Weekly report" },
      description: { zh: "每周一生成上周销售周报。", en: "Every Monday for the previous week." },
      channels: { dingtalk: null, in_app: true },
    },
  ],
};

const MANAGER: NotificationGroupView = {
  key: "manager",
  title: { zh: "主管", en: "Manager" },
  description: { zh: "下属的审批与逾期情况。", en: "Approvals and overdue items of your reports." },
  managed: true,
  editable: false,
  scenes: [
    {
      key: "approval.overdue",
      title: { zh: "审批逾期", en: "Approval overdue" },
      description: { zh: "下属的审批超过 48 小时未处理时提醒。", en: "When an approval is pending for 48 hours." },
      channels: { dingtalk: true, in_app: true },
    },
  ],
};

const CHANNELS: NotificationChannelStatus[] = [
  { key: "dingtalk", available: true },
  { key: "in_app", available: true },
];

const DINGTALK: DingtalkChannelSettings = {
  baseUrl: "https://notify.example.com",
  appKey: "example-notify",
  baseUrlInherited: true,
  appKeyInherited: false,
  hasCredential: true,
  credentialSource: "settings",
  configured: true,
  updatedAt: minutesFromNow(-60 * 24 * 3),
};

function applySwitch(group: NotificationGroupView, change: NotificationSwitchChange): NotificationGroupView {
  return {
    ...group,
    scenes: group.scenes.map((scene) =>
      scene.key === change.scene ? { ...scene, channels: { ...scene.channels, [change.channel]: change.enabled } } : scene,
    ),
  };
}

function applyPolicy(group: NotificationGroupView, change: NotificationPolicyChange): NotificationGroupView {
  if ("managed" in change) return { ...group, managed: change.managed };
  return applySwitch(group, change);
}

export interface NotificationAdapterOptions {
  canManage?: boolean;
  failLoad?: boolean;
  failChannel?: boolean;
}

/** 「我的通知」与「平台配置」共用一份分组;托管分组在「我的通知」里只读。 */
export function createNotificationSettingsAdapter(options: NotificationAdapterOptions = {}): NotificationSettingsAdapter {
  let groups: NotificationGroupView[] = [SALES, MANAGER];
  let dingtalk = DINGTALK;
  const mine = () => groups.map((group) => ({ ...group, editable: !group.managed }));
  const update = (key: string, next: (group: NotificationGroupView) => NotificationGroupView) => {
    groups = groups.map((group) => (group.key === key ? next(group) : group));
    return groups.find((group) => group.key === key) ?? groups[0]!;
  };
  return {
    load: () => (options.failLoad ? failAfter("加载失败") : delay({ canManage: options.canManage ?? true, channels: CHANNELS, groups: mine() })),
    savePreference: (change) => delay({ ...update(change.group, (group) => applySwitch(group, change)), editable: true }),
    loadPolicy: () => delay({ channels: CHANNELS, groups: groups.map((group) => ({ ...group, editable: true })) }),
    savePolicy: (change) => delay({ ...update(change.group, (group) => applyPolicy(group, change)), editable: true }),
    loadDingtalkChannel: () => (options.failChannel ? failAfter("加载失败") : delay(dingtalk)),
    saveDingtalkChannel: (patch) => {
      dingtalk = {
        ...dingtalk,
        baseUrl: patch.baseUrl || dingtalk.baseUrl,
        baseUrlInherited: patch.baseUrl === undefined ? dingtalk.baseUrlInherited : patch.baseUrl === "",
        appKey: patch.appKey ?? dingtalk.appKey,
        hasCredential: patch.credential === undefined ? dingtalk.hasCredential : patch.credential !== "",
        updatedAt: new Date().toISOString(),
      };
      return delay(dingtalk);
    },
    testDingtalkChannel: () => delay({ ok: true, latencyMs: 120 }),
  };
}

export function NotificationSettingsDemo() {
  const [manager] = useState(() => createNotificationSettingsAdapter());
  const [member] = useState(() => createNotificationSettingsAdapter({ canManage: false }));
  const [failing] = useState(() => createNotificationSettingsAdapter({ failLoad: true }));
  return (
    <Demo title="通知设置" description="管理员可见「平台配置」与「通知渠道」页签;托管分组成员只读,破折号表示该渠道不支持。">
      <div className="flex flex-col gap-8">
        <Variant label="管理员">
          <EnterpriseNotificationSettingsSurface adapter={manager} labels={CATALOG.notificationSettings} locale="zh-CN" />
        </Variant>
        <StateGrid columns={2}>
          <Variant label="普通成员">
            <EnterpriseNotificationSettingsSurface adapter={member} labels={CATALOG.notificationSettings} locale="zh-CN" />
          </Variant>
          <Variant label="加载失败">
            <EnterpriseNotificationSettingsSurface adapter={failing} labels={CATALOG.notificationSettings} locale="zh-CN" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

function ChannelPanel({ adapter }: { adapter: NotificationSettingsAdapter }) {
  const controller = useDingtalkChannel({ adapter, labels: CHANNEL_LABELS, active: true });
  return <NotificationChannelPanel labels={CHANNEL_LABELS} controller={controller} retryLabel={CATALOG.common.retry} />;
}

export function ChannelPanelDemo() {
  const [ready] = useState(() => createNotificationSettingsAdapter());
  const [failing] = useState(() => createNotificationSettingsAdapter({ failChannel: true }));
  return (
    <Demo title="通知渠道" description="钉钉渠道配置:继承值作为占位、凭据只写不回显;可保存后测试连接。">
      <StateGrid columns={2}>
        <Variant label="已配置">
          <ChannelPanel adapter={ready} />
        </Variant>
        <Variant label="加载失败">
          <ChannelPanel adapter={failing} />
        </Variant>
      </StateGrid>
    </Demo>
  );
}
