"use client";

/**
 * 「设置 → 通知」共享面。
 *
 * 页面结构:自己的 `PageHeader`(**本页唯一的 H1**)→(有管理权限时)一张贴边卡片,卡片顶部一条
 * 页签「我的通知 / 平台配置 /(adapter 实现了渠道方法时)通知渠道」:规则页签下是渠道未配置时的一行说明
 * → 一个个分组;通知渠道下是钉钉渠道配置(`NotificationChannelPanel`)。没有管理权限时没有页签,
 * 整页就是「我的通知」的内容。
 *
 * 数据与保存全在 `useNotificationSettings` 里,本文件只负责画:两个页签共用同一套卡片,
 * 差别只有「托管开关能不能点」与「托管中的分组要不要置灰」两件事,所以不做两套 markup。
 *
 * 文案按本包惯例从 props 注入(`NotificationSettingsLabels`,`createEnterpriseLabelCatalog`
 * 的 `notificationSettings` 里有 zh / en 两份)。宿主接线见 `docs/enterprise.md` §9。
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "../primitives/button";
import { Card } from "../primitives/card-root";
import { EmptyState } from "../primitives/empty-state";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { TabSwitch, TabSwitchPanel } from "../primitives/tab-switch";
import { TabList, tabTriggerId, type TabDefinition } from "../primitives/tabs";
import { NotificationChannelPanel } from "./notification-channel-panel";
import { NotificationGroupCard } from "./notification-settings-group-card";
import type { NotificationSettingsAdapter, NotificationSettingsLabels } from "./notification-settings-types";
import { EnterpriseSettingsBody } from "./settings-body";
import { EnterpriseSettingsFormSkeleton } from "./surface-helpers";
import { supportsNotificationChannels, useDingtalkChannel } from "./use-dingtalk-channel";
import {
  useNotificationSettings,
  type NotificationSettingsController,
  type NotificationSettingsTab,
} from "./use-notification-settings";

export type {
  DingtalkChannelSettings,
  DingtalkChannelSettingsUpdate,
  DingtalkCredentialSource,
  LocalizedText,
  NotificationChannelSettingsLabels,
  NotificationChannelTestResult,
  NotificationChannel,
  NotificationChannelStatus,
  NotificationGroupView,
  NotificationPolicyChange,
  NotificationPolicyView,
  NotificationSceneView,
  NotificationSettingsAdapter,
  NotificationSettingsLabels,
  NotificationSettingsView,
  NotificationSwitchChange,
} from "./notification-settings-types";

export interface EnterpriseNotificationSettingsSurfaceProps {
  adapter: NotificationSettingsAdapter;
  labels: NotificationSettingsLabels;
  /** `"zh-CN"` / `"en"`:`en` 开头取 `LocalizedText.en`,其余取 `.zh`。 */
  locale: string;
  /** 缺省 `notification-settings-surface`;子部件见 docs/enterprise.md §9(均为 `${testId}-<part>`)。 */
  testId?: string;
}

/** 规则(我的通知 / 平台配置)与渠道配置两类内容;「通知渠道」页签激活时为 `channels`。 */
export type NotificationSettingsSection = "rules" | "channels";

const SECTION_TABS_ID = "notification-settings-sections";

