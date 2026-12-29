"use client";

import type { ReactNode } from "react";
import { StatusBadge, type StatusKind } from "../primitives/status-badge";
import { Button } from "../primitives/button";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { CardBody } from "../primitives/card-body";
import { Card } from "../primitives/card-root";
import { Section } from "../primitives/section";
import { UrlText } from "../primitives/url-text";
import { TabList, TabPanel, type TabDefinition } from "../primitives/tabs";
import type { EnterpriseIntegrationCard, IntegrationStatus } from "./models";
import { SettingsGroup } from "../templates/settings-group";
import { EnterpriseSettingsBody, EnterpriseSettingsMeasure } from "./settings-body";
import { EnterpriseDependencyCard } from "./shared-settings";

export interface SecuritySettingsLabels {
  title: string;
  description: string;
  passwordTitle: string;
  passwordDescription: string;
  changePassword: string;
  twoFactorTitle: string;
  twoFactorDescription: string;
  enabled: string;
  disabled: string;
  enableTwoFactor: string;
  disableTwoFactor: string;
  passkeysTitle: string;
  passkeysDescription: string;
  managePasskeys: string;
}

interface EnterpriseSecurityWorkspaceProps {
  labels: Pick<SecuritySettingsLabels, "title" | "description" | "passwordTitle" | "passwordDescription" | "twoFactorTitle" | "twoFactorDescription">;
  password?: ReactNode;
  twoFactor?: ReactNode;
  footer?: ReactNode;
  /** Hosts that paint the route heading themselves pass `false`. */
  showHeader?: boolean;
  /** 缺省 `enterprise-security-settings`;卡片为 `${testId}-password-card(-title)` / `${testId}-two-factor-card` / `${testId}-two-factor-title`。 */
  testId?: string;
}

/**
 * Complete security-settings page shared by every host.
 *
 * Hosts inject credential operations because their API/session rules differ, while
 * this component remains the sole owner of the page header and password/second-
 * factor section hierarchy.
 */
export function EnterpriseSecurityWorkspace({ labels, password, twoFactor, footer, showHeader = true, testId = "enterprise-security-settings" }: EnterpriseSecurityWorkspaceProps) {
  if (!password && !twoFactor && !footer) return null;
  return (
    <section data-test-id={testId} data-enterprise-surface="security-settings">
      {showHeader ? <PageHeader spaced title={labels.title} subtitle={labels.description} /> : null}
      {/* 账号安全 = 设置分组:左 1/3 标题 + 说明,右 2/3 一张 Card(只包控件)。 */}
      <EnterpriseSettingsBody>
        <div className="flex flex-col gap-6">
          {password ? (
            <SettingsGroup title={labels.passwordTitle} description={labels.passwordDescription} titleTestId={`${testId}-password-card-title`}>
              <Card testId={`${testId}-password-card`}>
                <CardBody>
                  <EnterpriseSettingsMeasure>{password}</EnterpriseSettingsMeasure>
                </CardBody>
              </Card>
            </SettingsGroup>
          ) : null}
          {twoFactor ? (
            <SettingsGroup title={labels.twoFactorTitle} description={labels.twoFactorDescription} titleTestId={`${testId}-two-factor-title`}>
              <Card testId={`${testId}-two-factor-card`}>
                <CardBody>
                  <EnterpriseSettingsMeasure>{twoFactor}</EnterpriseSettingsMeasure>
                </CardBody>
              </Card>
            </SettingsGroup>
          ) : null}
          {footer}
        </div>
      </EnterpriseSettingsBody>
    </section>
  );
}

export interface LoginPermissionsLabels { title: string; description: string; loginTab: string; permissionsTab: string; authentikTitle: string; authentikDescription: string; easyAuthTitle: string; easyAuthDescription: string; configured: string; notConfigured: string; endpoint: string; lastChecked: string;
  /** Accessible name of the tab strip. Hosts that override `title` with a card
   *  heading (e.g. "Integration status") must keep this describing the tabs. */
  tabsAriaLabel?: string; }

/** 登录与权限 tab 条与面板共用的 id 前缀。 */
const LOGIN_PERMISSIONS_TABS_ID = "login-permissions";

/**
 * 登录 / 权限两个视图:页签在贴边卡片顶部(`TabList inset`),选中视图的内容在同一张卡片的 `TabPanel` 里。
 * 测试标识:根 `testId`(缺省 `login-permissions-page`),卡片 `${testId}-card`,页签 `${testId}-tab-login|permissions`。
 */
export function EnterpriseLoginPermissions({ labels, activeTab, onTabChange, authentik, easyAuth, children, visibleTabs = ["login", "permissions"], showHeader = true, headerTabs, testId = "login-permissions-page" }: { labels: LoginPermissionsLabels; activeTab: "login" | "permissions"; onTabChange: (tab: "login" | "permissions") => void; authentik: EnterpriseIntegrationCard; easyAuth: EnterpriseIntegrationCard; children?: ReactNode; visibleTabs?: readonly ("login" | "permissions")[]; showHeader?: boolean; /** 宿主分区页签条,进页头 `tabs`(见 EnterpriseAccessSettingsSurface)。 */ headerTabs?: ReactNode; testId?: string }) {
  const card = activeTab === "login" ? authentik : easyAuth;
  const tabs: TabDefinition[] = visibleTabs.map((tab) => ({
    key: tab,
    label: tab === "login" ? labels.loginTab : labels.permissionsTab,
    testId: `${testId}-tab-${tab}`,
  }));
  return (
    <section data-test-id={testId}>
      {showHeader ? <PageHeader spaced title={labels.title} subtitle={labels.description} tabs={headerTabs} /> : null}
      <EnterpriseSettingsBody>
        <Card flush testId={`${testId}-card`}>
          <TabList idBase={LOGIN_PERMISSIONS_TABS_ID} aria-label={labels.tabsAriaLabel ?? labels.title} tabs={tabs} activeKey={activeTab} onSelect={(key) => onTabChange(key as "login" | "permissions")} inset />
          <TabPanel idBase={LOGIN_PERMISSIONS_TABS_ID} activeKey={activeTab} inset="x">
            <EnterpriseSettingsMeasure>{children ?? <IntegrationCardView card={card} labels={labels} />}</EnterpriseSettingsMeasure>
          </TabPanel>
        </Card>
      </EnterpriseSettingsBody>
    </section>
  );
}

