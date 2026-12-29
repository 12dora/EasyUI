// @vitest-environment happy-dom
/**
 * 用户风险:待办数到了三位数,导航角标把行撑宽、挤掉条目名称;宿主各自写 `count > 99 ? "99+"`,口径不一;
 * 清零 / 负数时还留一个空药丸。核对:number 角标缺省 99 封顶、`badgeMax` 可改、封顶后再涨不重复弹、≤ 0 不画,
 * 读屏照读真实数字,字符串角标原样。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BottomTabBar } from "../compact/index";
import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { NavModel, NavPanel, RenderNavLink } from "./nav-model";
import { Sidebar } from "./Sidebar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const records: NavPanel = {
  id: "records",
  label: "记录",
  active: false,
  firstHref: "/app/records/a",
  testId: "nav-records",
  items: [{ key: "a", label: "记录 A", href: "/app/records/a", active: false, testId: "nav-records-a" }],
};

const renderLink: RenderNavLink = ({ href, className, testId, children }) => (
  <a href={href} className={className} data-test-id={testId}>
    {children}
  </a>
);

function sidebar(panel: Partial<NavPanel>) {
  const model: NavModel = {
    groups: [
      {
        key: "main",
        nodes: [
          { kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true, testId: "nav-home" } },
          { kind: "panel", panel: { ...records, ...panel } },
        ],
      },
    ],
  };
  return <Sidebar model={model} openPanelId={null} onOpenPanel={() => undefined} onBack={() => undefined} renderLink={renderLink} labels={{ navLabel: "主导航", backToMain: "返回" }} testId="sidebar" />;
}

let view: MountedView | null = null;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
beforeEach(() => {
  // 全部媒体查询不命中 = 宽档展开侧栏(不是手机 / 窄轨)。
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({ matches: false, media: query, onchange: null, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false }),
  });
});
afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("导航角标计数封顶", () => {
  it("数字角标超过上限显示「99+」(缺省 99,badgeMax 可改);封顶后再涨仍是「99+」;0 / 负数不画", async () => {
    const pill = () => byTestId(view!.host, "nav-records").querySelector("[data-nav-badge]");
    view = await mount(sidebar({ badge: 99 }));
    expect(pill()?.textContent).toBe("99");
    await view.rerender(sidebar({ badge: 120, badgeLabel: "120 条待处理" }));
    expect(pill()?.textContent).toBe("99+");
    // 读屏照读真实数字。
    expect(byTestId(view.host, "nav-records").querySelector(".sr-only")?.textContent).toBe(", 120 条待处理");
    await view.rerender(sidebar({ badge: 121, badgeLabel: "121 条待处理" }));
    expect(pill()?.textContent).toBe("99+");
    await view.rerender(sidebar({ badge: 12, badgeMax: 9 }));
    expect(pill()?.textContent).toBe("9+");
    await view.rerender(sidebar({ badge: 0 }));
    expect(pill()).toBeNull();
    await view.rerender(sidebar({ badge: -2 }));
    expect(pill()).toBeNull();
    // 字符串角标原样(宿主自己格式化过的「新」)。
    await view.rerender(sidebar({ badge: "新" }));
    expect(pill()?.textContent).toBe("新");
  });
});

describe("手机底栏角标计数封顶", () => {
  it("文字项与图标项都按 badgeMax 封顶(缺省 99);读屏照读真实数字", async () => {
    view = await mount(
      <BottomTabBar
        items={[
          { key: "todo", href: "/m/todo", label: "待办", badge: 150, badgeLabel: "150 条待处理" },
          { key: "msg", href: "/m/msg", label: "消息", icon: <svg />, badge: 12, badgeMax: 9 },
          { key: "home", href: "/m", label: "首页", badge: 99 },
        ]}
        activeKey="home"
        testId="tabs"
      />,
    );
    const pill = (key: string) => byTestId(view!.host, `tabs-${key}`).querySelector("[data-nav-badge]")?.textContent;
    expect(pill("todo")).toBe("99+");
    expect(byTestId(view.host, "tabs-todo").textContent).toContain("150 条待处理");
    expect(pill("msg")).toBe("9+");
    expect(pill("home")).toBe("99");
  });
});
