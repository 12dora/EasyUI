import { Button } from "@easy-enterprise/ui";
import { Icon, type IconGlyph } from "@easy-enterprise/ui/icons";
import {
  intentPathOf,
  navIntentTarget,
  useNavIntentChannel,
  type AppShellLabels,
  type NavLink,
  type NavModel,
  type NavPanel,
  type RenderNavLink,
} from "@easy-enterprise/ui/shell";

/*
 * 外壳页的假导航:宿主从路由表 + 权限算出 NavModel,`active` 由当前路径(或导航意图)推导。
 */

export const SHELL_LABELS: AppShellLabels = {
  navLabel: "主导航",
  menu: "打开菜单",
  close: "关闭菜单",
  backToMain: "返回主菜单",
  collapseSidebar: "收起侧栏",
  expandSidebar: "展开侧栏",
  loading: "页面加载中",
};

interface LinkSpec {
  key: string;
  label: string;
  href: string;
  glyph?: IconGlyph;
  badge?: number;
}

interface SectionSpec {
  key: string;
  label: string;
  items: readonly LinkSpec[];
}

/** 下钻面板:按小节分组(`NavPanel.groups`),每节一个标题。 */
interface PanelSpec {
  id: string;
  label: string;
  glyph: IconGlyph;
  sections: readonly SectionSpec[];
}

const MAIN_LINKS: readonly LinkSpec[] = [
  { key: "workbench", label: "工作台", href: "/workbench", glyph: "sparkles" },
  { key: "todo", label: "待办", href: "/todo", glyph: "bell", badge: 3 },
];

const CONTRACT_PANEL: PanelSpec = {
  id: "contracts",
  label: "合同",
  glyph: "file",
  sections: [
    {
      key: "daily",
      label: "日常",
      items: [
        { key: "contract-list", label: "合同列表", href: "/contracts" },
        { key: "contract-review", label: "合同审批", href: "/contracts/review" },
      ],
    },
    {
      key: "records",
      label: "台账",
      items: [
        { key: "contract-archive", label: "归档", href: "/contracts/archive" },
        { key: "contract-template", label: "合同模板", href: "/contracts/templates" },
      ],
    },
  ],
};

const CONTRACT_LINKS = CONTRACT_PANEL.sections.flatMap((section) => [...section.items]);

const MANAGE_LINKS: readonly LinkSpec[] = [
  { key: "members", label: "成员", href: "/members", glyph: "list" },
  { key: "settings", label: "设置", href: "/settings", glyph: "key" },
];

function linkOf(spec: LinkSpec, path: string): NavLink {
  return {
    key: spec.key,
    label: spec.label,
    href: spec.href,
    active: path === spec.href,
    icon: spec.glyph ? <Icon glyph={spec.glyph} /> : undefined,
    badge: spec.badge,
    badgeLabel: spec.badge ? `${spec.badge} 条未处理` : undefined,
    testId: `nav-${spec.key}`,
  };
}

function panelOf(spec: PanelSpec, path: string): NavPanel {
  const groups = spec.sections.map((section) => ({
    key: section.key,
    label: section.label,
    items: section.items.map((item) => linkOf(item, path)),
    testId: `nav-section-${section.key}`,
  }));
  return {
    id: spec.id,
    label: spec.label,
    active: groups.some((group) => group.items.some((item) => item.active)),
    groups,
    firstHref: spec.sections[0]?.items[0]?.href ?? "/",
    icon: <Icon glyph={spec.glyph} />,
    testId: `nav-panel-${spec.id}`,
  };
}

/** `path` 传导航意图的路径(nav.path),点击当下侧栏标记就跟手。 */
export function buildNavModel(path: string): NavModel {
  return {
    groups: [
      {
        key: "main",
        nodes: [
          ...MAIN_LINKS.map((spec) => ({ kind: "link" as const, link: linkOf(spec, path) })),
          { kind: "panel" as const, panel: panelOf(CONTRACT_PANEL, path) },
        ],
      },
      {
        key: "manage",
        label: "管理",
        nodes: MANAGE_LINKS.map((spec) => ({ kind: "link" as const, link: linkOf(spec, path) })),
      },
    ],
  };
}

const ALL_LINKS = [...MAIN_LINKS, ...CONTRACT_LINKS, ...MANAGE_LINKS];

export function pageTitleOf(path: string): string {
  return ALL_LINKS.find((spec) => spec.href === path)?.label ?? "";
}

/**
 * 陈列站用 hash 路由,链接不真的跳走:自写链接的接法 —— 预取把 `navIntentTarget(...).prefetchHandlers` 展开到链接上,
 * 点击先交给外壳 `onNavigate(event)`(记意图、关抽屉),再拦下。去哪由外层 `NavIntentProvider onIntent` 接走(普通左键点击才调)。
 */
function MemoryNavLink({ href, className, testId, onNavigate, children, active }: Parameters<RenderNavLink>[0]) {
  const intent = navIntentTarget(useNavIntentChannel(), href);
  return (
    <a
      href={`#/shell?to=${encodeURIComponent(intentPathOf(href))}`}
      className={className}
      data-test-id={testId}
      aria-current={active ? "page" : undefined}
      {...intent.prefetchHandlers}
      onClick={(event) => {
        onNavigate(event);
        event.preventDefault();
      }}
    >
      {children}
    </a>
  );
}

/** 模块级常量(引用永远不变,侧栏不因它重绘)。 */
export const renderMemoryLink: RenderNavLink = (args) => <MemoryNavLink {...args} />;

export function BrandMark() {
  return <span className="truncate text-card-title font-semibold text-ink">销售中心</span>;
}

/** 用户区:侧栏底部 / 窄轨 / 手机顶栏三个落点,这里只放一个通知按钮。 */
export function ShellActions() {
  return (
    <Button variant="ghost" size="sm" iconOnly aria-label="通知">
      <Icon glyph="bell" />
    </Button>
  );
}