export interface UpstreamHealthLabels { title: string; description: string; refresh: string; empty: string; lastChecked: string; endpoint: string; }

export function EnterpriseUpstreamHealth({ labels, integrations, loading, error, onRefresh, canRefresh = true, testId = "upstream-health-page", feedbackMode = "inline", refreshVariant = "outline", headerTabs }: { labels: UpstreamHealthLabels; integrations: readonly EnterpriseIntegrationCard[]; loading?: boolean; error?: string | null; onRefresh: () => void | Promise<void>; canRefresh?: boolean; /** 子部件:刷新 `${testId}-refresh`、卡片区 `${testId}-cards`、单卡 `${testId}-card-<id>`。 */ testId?: string; /** Default `inline` keeps main-app InlineNotice error path; `toast` keeps a neutral shell + always-present Refresh. */ feedbackMode?: "inline" | "toast"; /** Host-chosen emphasis for the header Refresh action. */ refreshVariant?: "primary" | "secondary" | "outline"; /** 宿主分区页签条,进页头 `tabs`(见 EnterpriseUpstreamHealthController)。 */ headerTabs?: ReactNode }) {
  const toastMode = feedbackMode === "toast";
  // Toast mode never mounts a failure-only retry branch; header Refresh is the recovery entry.
  // Default/inline still paints InlineNotice under the header.
  return (
    <section data-test-id={testId}>
      <PageHeader spaced
        title={labels.title}
        subtitle={labels.description}
        tabs={headerTabs}
        actions={
          canRefresh ? (
            <Button variant={refreshVariant} size="sm" busy={loading} onClick={() => void onRefresh()} testId={`${testId}-refresh`}>
              {labels.refresh}
            </Button>
          ) : null
        }
      />
      <EnterpriseSettingsBody>
        {error && !toastMode ? <InlineNotice tone="error" className="mb-4" message={error} /> : null}
        <UpstreamHealthGrid labels={labels} integrations={integrations} error={error} toastMode={toastMode} testId={testId} />
      </EnterpriseSettingsBody>
    </section>
  );
}

/** 上游健康卡片网格;空列表时 toast 模式下失败只留中性占位「—」。 */
function UpstreamHealthGrid({ labels, integrations, error, toastMode, testId }: { labels: UpstreamHealthLabels; integrations: readonly EnterpriseIntegrationCard[]; error?: string | null; toastMode: boolean; testId: string }) {
  return (
    <div className="grid min-h-30 gap-3 ws-lg:grid-cols-2" data-test-id={`${testId}-cards`}>
      {integrations.length
        ? integrations.map((card) => (
            <EnterpriseDependencyCard
              key={card.id}
              name={card.name}
              statusLabel={card.statusLabel}
              statusTone={statusTone(card.status)}
              statusValue={card.status}
              checkedLabel={upstreamCheckedLabel(card.lastChecked, labels.lastChecked)}
              summary={card.description}
              testId={`${testId}-card-${card.id}`}
            />
          ))
        : (
          <div className="rounded-[var(--radius-surface,0.5rem)] border border-dashed border-hairline p-8 text-center text-body text-ink-faint">
            {toastMode && error ? "—" : labels.empty}
          </div>
        )}
    </div>
  );
}

/** 「上次检查: 时间」;没有检查时间时只显示标签本身。 */
function upstreamCheckedLabel(lastChecked: string | undefined | null, label: string): string {
  if (!lastChecked) return label;
  return label ? `${label}: ${lastChecked}` : lastChecked;
}

function IntegrationCardView({ card, labels }: { card: EnterpriseIntegrationCard; labels: Pick<LoginPermissionsLabels, "lastChecked" | "endpoint"> }) { return <Section flush title={card.name} description={card.description} badge={<StatusBadge status={card.status} labels={{ [card.status]: card.statusLabel }} kindOf={integrationStatusKind} />}><dl className="space-y-2 text-caption">{card.endpoint ? <Detail label={labels.endpoint} value={<UrlText value={card.endpoint} />}/>:null}{card.lastChecked ? <Detail label={labels.lastChecked} value={card.lastChecked}/>:null}{card.details?.map((detail) => <Detail key={detail.label} label={detail.label} value={detail.value}/>)}</dl></Section>; }
function Detail({ label, value }: { label: string; value: ReactNode }) { return <div className="grid gap-1 border-t border-hairline-soft pt-2 first:border-0 first:pt-0 ws-sm:grid-cols-[140px_1fr]"><dt className="text-ink-faint">{label}</dt><dd className="min-w-0 break-all font-mono text-ink-soft">{value}</dd></div>; }
function integrationStatusKind(status: string): StatusKind { if (status === "healthy") return "none"; if (status === "degraded") return "pending"; if (status === "offline") return "danger"; return "neutral"; }
/** EnterpriseDependencyCard 的色调从同一张状态 → 类别映射派生,颜色不会和徽标对不上。 */
function statusTone(status: IntegrationStatus): "none" | "warning" | "danger" | "neutral" { const kind = integrationStatusKind(status); if (kind === "none" || kind === "danger") return kind; return kind === "pending" ? "warning" : "neutral"; }