export function EnterpriseNotificationSettingsSurface({
  adapter,
  labels,
  locale,
  testId = "notification-settings-surface",
}: EnterpriseNotificationSettingsSurfaceProps) {
  const controller = useNotificationSettings(adapter, labels);
  const channelLabels = labels.channel;
  const channelsEnabled = controller.canManage && Boolean(channelLabels) && supportsNotificationChannels(adapter);
  const sections = useNotificationSections(controller);
  const channel = useDingtalkChannel({
    adapter,
    labels: channelLabels,
    active: channelsEnabled && sections.section === "channels",
    onSaved: sections.markRulesStale,
  });
  const rules = (
    <NotificationRules
      controller={controller}
      labels={labels}
      locale={locale}
      testId={testId}
      onConfigureChannel={channelsEnabled ? sections.openChannels : undefined}
    />
  );
  const activeTab: NotificationSurfaceTab = sections.section === "channels" ? "channels" : controller.tab;
  const selectTab = (key: NotificationSurfaceTab) => {
    if (key === "channels") return sections.select("channels");
    sections.select("rules");
    if (key !== controller.tab) controller.selectTab(key);
  };
  const order = channelsEnabled ? SURFACE_TAB_ORDER : RULE_TAB_ORDER;
  return (
    <div data-test-id={testId} data-enterprise-surface="notification-settings">
      <PageHeader spaced title={labels.title} subtitle={labels.description} />
      <EnterpriseSettingsBody>
        {controller.canManage ? (
          <Card flush testId={`${testId}-card`}>
            <TabList
              idBase={SECTION_TABS_ID}
              aria-label={labels.title}
              tabs={surfaceTabs(order, labels, testId)}
              activeKey={activeTab}
              onSelect={(key) => selectTab(key as NotificationSurfaceTab)}
              inset
              testId={`${testId}-tabs`}
            />
            {/* 不常驻(keepMounted={false}):切回规则页签时按需重读,渠道面板的取数只在激活时进行。 */}
            <TabSwitch idBase={SECTION_TABS_ID} activeKey={activeTab} order={order}>
              {order.map((tab) => (
                <TabSwitchPanel key={tab} tab={tab} keepMounted={false} inset="x">
                  {tab === "channels" && channelLabels ? (
                    <NotificationChannelPanel labels={channelLabels} controller={channel} retryLabel={labels.retry} testId={`${testId}-dingtalk`} />
                  ) : (
                    rules
                  )}
                </TabSwitchPanel>
              ))}
            </TabSwitch>
          </Card>
        ) : (
          rules
        )}
      </EnterpriseSettingsBody>
    </div>
  );
}

/**
 * 页签条的状态。两件额外的事:
 *
 * - 渠道保存成功后,「通知规则」那边「钉钉未配置」的提示可能已经不成立了 —— 切回去时重读一次
 *   (只在真的保存过之后,平常切页签不多发请求)。
 * - 从提示里的「前往配置」跳过来时,把焦点落到「通知渠道」页签上:点击的那个按钮随面板
 *   一起卸载了,焦点不能掉回 `<body>`。
 */
function useNotificationSections(controller: NotificationSettingsController) {
  const [section, setSection] = useState<NotificationSettingsSection>("rules");
  const rulesStale = useRef(false);
  const focusChannels = useRef(false);
  const { reload } = controller;

  useEffect(() => {
    if (section !== "channels" || !focusChannels.current) return;
    focusChannels.current = false;
    document.getElementById(tabTriggerId(SECTION_TABS_ID, "channels"))?.focus();
  }, [section]);

  const select = useCallback(
    (next: NotificationSettingsSection) => {
      setSection(next);
      if (next === "rules" && rulesStale.current) {
        rulesStale.current = false;
        reload();
      }
    },
    [reload],
  );

  const openChannels = useCallback(() => {
    focusChannels.current = true;
    setSection("channels");
  }, []);

  const markRulesStale = useCallback(() => {
    rulesStale.current = true;
  }, []);

  return { section, select, openChannels, markRulesStale };
}

/** 卡片顶部页签:「我的通知 / 平台配置」切规则视图,「通知渠道」切到渠道配置。 */
type NotificationSurfaceTab = NotificationSettingsTab | "channels";

const RULE_TAB_ORDER: readonly NotificationSurfaceTab[] = ["mine", "policy"];
const SURFACE_TAB_ORDER: readonly NotificationSurfaceTab[] = [...RULE_TAB_ORDER, "channels"];

function surfaceTabs(order: readonly NotificationSurfaceTab[], labels: NotificationSettingsLabels, testId: string): TabDefinition[] {
  return order.map((key) => ({
    key,
    label: key === "channels" ? labels.channel?.sections.channels : labels.tabs[key],
    dataAttributes: { "data-test-id": `${testId}-tab-${key}`, "data-notification-tab": key },
  }));
}

