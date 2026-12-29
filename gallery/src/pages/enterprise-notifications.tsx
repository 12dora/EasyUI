"use client";

import {
  EnterpriseDeliveryStatusBadge,
  EnterpriseDeliveryStatusDetail,
  EnterpriseNotificationCenter,
  EnterpriseNotificationList,
  EnterpriseNotificationListSkeleton,
  RelativeTimestamp,
  type EnterpriseNotification,
  type EnterpriseNotificationListLabels,
} from "@easy-enterprise/ui/enterprise";
import { useState } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { CATALOG, DELIVERY_UNCONFIRMED, DELIVERY_VALUES, delay, minutesFromNow, NOTIFICATIONS, renderLink } from "./enterprise-fixtures";
import { ChannelPanelDemo, NotificationSettingsDemo } from "./enterprise-notifications-parts";

/*
 * 通知:收件箱(通知中心 / 通知列表)、通知设置与渠道、发送状态、相对时间。
 */

const LIST_LABELS: EnterpriseNotificationListLabels = {
  title: CATALOG.notifications.title,
  empty: CATALOG.notifications.empty,
  loadFailed: CATALOG.notifications.loadFailed,
  retry: CATALOG.common.retry,
  refresh: CATALOG.notifications.refresh,
  readAll: "全部已读",
  markRead: "标为已读",
};

const NOOP = () => undefined;

