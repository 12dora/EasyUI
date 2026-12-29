"use client";

import { useState, type ReactNode } from "react";
import type { EnterpriseTimestampFormatter } from "./format-timestamp";
import type { EnterpriseIntegrationCard } from "./models";
import { EnterpriseLoginPermissions, type LoginPermissionsLabels } from "./settings-surfaces";
import { EnterprisePermissionDeniedPage } from "./surface-helpers";
import { AuthorizationPanel } from "./access-settings/authorization-panel";
import { DirectoryPanel } from "./access-settings/directory-panel";
import { pickTab, type AccessSettingsTab } from "./access-settings/helpers";
import { IdentityPanel } from "./access-settings/identity-panel";
import type {
  EnterpriseAccessSettingsAdapter,
  EnterpriseAccessSettingsLabels,
  EnterpriseAccessSettingsPermissions,
  EnterpriseSettingsFeedbackMode,
} from "./access-settings/types";

export type {
  EnterpriseAccessSettingsAdapter,
  EnterpriseAccessSettingsLabels,
  EnterpriseAccessSettingsPermissions,
  EnterpriseIdentityDiscoveryResult,
  EnterpriseIdentityOperationResult,
  EnterpriseOidcStatusSummary,
  EnterpriseSettingsFeedbackMode,
} from "./access-settings/types";

/**
 * Complete access-settings surface shared by every host.
 *
 * `feedbackMode` defaults to `"inline"` for the InlineNotice-based load/save
 * path; hosts that prefer toast notifications opt into `"toast"`.
 */
export function EnterpriseAccessSettingsSurface({
  adapter,
  labels,
  permissions,
  locale,
  preferredTab,
  showHeader = true,
  headerTabs,
  feedbackMode = "inline",
  formatTimestamp,
  timeZone,
  permissionDeniedActions,
  testId = "enterprise-access-settings",
}: {
  adapter: EnterpriseAccessSettingsAdapter;
  labels: EnterpriseAccessSettingsLabels;
  permissions: EnterpriseAccessSettingsPermissions;
  locale: string;
  preferredTab?: AccessSettingsTab | null;
  showHeader?: boolean;
  /**
   * 宿主的分区页签条(通常是 `TabList anchor="header-line"`),放进本面自己的 `PageHeader tabs`:
   * 指示条压在页头底线上,与其它设置页一致;不要在本面上方另画一条页签栏。`showHeader={false}` 时不画。
   */
  headerTabs?: ReactNode;
  /** Default `inline` uses InlineNotice feedback; hosts may pass `toast`. */
  feedbackMode?: EnterpriseSettingsFeedbackMode;
  /** Forwarded to the authorization workspace for snapshot timestamps. */
  formatTimestamp?: EnterpriseTimestampFormatter;
  /** IANA zone when `formatTimestamp` is omitted. Default = browser local. */
  timeZone?: string;
  /** Optional route-specific action; omission falls back to safe root navigation. */
  permissionDeniedActions?: ReactNode;
  /**
   * 整面测试标识。页面框架(页签 / 无权限)为 `${testId}-page`;三块面板为 `${testId}-identity…` /
   * `${testId}-directory…` / `${testId}-authorization…`(EasyAuth 表单 `-authorization-easyauth…`,
   * 授权工作区 `-authorization-workspace…`)。缺省 `enterprise-access-settings`。
   */
  testId?: string;
}) {
  const visibleTabs = visibleAccessTabs(permissions);
  const [selectedTab, setSelectedTab] = useState<AccessSettingsTab | null>(null);
  const activeTab = pickTab(visibleTabs, selectedTab, preferredTab);
  if (!activeTab) return renderPermissionDenied({ feedbackMode, labels, permissionDeniedActions, showHeader, headerTabs, testId: `${testId}-page` });
  return (
    <div data-test-id={testId} data-enterprise-surface="login-permissions-settings">
      <EnterpriseLoginPermissions
        labels={labels.page}
        activeTab={activeTab}
        onTabChange={setSelectedTab}
        authentik={emptyCard("authentik", labels.page)}
        easyAuth={emptyCard("easyauth", labels.page)}
        visibleTabs={visibleTabs}
        showHeader={showHeader}
        headerTabs={headerTabs}
        testId={`${testId}-page`}
      >
        {activeTab === "login" ? (
          <LoginTabPanel
            adapter={adapter}
            labels={labels}
            canManage={permissions.manageIdentity}
            feedbackMode={feedbackMode}
            locale={locale}
            formatTimestamp={formatTimestamp}
            timeZone={timeZone}
            testId={testId}
          />
        ) : (
          <AuthorizationPanel
            adapter={adapter}
            labels={labels}
            locale={locale}
            canManage={permissions.manageAuthorization}
            feedbackMode={feedbackMode}
            formatTimestamp={formatTimestamp}
            timeZone={timeZone}
            testId={`${testId}-authorization`}
          />
        )}
      </EnterpriseLoginPermissions>
    </div>
  );
}

