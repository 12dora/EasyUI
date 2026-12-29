import {
  Card,
  CardBody,
  CardHeader,
  ChartCard,
  Delta,
  FilterBar,
  FilterMergeScope,
  Input,
  List,
  ListRow,
  Select,
  StatCard,
  StatGrid,
  StatusBadge,
  formatMoney,
} from "@easy-enterprise/ui";
import { ColumnChart } from "@easy-enterprise/ui/charts";
import {
  EnterpriseBrandSlot,
  EnterpriseTopbarActions,
  createEnterpriseLabelCatalog,
  type EnterpriseLocale,
  type EnterpriseNotification,
} from "@easy-enterprise/ui/enterprise";
import { Icon } from "@easy-enterprise/ui/icons";
import type { NavLink, NavModel, RenderNavLink, ShellActionsPlacement } from "@easy-enterprise/ui/shell";
import { ClientTable, dateColumn, moneyColumn, statusColumn, type MobileColumn } from "@easy-enterprise/ui/table";
import { toast } from "@easy-enterprise/ui/toast";
import { useMemo, useState } from "react";

import { TABLE_LABELS } from "./data-table-parts";
import { DEMO_LOGO, LOCALE_OPTIONS, renderBrandLink, renderLink } from "./enterprise-fixtures";
import {
  APPROVAL_STATUS,
  COLLECTION_SPARKLINE,
  CONTRACT_STATUS,
  CONTRACT_STATUS_OPTIONS,
  MANAGE_NAV_ITEMS,
  MONTHLY_COLLECTIONS,
  PENDING_APPROVALS,
  PRIMARY_NAV_ITEMS,
  RECENT_CONTRACTS,
  SHOWCASE_NOTIFICATIONS,
  SHOWCASE_USER,
  type ShowcaseContract,
  type ShowcaseNavItem,
} from "./showcase-fixtures";

export const SHOWCASE_CATALOG = createEnterpriseLabelCatalog("zh-CN", {
  appName: "示例管理平台",
  appDescription: "客户、合同与审批统一工作台。",
  footerText: "示例管理平台",
});

export const SHOWCASE_SHELL_LABELS = {
  navLabel: "主导航",
  menu: SHOWCASE_CATALOG.navigation.menu,
  close: SHOWCASE_CATALOG.navigation.close,
  backToMain: SHOWCASE_CATALOG.navigation.backToMain,
  collapseSidebar: SHOWCASE_CATALOG.navigation.collapseSidebar,
  expandSidebar: SHOWCASE_CATALOG.navigation.expandSidebar,
  loading: SHOWCASE_CATALOG.common.loading,
};

function navLinkOf(item: ShowcaseNavItem, activePath: string): NavLink {
  return {
    key: item.key,
    label: item.label,
    href: item.href,
    active: activePath === item.href,
    icon: <Icon glyph={item.glyph} />,
    badge: item.badge,
    badgeLabel: item.badgeLabel,
    testId: `showcase-nav-${item.key}`,
  };
}

export function buildShowcaseNav(activePath: string): NavModel {
  return {
    groups: [
      {
        key: "business",
        nodes: PRIMARY_NAV_ITEMS.map((item) => ({ kind: "link", link: navLinkOf(item, activePath) })),
      },
      {
        key: "manage",
        label: "管理",
        nodes: MANAGE_NAV_ITEMS.map((item) => ({ kind: "link", link: navLinkOf(item, activePath) })),
      },
    ],
  };
}

export function createShowcaseLinkRenderer(onSelect: (href: string) => void): RenderNavLink {
  return ({ href, className, testId, onNavigate, children, active }) => (
    <a
      href="#/showcase"
      className={className}
      data-test-id={testId}
      aria-current={active ? "page" : undefined}
      onClick={(event) => {
        onNavigate(event);
        event.preventDefault();
        onSelect(href);
      }}
    >
      {children}
    </a>
  );
}

export function ShowcaseBrand() {
  return (
    <EnterpriseBrandSlot
      href="#/showcase"
      title="示例管理平台"
      shortTitle="示例平台"
      logoSrc={DEMO_LOGO}
      renderLink={renderBrandLink}
      testId="showcase-brand"
    />
  );
}

export function ShowcaseActions({ placement, pathKey }: { placement: ShellActionsPlacement; pathKey: string }) {
  const [locale, setLocale] = useState<EnterpriseLocale>("zh-CN");
  const [items, setItems] = useState<readonly EnterpriseNotification[]>(SHOWCASE_NOTIFICATIONS);
  return (
    <EnterpriseTopbarActions
      pathKey={pathKey}
      placement={placement}
      locale={locale}
      localeOptions={LOCALE_OPTIONS}
      onLocaleChange={setLocale}
      labels={SHOWCASE_CATALOG.shell}
      notifications={{
        items,
        viewAllHref: "#/showcase",
        unreadCount: items.filter((item) => item.unread).length,
        onDismiss: (id) => setItems((current) => current.filter((item) => item.id !== id)),
        onDismissAll: () => setItems([]),
      }}
      user={SHOWCASE_USER}
      securityHref="#/showcase"
      menuLinks={[{ href: "#/showcase", label: "系统设置" }]}
      renderLink={renderLink}
      onLogout={() => {
        toast.info("当前为演示视图");
      }}
      testId="showcase-actions"
    />
  );
}

const moneyFull = (value: number) => formatMoney(value, { currency: "CNY", decimals: 0 });
const moneyCompact = (value: number) => formatMoney(value, { compact: true, decimals: 1 });