function NotificationCenterDemo() {
  const [items, setItems] = useState<readonly EnterpriseNotification[]>(NOTIFICATIONS);
  const [loading, setLoading] = useState(false);
  const labels = CATALOG.notifications;
  async function reload() {
    setLoading(true);
    await delay(null);
    setItems(NOTIFICATIONS);
    setLoading(false);
  }
  return (
    <Demo title="通知中心" description="可逐条忽略;「刷新」重新拉取。">
      <div className="flex flex-col gap-8">
        <EnterpriseNotificationCenter
          {...labels}
          items={items}
          loading={loading}
          error={false}
          locale="zh-CN"
          onReload={reload}
          onDismiss={(id) => setItems((current) => current.filter((item) => item.id !== id))}
        />
        <StateGrid columns={3}>
          <Variant label="加载中">
            <EnterpriseNotificationCenter {...labels} items={[]} loading error={false} onReload={NOOP} onDismiss={NOOP} />
          </Variant>
          <Variant label="出错">
            <EnterpriseNotificationCenter {...labels} items={[]} loading={false} error onReload={NOOP} onDismiss={NOOP} />
          </Variant>
          <Variant label="空">
            <EnterpriseNotificationCenter {...labels} items={[]} loading={false} error={false} onReload={NOOP} onDismiss={NOOP} />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

function markRead(item: EnterpriseNotification): EnterpriseNotification {
  return { ...item, unread: false, readAt: new Date().toISOString() };
}

function NotificationListDemo() {
  const [items, setItems] = useState<readonly EnterpriseNotification[]>(NOTIFICATIONS);
  const [loading, setLoading] = useState(false);
  async function refresh() {
    setLoading(true);
    await delay(null);
    setLoading(false);
  }
  return (
    <Demo title="通知列表" description="点击条目或「标为已读」更新已读状态;全部已读后按钮消失。">
      <div className="flex flex-col gap-8">
        <EnterpriseNotificationList
          labels={LIST_LABELS}
          items={items}
          loading={loading}
          error={false}
          locale="zh-CN"
          renderLink={renderLink}
          onRefresh={refresh}
          onRead={(id) => setItems((current) => current.map((item) => (item.id === id ? markRead(item) : item)))}
          onReadAll={() => setItems((current) => current.map(markRead))}
        />
        <StateGrid columns={3}>
          <Variant label="加载中">
            <EnterpriseNotificationList labels={LIST_LABELS} items={[]} loading error={false} onRefresh={NOOP} onRead={NOOP} testId="notification-list-loading" />
          </Variant>
          <Variant label="出错">
            <EnterpriseNotificationList labels={LIST_LABELS} items={[]} loading={false} error onRefresh={NOOP} onRead={NOOP} testId="notification-list-error" />
          </Variant>
          <Variant label="空">
            <EnterpriseNotificationList labels={LIST_LABELS} items={[]} loading={false} error={false} onRefresh={NOOP} onRead={NOOP} testId="notification-list-empty" />
          </Variant>
        </StateGrid>
        <Variant label="分页(loadMore,加载失败)">
          <EnterpriseNotificationList labels={LIST_LABELS} items={NOTIFICATIONS} loading={false} error={false} locale="zh-CN" renderLink={renderLink} onRefresh={NOOP} onRead={NOOP} loadMore={{ hasMore: true, failed: true, onLoadMore: NOOP }} testId="notification-list-paged" />
        </Variant>
        <Variant label="骨架(单独使用,5 行)">
          <EnterpriseNotificationListSkeleton rows={5} />
        </Variant>
      </div>
    </Demo>
  );
}

function DeliveryDemo() {
  return (
    <Demo title="发送状态" description="徽标标出六种状态;详情解释状态含义,「已送达」不代表已读。">
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap gap-2">
          {DELIVERY_VALUES.map((value) => (
            <EnterpriseDeliveryStatusBadge key={value.status} status={value.status} labels={CATALOG.delivery} testId={`delivery-badge-${value.status}`} />
          ))}
        </div>
        <StateGrid columns={3}>
          {DELIVERY_VALUES.map((value) => (
            <Variant key={value.status} label={CATALOG.delivery.statusLabels[value.status]}>
              <EnterpriseDeliveryStatusDetail value={value} labels={CATALOG.delivery} locale="zh-CN" timeZone="Asia/Shanghai" testId={`delivery-detail-${value.status}`} />
            </Variant>
          ))}
          <Variant label="已发送 · 超过 24 小时无回执">
            <EnterpriseDeliveryStatusDetail value={DELIVERY_UNCONFIRMED} labels={CATALOG.delivery} locale="zh-CN" timeZone="Asia/Shanghai" testId="delivery-detail-unconfirmed" />
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

interface TimeSample {
  label: string;
  value: string | null;
  absolute?: string;
  locale?: string;
}

/** 打开页面时才取「现在」,避免模块加载后停留太久「刚刚」变成几分钟前。 */
const timeSamples = (): readonly TimeSample[] => [
  { label: "刚刚", value: minutesFromNow(0), absolute: "今天 10:30" },
  { label: "分钟", value: minutesFromNow(-7), absolute: "今天 10:23" },
  { label: "小时", value: minutesFromNow(-180), absolute: "今天 07:30" },
  { label: "天", value: minutesFromNow(-60 * 24 * 3), absolute: "10 月 14 日 10:30" },
  { label: "英文", value: minutesFromNow(-45), absolute: "Today 09:45", locale: "en" },
  { label: "无时间,只有绝对值", value: null, absolute: "10 月 1 日" },
];

function RelativeTimestampDemo() {
  const [samples] = useState(timeSamples);
  return (
    <Demo title="相对时间" description="屏幕上显示相对时间,悬停显示绝对时间;两者都没有时不渲染。">
      <StateGrid columns={3}>
        {samples.map((time) => (
          <Variant key={time.label} label={time.label}>
            <RelativeTimestamp value={time.value} absoluteLabel={time.absolute} locale={time.locale ?? "zh-CN"} className="text-body text-ink-soft" />
          </Variant>
        ))}
      </StateGrid>
    </Demo>
  );
}

export default function EnterpriseNotificationsPage() {
  return (
    <div data-gallery-page="enterprise-notifications" className="flex flex-col gap-8">
      <NotificationCenterDemo />
      <NotificationListDemo />
      <NotificationSettingsDemo />
      <ChannelPanelDemo />
      <DeliveryDemo />
      <RelativeTimestampDemo />
    </div>
  );
}