/** 当前权限能看到的页签。 */
function visibleAccessTabs(permissions: EnterpriseAccessSettingsPermissions): AccessSettingsTab[] {
  return [permissions.viewIdentity ? "login" : null, permissions.viewAuthorization ? "permissions" : null].filter(Boolean) as AccessSettingsTab[];
}

/** 「登录」页签:身份源配置 + (适配器与文案都提供时)目录同步。 */
function LoginTabPanel({
  adapter,
  labels,
  canManage,
  feedbackMode,
  locale,
  formatTimestamp,
  timeZone,
  testId,
}: {
  adapter: EnterpriseAccessSettingsAdapter;
  labels: EnterpriseAccessSettingsLabels;
  canManage: boolean;
  feedbackMode: EnterpriseSettingsFeedbackMode;
  locale: string;
  formatTimestamp?: EnterpriseTimestampFormatter;
  timeZone?: string;
  testId: string;
}) {
  return (
    // 登录(OIDC)与用户源(目录)是两项独立保存的配置:各有自己的读写接口、凭据与失败路径(见 DirectoryPanel),
    // 所以各自是一个保存范围 —— 巡检 page-save-buttons 按 `data-align-scope="page"` 分别计「一页一个保存」。
    <div className="space-y-2">
      <div data-align-scope="page">
        <IdentityPanel adapter={adapter} labels={labels.configuration} canManage={canManage} feedbackMode={feedbackMode} testId={`${testId}-identity`} />
      </div>
      {adapter.loadDirectorySettings && adapter.saveDirectorySettings && labels.directory ? (
        <div data-align-scope="page">
          <DirectoryPanel
            adapter={adapter}
            labels={labels.configuration}
            directoryLabels={labels.directory}
            canManage={canManage}
            feedbackMode={feedbackMode}
            locale={locale}
            formatTimestamp={formatTimestamp}
            timeZone={timeZone}
            testId={`${testId}-directory`}
          />
        </div>
      ) : null}
    </div>
  );
}

// Page-state EmptyState (title + detail + home), no toast, no redirect.
// The page keeps its own H1 here too — a denial replaces the body, not the page.
function renderPermissionDenied({ feedbackMode, labels, permissionDeniedActions, showHeader, headerTabs, testId }: {
  feedbackMode: EnterpriseSettingsFeedbackMode;
  labels: EnterpriseAccessSettingsLabels;
  permissionDeniedActions: ReactNode;
  showHeader: boolean;
  headerTabs: ReactNode;
  testId: string;
}): ReactNode {
  return (
    <EnterprisePermissionDeniedPage
      title={labels.page.title}
      description={labels.page.description}
      showHeader={showHeader}
      headerTabs={headerTabs}
      testId={testId}
      surface="login-permissions-settings"
      feedbackMode={feedbackMode}
      message={labels.permissionDenied}
      messageDetail={labels.permissionDeniedDetail}
      actions={permissionDeniedActions}
      defaultActionLabel={labels.permissionDeniedAction}
    />
  );
}

function emptyCard(id: "authentik" | "easyauth", labels: LoginPermissionsLabels): EnterpriseIntegrationCard {
  return {
    id,
    name: id === "authentik" ? labels.authentikTitle : labels.easyAuthTitle,
    description: id === "authentik" ? labels.authentikDescription : labels.easyAuthDescription,
    status: "not-configured",
    statusLabel: labels.notConfigured,
  };
}
