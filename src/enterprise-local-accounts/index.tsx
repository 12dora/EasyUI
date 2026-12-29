"use client";

import { ConfigProvider, Space } from "antd";
import enUS from "antd/locale/en_US";
import zhCN from "antd/locale/zh_CN";
import { useCallback, useState, type ReactNode } from "react";
import { registerDayjsZh } from "../antd/dayjs-zh";
import { resolveUiLocale, type UiLocale } from "../label-locale";
import { Button } from "../primitives/button";
import { FilterBar } from "../primitives/filter-bar";
import { InlineNotice } from "../primitives/inline-notice";
import { PageHeader } from "../primitives/page-header";
import { SearchInput } from "../primitives/search-input";
import { ListPageTemplate } from "../templates/list-page-template";
import { EnterprisePermissionDeniedPage } from "../enterprise/surface-helpers";
import { toast } from "../toast";
import { useUiLocale } from "../ui-locale";
import { useDefaultLabels } from "../use-default-labels";
import { AccountsTable, useAccountsList } from "./accounts-table";
import { CreateAccountModal } from "./create-modal";
import { EditAccountDrawer } from "./edit-drawer";
import { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./local-accounts-labels";
import { PasswordReceiptModal } from "./password-fields";
import { usePermissionCatalog } from "./use-permission-catalog";
import type {
  CreateLocalAccountInput,
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsCapabilities,
  EnterpriseLocalAccountsLabels,
  EnterpriseLocalAccountsPermissions,
} from "./types";

// Re-export public API
export type {
  CreateLocalAccountInput,
  EnterpriseLocalAccountsAdapter,
  EnterpriseLocalAccountsCapabilities,
  EnterpriseLocalAccountsLabels,
  EnterpriseLocalAccountsPermissions,
  LocalAccountDetail,
  LocalAccountListParams,
  LocalAccountListResult,
  LocalAccountSummary,
  LocalAccountsPermissionCatalogItem,
  LocalGrant,
  ResetLocalAccountPasswordInput,
  SetLocalAccountPermissionsInput,
  UpdateLocalAccountInput,
} from "./types";

export { generatePolicyPassword } from "./password";
export { LOCAL_ACCOUNTS_LABEL_CATALOG } from "./local-accounts-labels";
export {
  buildCatalogGroupTree,
  catalogGroupKey,
  canToggleHighRisk,
  defaultScopeForCode,
  flattenGroupKeys,
  isCapabilitiesAccountIdReady,
  isGrantable,
  isHighRisk,
  isPrivilegedTarget,
  isSelfAccount,
  isSelfDangerLocked,
  isTargetReadOnlyForOperator,
  isVersionConflictError,
  normalizeDetailGrants,
  stripBaselinePermissions,
} from "./grants";

// 本页的日期面板按 ConfigProvider 的 zh_CN 取 dayjs「zh-cn」语言表(rc-picker 按语言名取,不读全局语言),
// 先确保它已登记(纯副作用的语言导入会被宿主打包优化丢掉,见 antd/dayjs-zh.ts)。
registerDayjsZh();

// ── Surface ─────────────────────────────────────────────────────────────────

export function EnterpriseLocalAccountsSurface({
  adapter,
  labels: labelsProp,
  permissions,
  capabilities,
  locale: localeProp,
  baselinePermissions = [],
  headerTabs,
  testId = "enterprise-local-accounts",
}: {
  adapter: EnterpriseLocalAccountsAdapter;
  /** 缺省取 `LOCAL_ACCOUNTS_LABEL_CATALOG`(按 `locale`),逐键覆盖。 */
  labels?: Partial<EnterpriseLocalAccountsLabels>;
  permissions: EnterpriseLocalAccountsPermissions;
  /** Server-derived from `/auth/me` — do not infer from permission sets. */
  capabilities: EnterpriseLocalAccountsCapabilities;
  /** 文案与 antd / dayjs 语言;不给时取 `UiLocaleProvider`,再缺省中文。 */
  locale?: UiLocale;
  /**
   * Implicit self-service codes for every local account. Host/adapter supplies
   * these — never hardcode the list inside EasyUI. Shown locked in the picker
   * and stripped from create/PUT grant payloads. Edit drawer prefers
   * `detail.baselinePermissions` when present.
   */
  baselinePermissions?: readonly string[];
  /**
   * 宿主的分区页签条(通常是 `TabList anchor="header-line"`),放进本面自己的 `PageHeader tabs`:
   * 指示条压在页头底线上,与其它设置页一致;不要在本面上方另画一条页签栏。无权限时同样画在页头里。
   */
  headerTabs?: ReactNode;
  /**
   * 根节点 `data-test-id`,默认 `"enterprise-local-accounts"`;各部件为 `${testId}-<部件>`
   * (如 `-refresh`、`-create-btn`、`-search`、`-table`、`-edit-drawer`、`-permission-picker`、`-perm-<code>`)。
   */
  testId?: string;
}) {
  const locale = resolveUiLocale(localeProp, useUiLocale());
  const isZh = locale === "zh-CN";
  const labels = useDefaultLabels(LOCAL_ACCOUNTS_LABEL_CATALOG, labelsProp, locale);

  if (!permissions.view) {
    // The heading belongs to the route, not to the body: a viewer without the
    // permission still gets exactly one H1 telling them which page this is.
    return (
      <EnterprisePermissionDeniedPage
        title={labels.title}
        description={labels.description}
        testId={testId}
        headerTabs={headerTabs}
        surface="local-accounts"
        message={labels.permissionDenied}
      />
    );
  }

  return (
    // 只给语言包:字号、表单间距(随「行距」偏好)、颜色 / 控件几何 / 主按钮全部继承宿主的 EasyAntdConfig,
    // 跟随当前外观与行距。不要在这里再写任何 token。
    <ConfigProvider locale={isZh ? zhCN : enUS}>
      <LocalAccountsBody
        adapter={adapter}
        labels={labels}
        canManage={permissions.manage}
        capabilities={capabilities}
        locale={locale}
        baselinePermissions={baselinePermissions}
        headerTabs={headerTabs}
        testId={testId}
      />
    </ConfigProvider>
  );
}

/** 筛选行:用户名 / 邮箱关键字(停止输入、回车或点搜索后生效)。 */
function LocalAccountsFilters({
  labels,
  search,
  onSearch,
  testId,
}: {
  labels: EnterpriseLocalAccountsLabels;
  search: string;
  onSearch: (value: string) => void;
  testId: string;
}) {
  return (
    <FilterBar testId={`${testId}-filters`}>
      <SearchInput
        value={search}
        onChange={onSearch}
        placeholder={labels.searchPlaceholder}
        labels={{ search: labels.search }}
        testId={`${testId}-search`}
      />
    </FilterBar>
  );
}

/** 页头:标题 + 刷新 / 新建。 */
function LocalAccountsHeader({
  labels,
  canManage,
  loading,
  onRefresh,
  onCreate,
  headerTabs,
  testId,
}: {
  labels: EnterpriseLocalAccountsLabels;
  canManage: boolean;
  loading: boolean;
  onRefresh: () => void;
  onCreate: () => void;
  headerTabs?: ReactNode;
  testId: string;
}) {
  return (
    <PageHeader
      title={labels.title}
      subtitle={labels.description}
      tabs={headerTabs}
      actions={
        <Space wrap>
          <Button variant="outline" testId={`${testId}-refresh`} onClick={onRefresh} busy={loading}>
            {labels.refresh}
          </Button>
          {canManage ? (
            <Button variant="primary" testId={`${testId}-create-btn`} onClick={onCreate}>
              {labels.create}
            </Button>
          ) : null}
        </Space>
      }
    />
  );
}

function LocalAccountsBody({
  adapter,
  labels,
  canManage,
  capabilities,
  locale,
  baselinePermissions,
  headerTabs,
  testId,
}: {
  adapter: EnterpriseLocalAccountsAdapter;
  labels: EnterpriseLocalAccountsLabels;
  canManage: boolean;
  capabilities: EnterpriseLocalAccountsCapabilities;
  locale: UiLocale;
  baselinePermissions: readonly string[];
  headerTabs?: ReactNode;
  testId: string;
}) {
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [receiptPassword, setReceiptPassword] = useState<string | null>(null);

  // 列表失败只在表位显示一条带「重试」的提示,不再额外弹 toast(避免同一错误报两次)。
  const accounts = useAccountsList(adapter, search.trim());
  const { list, query } = accounts;
  const loading = list.loading || list.refreshing;
  const reloadList = list.reload;

  const { catalog, catalogLoaded, catalogFailed, catalogLoading, ensureCatalog } = usePermissionCatalog(adapter);

  const openAccount = useCallback((id: string) => setEditId(id), []);

  return (
    <section data-test-id={testId} data-enterprise-surface="local-accounts">
      <ListPageTemplate
        surface={{ flush: true }}
        header={
          <LocalAccountsHeader
            labels={labels}
            canManage={canManage}
            loading={loading}
            onRefresh={reloadList}
            onCreate={() => {
              void ensureCatalog();
              setCreateOpen(true);
            }}
            headerTabs={headerTabs}
            testId={testId}
          />
        }
        notice={
          list.error && !loading ? (
            <InlineNotice tone="error" message={labels.loadFailed} actionLabel={labels.retry} onAction={reloadList} testId={`${testId}-load-failed`} />
          ) : null
        }
        filters={
          <LocalAccountsFilters
            labels={labels}
            search={search}
            onSearch={(value) => {
              setSearch(value);
              if (value.trim() !== search.trim()) query.setPage(1);
            }}
            testId={testId}
          />
        }
      >
        {list.error && list.data === null ? null : (
          <AccountsTable labels={labels} locale={locale} accounts={accounts} onOpen={openAccount} testId={testId} />
        )}
      </ListPageTemplate>

      <CreateAccountModal
        open={createOpen}
        canManage={canManage}
        isLocalSuperadmin={capabilities.isLocalSuperadmin}
        labels={labels}
        locale={locale}
        catalog={catalog}
        catalogFailed={catalogFailed}
        catalogLoading={catalogLoading}
        baselinePermissions={baselinePermissions}
        ensureCatalog={ensureCatalog}
        adapter={adapter}
        onClose={() => setCreateOpen(false)}
        onSubmit={async (input: CreateLocalAccountInput) => {
          await adapter.createAccount(input);
          toast.success(labels.createSuccess);
          setCreateOpen(false);
          setReceiptPassword(input.password);
          reloadList();
        }}
        testId={testId}
      />

      <EditAccountDrawer
        accountId={editId}
        open={Boolean(editId)}
        canManage={canManage}
        capabilities={capabilities}
        labels={labels}
        locale={locale}
        catalog={catalog}
        catalogLoaded={catalogLoaded}
        catalogFailed={catalogFailed}
        catalogLoading={catalogLoading}
        baselinePermissions={baselinePermissions}
        ensureCatalog={ensureCatalog}
        adapter={adapter}
        onClose={() => setEditId(null)}
        onChanged={async () => {
          reloadList();
        }}
        testId={testId}
      />

      <PasswordReceiptModal
        open={Boolean(receiptPassword)}
        password={receiptPassword}
        labels={labels}
        onClose={() => setReceiptPassword(null)}
        testId={testId}
      />
    </section>
  );
}
