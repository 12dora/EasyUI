"use client";

import { Button, SegmentedToggle } from "@easy-enterprise/ui";
import { Topbar, type NavModel, type NavPanel, type RenderNavLink, type ShellActionsPlacement } from "@easy-enterprise/ui/shell";
import { DemoRoleSwitch } from "@easy-enterprise/ui/demo";
import {
  EnterpriseAppFrame,
  EnterpriseBrandSlot,
  EnterpriseConfiguredFooter,
  EnterpriseTopbarActions,
  type EnterpriseLocale,
  type EnterpriseNotification,
} from "@easy-enterprise/ui/enterprise";
import { useState, type Dispatch, type SetStateAction } from "react";

import { Demo, StateGrid, Variant } from "../demo";
import { IDENTITY as DEMO_IDENTITY } from "./demo-parts";
import { CATALOG, delay, DEMO_LOGO, LOCALE_OPTIONS, minutesFromNow, NOTIFICATIONS, renderBrandLink, renderLink, ShellFrame, USER } from "./enterprise-fixtures";

/* ---------- 顶栏操作区 ---------- */

type NotificationState = "ready" | "loading" | "error" | "empty";

const NOTIFICATION_STATES: ReadonlyArray<{ value: NotificationState; label: string }> = [
  { value: "ready", label: "有通知" },
  { value: "loading", label: "加载中" },
  { value: "error", label: "出错" },
  { value: "empty", label: "空" },
];

interface ActionsProps {
  placement: ShellActionsPlacement;
  state?: NotificationState;
  pathKey?: string;
}

const MORE_PAGES = 2;

/** 演示分页:铃铛弹层底部的「加载更多」,每页 3 条、共 2 页;之后到末页出「没有更多了」。 */
function useDemoBellPaging(setItems: Dispatch<SetStateAction<readonly EnterpriseNotification[]>>) {
  const [pagesLoaded, setPagesLoaded] = useState(0);
  const [loading, setLoading] = useState(false);
  const onLoadMore = async () => {
    setLoading(true);
    await delay(undefined, 500);
    const page = pagesLoaded + 1;
    setItems((current) => [
      ...current,
      ...Array.from({ length: 3 }, (_, index): EnterpriseNotification => ({ id: `more-${page}-${index}`, title: `历史通知 ${page}-${index + 1}`, unread: false, createdAt: minutesFromNow(-60 * 24 * (7 + page)) })),
    ]);
    setPagesLoaded(page);
    setLoading(false);
  };
  return { hasMore: pagesLoaded < MORE_PAGES, loading, pagesLoaded, onLoadMore };
}

/** 一套受控的顶栏操作区:语言、通知(可忽略 / 全部清除 / 加载更多)、用户菜单与退出。 */
function DemoTopbarActions({ placement, state = "ready", pathKey }: ActionsProps) {
  const [locale, setLocale] = useState<EnterpriseLocale>("zh-CN");
  const [items, setItems] = useState<readonly EnterpriseNotification[]>(NOTIFICATIONS);
  const loadMore = useDemoBellPaging(setItems);
  const shown = state === "ready" ? items : [];
  return (
    <EnterpriseTopbarActions
      pathKey={pathKey}
      placement={placement}
      locale={locale}
      localeOptions={LOCALE_OPTIONS}
      onLocaleChange={setLocale}
      labels={CATALOG.shell}
      notifications={{
        items: shown,
        loading: state === "loading",
        error: state === "error",
        viewAllHref: "#/notifications",
        unreadCount: shown.filter((item) => item.unread).length,
        onDismiss: (id) => setItems((current) => current.filter((item) => item.id !== id)),
        onDismissAll: () => setItems([]),
        loadMore,
      }}
      user={USER}
      securityHref="#/settings/security"
      menuLinks={[{ href: "#/settings/general", label: CATALOG.navigation.settings }]}
      renderLink={renderLink}
      onLogout={() => delay(undefined, 800)}
    />
  );
}

export function TopbarActionsDemo() {
  const [state, setState] = useState<NotificationState>("ready");
  return (
    <Demo title="顶栏操作区" description="手机顶栏、桌面侧栏底部与收起窄轨三种摆放;通知可逐条忽略或全部清除。">
      <div className="flex flex-col gap-4">
        <SegmentedToggle value={state} options={NOTIFICATION_STATES} onChange={setState} aria-label="通知状态" />
        <StateGrid columns={3}>
          <Variant label="topbar(手机顶栏)">
            <div className="flex justify-end border-b border-hairline pb-2">
              <DemoTopbarActions placement="topbar" state={state} />
            </div>
          </Variant>
          <Variant label="sidebar(侧栏底部)">
            <div className="w-60 max-w-full border-t border-hairline pt-2">
              <DemoTopbarActions placement="sidebar" state={state} />
            </div>
          </Variant>
          <Variant label="rail(收起窄轨)">
            <div className="w-14 border-t border-hairline pt-2">
              <DemoTopbarActions placement="rail" state={state} />
            </div>
          </Variant>
        </StateGrid>
      </div>
    </Demo>
  );
}

