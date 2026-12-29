/**
 * Sidebar 行为测试共用的导航模型、视口桩与挂载元素(sidebar*.behavior.test.tsx 共用)。
 */
import { byTestId } from "../enterprise/behavior-test-utils";
import { Sidebar, type SidebarProps } from "./Sidebar";
import type { NavModel, NavPanel, RenderNavLink } from "./nav-model";

export const records: NavPanel = {
  id: "records",
  label: "记录",
  active: false,
  firstHref: "/app/records/a",
  testId: "nav-records",
  items: [{ key: "a", label: "记录 A", href: "/app/records/a", active: false, testId: "nav-records-a" }],
};

export const model: NavModel = {
  groups: [
    {
      key: "main",
      nodes: [
        { kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true, testId: "nav-home" } },
        { kind: "panel", panel: records },
      ],
    },
  ],
};

export const renderLink: RenderNavLink = ({ href, className, testId, onNavigate, children }) => (
  <a
    href={href}
    className={className}
    data-test-id={testId}
    onClick={(event) => {
      onNavigate(event);
      event.preventDefault();
    }}
  >
    {children}
  </a>
);

/** 视口桩:`matching` 里的媒体查询命中,其余不命中。 */
export function stubViewport(matching: readonly string[]): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: matching.includes(query),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

/** 全部媒体查询都不命中 = 宽档(≥1280px)且未要求减少动态。 */
export function stubWideViewport(): void {
  stubViewport([]);
}

export function element(overrides: Partial<SidebarProps> = {}) {
  return (
    <Sidebar
      model={model}
      openPanelId={null}
      onOpenPanel={() => undefined}
      onBack={() => undefined}
      renderLink={renderLink}
      labels={{ navLabel: "主导航", backToMain: "返回" }}
      testId="sidebar"
      header={<span data-test-id="brand">品牌</span>}
      {...overrides}
    />
  );
}

export function aside(host: ParentNode): HTMLElement {
  return byTestId(host, "sidebar");
}