/** 规则视图(我的通知 / 平台配置共用):说明与提示 → 加载失败 → 分组。 */
function NotificationRules({
  controller,
  labels,
  locale,
  testId,
  onConfigureChannel,
}: {
  controller: NotificationSettingsController;
  labels: NotificationSettingsLabels;
  locale: string;
  testId: string;
  onConfigureChannel?: () => void;
}) {
  const policyMode = controller.tab === "policy";
  const header = renderIntro({ controller, labels, policyMode, onConfigureChannel, testId });
  return (
    <div className="ui-stack">
      {header}
      {controller.loadFailed ? (
        <InlineNotice
          tone="error"
          message={labels.loadFailed}
          testId={`${testId}-load-failed`}
          action={
            <Button variant="outline" size="sm" onClick={controller.reload} testId={`${testId}-retry`}>
              {labels.retry}
            </Button>
          }
        />
      ) : null}
      <NotificationSettingsBody controller={controller} labels={labels} locale={locale} policyMode={policyMode} testId={testId} />
    </div>
  );
}

/**
 * 分组上方的那一块:「平台配置」的说明、渠道未配置的提示。
 *
 * 两样都可能不存在;全都没有时整块返回 `null`,而不是留一个空 `<div>` —— `ui-stack` 是
 * 「相邻兄弟之间加间距」,一个空容器照样会把卡片往下推出一截白。
 */
function renderIntro({
  controller,
  labels,
  policyMode,
  onConfigureChannel,
  testId,
}: {
  controller: NotificationSettingsController;
  labels: NotificationSettingsLabels;
  policyMode: boolean;
  onConfigureChannel: (() => void) | undefined;
  testId: string;
}): ReactNode {
  const dingtalkOff = controller.view?.channels.some((channel) => channel.key === "dingtalk" && !channel.available);
  const policyNote = controller.canManage && policyMode;
  if (!policyNote && !dingtalkOff) return null;
  return (
    <div className="ui-stack-sm">
      {policyNote ? (
        <p className="text-body text-ink-soft" data-test-id={`${testId}-policy-description`}>
          {labels.policyDescription}
        </p>
      ) : null}
      {/* 渠道级的提示只印一条,挂在页头下方:它对每一张卡片都成立,逐卡重复只是噪声。 */}
      {dingtalkOff ? renderChannelNotice(controller.canManage, labels, onConfigureChannel, testId) : null}
    </div>
  );
}

/**
 * 「钉钉未配置」那一条提示:能去配的管理员多一个「前往配置」;没有管理权限的人看到的是
 * 「请联系管理员」版本。管理员但宿主没接渠道方法时,仍是原来那句。
 */
function renderChannelNotice(
  canManage: boolean,
  labels: NotificationSettingsLabels,
  onConfigureChannel: (() => void) | undefined,
  testId: string,
): ReactNode {
  const channel = labels.channel;
  const message = !canManage && channel ? channel.unavailableMember : labels.dingtalkUnavailable;
  const action =
    onConfigureChannel && channel ? (
      <Button variant="outline" size="sm" onClick={onConfigureChannel} testId={`${testId}-channel-configure`}>
        {channel.configure}
      </Button>
    ) : undefined;
  return <InlineNotice tone="warning" message={message} action={action} testId={`${testId}-channel-unavailable`} />;
}

/** 骨架屏 / 空状态 / 卡片列表。加载失败的提示由上面那条 `InlineNotice` 负责。 */
function NotificationSettingsBody({
  controller,
  labels,
  locale,
  policyMode,
  testId,
}: {
  controller: NotificationSettingsController;
  labels: NotificationSettingsLabels;
  locale: string;
  policyMode: boolean;
  testId: string;
}) {
  if (controller.loading) return <EnterpriseSettingsFormSkeleton testId={`${testId}-skeleton`} rows={2} />;
  const view = controller.view;
  if (!view) return null;
  if (view.groups.length === 0) {
    return <EmptyState title={labels.empty} testId={`${testId}-empty`} />;
  }
  return (
    <div className="ui-stack-lg" data-test-id={`${testId}-groups`}>
      {view.groups.map((group) => (
        <NotificationGroupCard
          key={group.key}
          group={group}
          labels={labels}
          locale={locale}
          policyMode={policyMode}
          controller={controller}
          testId={`${testId}-group-${group.key}`}
        />
      ))}
    </div>
  );
}