/* ---------- 应用外壳 ---------- */

const SETTINGS_PANEL_ID = "settings";

const PAGE_TITLES: Readonly<Record<string, string>> = {
  dashboard: "工作台",
  contracts: "合同审批",
  customers: "客户",
  general: "通用",
  security: "安全",
  access: "登录与权限",
};

function pageTitle(key: string): string {
  return PAGE_TITLES[key] ?? key;
}

function navModel(activeHref: string): NavModel {
  const link = (key: string, extra: { badge?: number; badgeLabel?: string } = {}) => ({
    key,
    label: pageTitle(key),
    href: `#/demo/${key}`,
    active: activeHref === `#/demo/${key}`,
    ...extra,
  });
  const settingsItems = [link("general"), link("security"), link("access")];
  const settings: NavPanel = {
    id: SETTINGS_PANEL_ID,
    label: CATALOG.navigation.settings,
    active: settingsItems.some((item) => item.active),
    items: settingsItems,
    firstHref: settingsItems[0]!.href,
  };
  return {
    groups: [
      {
        key: "main",
        nodes: [
          { kind: "link", link: link("dashboard") },
          { kind: "link", link: link("contracts", { badge: 3, badgeLabel: "3 份待审批" }) },
          { kind: "link", link: link("customers") },
        ],
      },
      { key: "system", label: "系统", nodes: [{ kind: "panel", panel: settings }] },
    ],
  };
}

const APP_SHELL_LABELS = {
  navLabel: "主导航",
  menu: CATALOG.navigation.menu,
  close: CATALOG.navigation.close,
  backToMain: CATALOG.navigation.backToMain,
  collapseSidebar: CATALOG.navigation.collapseSidebar,
  expandSidebar: CATALOG.navigation.expandSidebar,
  loading: CATALOG.common.loading,
};

export function AppFrameDemo() {
  const [activeHref, setActiveHref] = useState("#/demo/dashboard");
  const [openPanelId, setOpenPanelId] = useState<string | null>(null);
  const [showFooter, setShowFooter] = useState(true);
  const renderNavLink: RenderNavLink = ({ href, className, testId, onNavigate, children }) => (
    <a
      href={href}
      className={className}
      data-test-id={testId}
      onClick={(event) => {
        onNavigate(event);
        event.preventDefault();
        setActiveHref(href);
      }}
    >
      {children}
    </a>
  );
  const footer = <EnterpriseConfiguredFooter fallback={CATALOG.public.footer} />;
  return (
    <Demo title="应用外壳" description="AppShell + 必填页脚;可下钻的「设置」面板、侧栏收起与页脚开关。">
      <div className="flex flex-col gap-3">
        <div>
          <Button variant="outline" size="sm" onClick={() => setShowFooter((value) => !value)}>
            {showFooter ? "隐藏页脚" : "显示页脚"}
          </Button>
        </div>
        <ShellFrame>
          <EnterpriseAppFrame
            brand={<EnterpriseBrandSlot href="#/" title={CATALOG.metadata.title} shortTitle="企业平台" logoSrc={DEMO_LOGO} renderLink={renderBrandLink} />}
            renderActions={(placement) => <DemoTopbarActions placement={placement} pathKey={activeHref} />}
            nav={{
              model: navModel(activeHref),
              openPanelId,
              onOpenPanel: (panel) => setOpenPanelId(panel.id),
              onBack: () => setOpenPanelId(null),
              renderLink: renderNavLink,
              pathKey: activeHref,
            }}
            labels={APP_SHELL_LABELS}
            footer={footer}
            drawerFooter={<EnterpriseConfiguredFooter fallback={CATALOG.public.footer} bare />}
            showFooter={showFooter}
          >
            <h1 className="text-page-title font-semibold text-ink">{pageTitle(activeHref.replace("#/demo/", ""))}</h1>
          </EnterpriseAppFrame>
        </ShellFrame>
      </div>
    </Demo>
  );
}

/** 手机顶栏让位:390 宽下 logo + 短品牌 + 紧凑演示切换 + 铃铛 + 头像必须完整(手机巡检 topbar fit 用例)。 */
export function PhoneFitTopbarDemo() {
  return (
    <Demo title="手机顶栏让位" description="390 宽下短品牌、紧凑演示身份、铃铛与头像同时放下,品牌不截断。">
      <div className="-mx-4 md:mx-0">
        <Topbar
          testId="phone-fit-topbar"
          brand={<EnterpriseBrandSlot href="#/" title="示例 CRM" logoSrc={DEMO_LOGO} renderLink={renderBrandLink} testId="phone-fit-brand" />}
          actions={
            <>
              <DemoRoleSwitch identity={DEMO_IDENTITY} labels={{ label: "演示身份" }} resetOnSwitch={false} crossTab={false} compact testId="phone-fit-demo-role" />
              <DemoTopbarActions placement="topbar" />
            </>
          }
        />
      </div>
    </Demo>
  );
}