export function ShowcaseKpis() {
  return (
    <StatGrid columns={4} stagger={false} testId="showcase-kpis">
      <StatCard
        label="本月回款"
        value={2_240_000}
        format={moneyFull}
        delta={<Delta value={0.12} caption="较上月" />}
        trend={COLLECTION_SPARKLINE}
        testId="showcase-kpi-collection"
      />
      <StatCard
        label="新签合同"
        value={24}
        unit="份"
        delta={<Delta value={0.2} caption="较上月" />}
        testId="showcase-kpi-contracts"
      />
      <StatCard
        label="逾期应收"
        value={180_000}
        format={moneyFull}
        tone="attention"
        delta={<Delta value={-0.1} invert caption="较上月" />}
        testId="showcase-kpi-overdue"
      />
      <StatCard
        label="履约率"
        value="96.0%"
        tone="positive"
        delta={<Delta value={0.015} caption="较上月" />}
        testId="showcase-kpi-fulfillment"
      />
    </StatGrid>
  );
}

export function ShowcaseOverviewRow() {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-[var(--ui-gap-lg,16px)] ws-lg:grid-cols-3" data-test-id="showcase-overview-row">
      <ChartCard title="月度回款" height={184} className="ws-lg:col-span-2" testId="showcase-chart">
        <ColumnChart
          data={MONTHLY_COLLECTIONS}
          height={184}
          valueScale="money"
          unitLabel="元"
          formatValue={moneyCompact}
          aria-label="月度回款"
        />
      </ChartCard>
      <Card testId="showcase-approvals">
        <CardHeader
          title="待办审批"
          count={PENDING_APPROVALS.length}
          actions={[{ key: "all", label: "全部", onSelect: () => toast.info("已切换到审批列表") }]}
        />
        <CardBody>
          <List size="sm" divided testId="showcase-approval-list">
            {PENDING_APPROVALS.map((item) => (
              <ListRow
                key={item.id}
                title={item.title}
                trailing={<StatusBadge status={item.status} map={APPROVAL_STATUS} />}
                onClick={() => toast.info(`查看审批：${item.title}`)}
              />
            ))}
          </List>
        </CardBody>
      </Card>
    </div>
  );
}

const CONTRACT_COLUMNS: MobileColumn<ShowcaseContract>[] = [
  { title: "合同编号", dataIndex: "code", key: "code", mobile: "title", width: 132 },
  { title: "客户", dataIndex: "customer", key: "customer", width: 120 },
  { title: "负责人", dataIndex: "owner", key: "owner", width: 92 },
  statusColumn<ShowcaseContract>(
    { title: "状态", dataIndex: "status", key: "status" },
    { pick: (row) => row.status, map: CONTRACT_STATUS, width: "fit" },
  ),
  moneyColumn<ShowcaseContract>(
    { title: "金额", dataIndex: "amount", key: "amount" },
    { pick: (row) => row.amount, currency: "CNY", decimals: 0 },
  ),
  dateColumn<ShowcaseContract>(
    { title: "签订日期", dataIndex: "signedAt", key: "signedAt" },
    { pick: (row) => row.signedAt },
  ),
];

const CONTRACT_ACTIONS = {
  title: "操作",
  width: 72,
  items: (row: ShowcaseContract) => [
    {
      key: "view",
      label: "查看",
      onSelect: () => toast.info(`查看合同 ${row.code}`),
    },
  ],
};

function matchesContract(row: ShowcaseContract, keyword: string, status: string): boolean {
  const term = keyword.trim();
  if (term && !row.code.includes(term) && !row.customer.includes(term) && !row.owner.includes(term)) return false;
  return !status || row.status === status;
}

export function ShowcaseContractsCard() {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const rows = useMemo(() => RECENT_CONTRACTS.filter((row) => matchesContract(row, keyword, status)), [keyword, status]);
  const statusLabel = CONTRACT_STATUS_OPTIONS.find((item) => item.value === status)?.label;
  const chips = [
    ...(keyword ? [{ key: "keyword", label: `关键字：${keyword}`, onClear: () => setKeyword("") }] : []),
    ...(statusLabel ? [{ key: "status", label: `状态：${statusLabel}`, onClear: () => setStatus("") }] : []),
  ];
  const activeKeys = [...(keyword ? ["keyword"] : []), ...(status ? ["status"] : [])];
  const clearAll = () => {
    setKeyword("");
    setStatus("");
  };
  return (
    <Card flush phoneSurface="plain" testId="showcase-contracts-card">
      <FilterMergeScope>
        <CardHeader
          title="最近合同"
          count={rows.length}
          filters={
            <FilterBar chips={chips} onClearAll={chips.length > 0 ? clearAll : undefined} activeKeys={activeKeys} testId="showcase-contracts-filter">
              <Input
                key="keyword"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="合同编号或客户"
                aria-label="搜索合同"
                width={168}
              />
              <Select key="status" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="状态" width="auto">
                <option value="">全部状态</option>
                {CONTRACT_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FilterBar>
          }
          actions={[{ key: "all", label: "全部合同", onSelect: () => toast.info("已切换到合同列表") }]}
        />
        <CardBody flush>
          <ClientTable<ShowcaseContract>
            testId="showcase-contracts-table"
            rowKey="id"
            columns={CONTRACT_COLUMNS}
            rows={rows}
            labels={TABLE_LABELS}
            actions={CONTRACT_ACTIONS}
            pagination={false}
          />
        </CardBody>
      </FilterMergeScope>
    </Card>
  );
}
