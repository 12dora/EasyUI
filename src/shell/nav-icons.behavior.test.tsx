// @vitest-environment happy-dom
/**
 * 用户风险:导航加了图标 / 角标 / 图标轨之后,旧宿主(没传图标)的窄轨变了样、
 * 角标数字被读屏念成一串无意义的数字、窄轨里点分区没反应(试图在 64px 里下钻)、
 * 半数节点有图标时窄轨画出一排残缺按钮。这里逐条钉住这些外部行为。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MobileNav } from "./MobileNav";
import { NavIntentProvider } from "./nav-intent-context";
import { defaultRenderNavLink } from "./nav-parts";
import { Sidebar, type SidebarProps } from "./Sidebar";
import { navModelHasIcons, type NavModel, type NavPanel, type RenderNavLink } from "./nav-model";
import { SIDEBAR_STORAGE_KEY } from "./sidebar-state";

vi.mock("./workspace", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./workspace")>()),
  notifyWorkspaceResized: vi.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Glyph({ name }: { name: string }) {
  return <svg data-glyph={name} viewBox="0 0 16 16" />;
}

const records: NavPanel = {
  id: "records",
  label: "记录",
  active: false,
  firstHref: "/app/records/a",
  testId: "nav-records",
  icon: <Glyph name="records" />,
  badge: 3,
  badgeLabel: "3 条待处理",
  items: [
    { key: "a", label: "记录 A", href: "/app/records/a", active: false, testId: "nav-records-a", icon: <Glyph name="a" /> },
  ],
};

const iconModel: NavModel = {
  groups: [
    {
      key: "main",
      nodes: [
        {
          kind: "link",
          link: { key: "home", label: "工作台", href: "/app", active: true, testId: "nav-home", icon: <Glyph name="home" /> },
        },
        { kind: "panel", panel: records },
      ],
    },
    {
      key: "admin",
      divider: true,
      nodes: [
        {
          kind: "link",
          link: { key: "settings", label: "设置", href: "/app/settings", active: false, testId: "nav-settings", icon: <Glyph name="settings" /> },
        },
      ],
    },
  ],
};

/** 与 iconModel 相同,只是「设置」没有图标 → 必须退回旧窄轨。 */
const partialModel: NavModel = {
  groups: [
    iconModel.groups[0]!,
    {
      key: "admin",
      nodes: [{ kind: "link", link: { key: "settings", label: "设置", href: "/app/settings", active: false, testId: "nav-settings" } }],
    },
  ],
};

const legacyModel: NavModel = {
  groups: [
    {
      key: "main",
      nodes: [
        { kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true, testId: "nav-home" } },
        { kind: "panel", panel: { ...records, icon: undefined, badge: undefined, badgeLabel: undefined } },
      ],
    },
  ],
};

const navigated: string[] = [];

const renderLink: RenderNavLink = ({ href, active, className, testId, onNavigate, children }) => (
  <a
    href={href}
    className={className}
    data-test-id={testId}
    aria-current={active ? "page" : undefined}
    onClick={(event) => {
      onNavigate(event);
      event.preventDefault();
      navigated.push(href);
    }}
  >
    {children}
  </a>
);

/** 全部媒体查询不命中 = 宽档、非手机、未要求减少动态。 */
function stubWideViewport(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: false,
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

function storeCollapsed(): void {
  window.localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify({ wide: true }));
}

function sidebar(model: NavModel, overrides: Partial<SidebarProps> = {}) {
  return (
    <Sidebar
      model={model}
      openPanelId={null}
      onOpenPanel={() => undefined}
      onBack={() => undefined}
      renderLink={renderLink}
      labels={{ navLabel: "主导航", backToMain: "返回" }}
      testId="sidebar"
      {...overrides}
    />
  );
}

function rail(host: ParentNode): HTMLElement {
  return byTestId(host, "sidebar-rail");
}

let view: MountedView | null = null;

beforeEach(() => {
  stubWideViewport();
  navigated.length = 0;
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

describe("navModelHasIcons", () => {
  it("全部顶层节点有图标才算;空模型 / 缺一个都不算", () => {
    expect(navModelHasIcons(iconModel)).toBe(true);
    expect(navModelHasIcons(partialModel)).toBe(false);
    expect(navModelHasIcons(legacyModel)).toBe(false);
    expect(navModelHasIcons({ groups: [] })).toBe(false);
  });
});

describe("展开侧栏:图标与角标", () => {
  it("图标画在文字前,装饰性 aria-hidden;选中项图标用链接档主色(nav-active)", async () => {
    view = await mount(sidebar(iconModel));
    const home = byTestId(view.host, "nav-home");
    const icon = home.querySelector("[data-nav-icon]") as HTMLElement;
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(icon.querySelector("[data-glyph='home']")).toBeTruthy();
    expect(icon.className).toContain("text-nav-active");
    expect(home.className).toContain("bg-nav-active-soft");
    expect(home.className).not.toContain("action-soft");
    expect(icon.className).not.toContain("text-ink-faint");
    // 图标在文字之前(同一个标签槽里的第一个子元素)
    expect(home.firstElementChild?.firstElementChild).toBe(icon);
    expect(home.textContent).toBe("工作台");
    const settingsIcon = byTestId(view.host, "nav-settings").querySelector("[data-nav-icon]") as HTMLElement;
    expect(settingsIcon.className).toContain("text-ink-faint");
  });

  it("分区下钻箭头用 Icon,不是 >", async () => {
    view = await mount(sidebar(iconModel));
    const entry = byTestId(view.host, "nav-records");
    expect(entry.querySelector("[data-part='drill-chevron'] svg")).toBeTruthy();
    expect(entry.textContent).not.toContain(">");
  });

  it("角标药丸 aria-hidden + 行内 sr-only 文案;药丸带弹跳动画类", async () => {
    view = await mount(sidebar(iconModel));
    const entry = byTestId(view.host, "nav-records");
    const pill = entry.querySelector("[data-nav-badge]") as HTMLElement;
    expect(pill.textContent).toBe("3");
    expect(pill.getAttribute("aria-hidden")).toBe("true");
    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("rounded-full");
    expect(pill.className).toContain("easy-nav-badge-pop");
    // 前置分隔:可读名称是「记录, 3 条待处理」而不是「记录3 条待处理」
    expect(entry.querySelector(".sr-only")?.textContent).toBe(", 3 条待处理");
    expect(entry.textContent).toContain("记录");
    expect(entry.getAttribute("data-test-id")).toBe("nav-records");
  });

  it("角标数值变化时重挂(重新触发弹跳)", async () => {
    view = await mount(sidebar(iconModel));
    const before = byTestId(view.host, "nav-records").querySelector("[data-nav-badge]");
    const next: NavModel = {
      groups: [
        { ...iconModel.groups[0]!, nodes: [iconModel.groups[0]!.nodes[0]!, { kind: "panel", panel: { ...records, badge: 4 } }] },
        iconModel.groups[1]!,
      ],
    };
    await view.rerender(sidebar(next));
    const after = byTestId(view.host, "nav-records").querySelector("[data-nav-badge]");
    expect(after?.textContent).toBe("4");
    expect(after).not.toBe(before);
  });

  it("下钻面板里的子项也能带图标", async () => {
    view = await mount(sidebar(iconModel, { openPanelId: "records" }));
    const leaf = byTestId(view.host, "nav-records-a");
    expect(leaf.querySelector("[data-glyph='a']")).toBeTruthy();
  });

  it("旧模型(无图标无角标)的条目 DOM 不变:文字直接是一个 <span>", async () => {
    view = await mount(sidebar(legacyModel));
    const home = byTestId(view.host, "nav-home");
    expect(home.querySelector("[data-nav-icon]")).toBeNull();
    expect(home.querySelector("[data-nav-badge]")).toBeNull();
    expect(home.firstElementChild?.tagName).toBe("SPAN");
    expect(home.firstElementChild?.textContent).toBe("工作台");
    expect(home.firstElementChild?.children).toHaveLength(0);
  });
});

describe("窄轨:图标轨", () => {
  it("全部顶层节点有图标 → 收起态画 36px 图标按钮,test id / aria-current 照旧", async () => {
    storeCollapsed();
    view = await mount(sidebar(iconModel));
    const railNav = byTestId(rail(view.host), "sidebar-rail-nav");
    expect(railNav.getAttribute("aria-label")).toBe("主导航");
    const home = byTestId(railNav, "nav-home");
    expect(home.className).toContain("h-9");
    expect(home.className).toContain("w-9");
    expect(home.getAttribute("aria-current")).toBe("page");
    expect(byTestId(railNav, "nav-settings")).toBeTruthy();
    // 可读名称来自链接里的 sr-only 文字;图标颜色跟随按钮(不自带 hover 色)
    expect(home.querySelector(".sr-only")?.textContent).toBe("工作台");
    expect((home.querySelector("[data-nav-icon]") as HTMLElement).className).not.toContain("text-ink");
    // 节点多时导航区自己滚动
    expect(railNav.className).toContain("overflow-y-auto");
    expect(railNav.className).toContain("min-h-0");
    // 分组分隔 = 一段短细线
    expect(railNav.querySelectorAll("[data-test-id='sidebar-rail-divider']")).toHaveLength(1);
  });

  it("窄轨里角标收成圆点 + sr-only 文案", async () => {
    storeCollapsed();
    view = await mount(sidebar(iconModel));
    const entry = byTestId(rail(view.host), "nav-records");
    const dot = entry.querySelector("[data-nav-badge-dot]") as HTMLElement;
    expect(dot.getAttribute("aria-hidden")).toBe("true");
    expect(dot.className).toContain("size-2");
    expect(dot.textContent).toBe("");
    const srTexts = Array.from(entry.querySelectorAll(".sr-only")).map((node) => node.textContent);
    expect(srTexts).toEqual(["记录", ", 3 条待处理"]);
  });

  it("点窄轨里的分区图标 = 去 firstHref,不下钻", async () => {
    storeCollapsed();
    const onOpenPanel = vi.fn();
    view = await mount(sidebar(iconModel, { onOpenPanel }));
    const entry = byTestId(rail(view.host), "nav-records");
    expect(entry.getAttribute("href")).toBe("/app/records/a");
    await click(entry);
    expect(navigated).toEqual(["/app/records/a"]);
    expect(onOpenPanel).not.toHaveBeenCalled();
  });

  it("窄轨分区图标:链接自己预取分区首页(移入 + 聚焦只一次,窄轨不再重复);普通点击记意图一次,⌘ 点击不记", async () => {
    storeCollapsed();
    const onPrefetch = vi.fn();
    const onIntent = vi.fn();
    view = await mount(
      <NavIntentProvider onPrefetch={onPrefetch} onIntent={onIntent}>
        {sidebar(iconModel, { renderLink: defaultRenderNavLink })}
      </NavIntentProvider>,
    );
    const entry = byTestId(rail(view.host), "nav-records");
    await act(async () => {
      entry.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse", relatedTarget: null }));
      entry.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    expect(onPrefetch).toHaveBeenCalledWith(records.firstHref);
    // 别让 happy-dom 真去导航:冒泡到 document 再拦。
    const swallow = (event: Event) => event.preventDefault();
    document.addEventListener("click", swallow);
    try {
      await act(async () => {
        entry.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, metaKey: true }));
      });
      expect(onIntent).not.toHaveBeenCalled();
      await click(entry);
    } finally {
      document.removeEventListener("click", swallow);
    }
    // 窄轨的 onNavigate 与链接自己都判断意图:同一次点击只记一次。
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith(records.firstHref);
  });

  it("窄轨里有标题的分组以 role=group + 读屏标题命名", async () => {
    storeCollapsed();
    const model: NavModel = { groups: [{ ...iconModel.groups[0], label: "常用" }, ...iconModel.groups.slice(1)] };
    view = await mount(sidebar(model));
    const group = byTestId(rail(view.host), "sidebar-rail-nav").querySelector("[role='group']") as HTMLElement;
    const labelId = group.getAttribute("aria-labelledby") as string;
    expect(document.getElementById(labelId)?.textContent).toBe("常用");
    expect(document.getElementById(labelId)?.className).toContain("sr-only");
  });

  it("图标轨模式下窄轨空白处不再弹窥视浮层(test id 不会出现两份)", async () => {
    storeCollapsed();
    vi.useFakeTimers();
    view = await mount(sidebar(iconModel));
    const Ctor = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
    await act(async () => {
      byTestId(view!.host, "sidebar-rail-peek-zone").dispatchEvent(new Ctor("pointerover", { bubbles: true, relatedTarget: null }));
    });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(view.host.querySelector("[data-test-id='sidebar-peek']")).toBeNull();
    expect(view.host.querySelectorAll("[data-test-id='nav-home']")).toHaveLength(1);
  });

  it("展开态下窄轨里的图标不挂 test id(test id 只在展开层一份)", async () => {
    view = await mount(sidebar(iconModel));
    expect(view.host.querySelectorAll("[data-test-id='nav-home']")).toHaveLength(1);
    expect(rail(view.host).querySelector("[data-test-id='nav-home']")).toBeNull();
  });

  it("减少动态下图标轨照常渲染(选中标记仍在)", async () => {
    installReducedMotion();
    storeCollapsed();
    view = await mount(sidebar(iconModel));
    const railNav = byTestId(rail(view.host), "sidebar-rail-nav");
    expect(byTestId(railNav, "nav-home").getAttribute("aria-current")).toBe("page");
    expect(railNav.querySelectorAll("li > span[aria-hidden]").length).toBeGreaterThan(0);
  });

});

describe("窄轨:图标轨浮层、角标与回退", () => {
  it("悬停 / 聚焦时名称浮层 portal 到 body(fixed 定位,不被滚动区裁掉),离开即收起", async () => {
    storeCollapsed();
    view = await mount(sidebar(iconModel));
    const item = byTestId(rail(view.host), "nav-settings").closest("li") as HTMLElement;
    expect(document.body.querySelector("[role='tooltip']")).toBeNull();
    const Ctor = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
    await act(async () => {
      item.dispatchEvent(new Ctor("pointerover", { bubbles: true, relatedTarget: null }));
    });
    const tip = document.body.querySelector("[role='tooltip']") as HTMLElement;
    expect(tip.textContent).toBe("设置");
    expect(tip.className).toContain("fixed");
    expect(rail(view.host).contains(tip)).toBe(false);
    await act(async () => {
      item.dispatchEvent(new Ctor("pointerout", { bubbles: true, relatedTarget: document.body }));
    });
    expect(document.body.querySelector("[role='tooltip']")).toBeNull();

    await act(async () => {
      byTestId(item, "nav-settings").dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(document.body.querySelector("[role='tooltip']")?.textContent).toBe("设置");
  });

  it("角标 0 / 空串 / false / null 都不画药丸也不画圆点", async () => {
    for (const badge of [0, "", false, null]) {
      const model: NavModel = {
        groups: [
          {
            key: "main",
            nodes: [{ kind: "panel", panel: { ...records, badge, badgeLabel: "0 条待处理" } }],
          },
        ],
      };
      storeCollapsed();
      view = await mount(sidebar(model));
      const railEntry = byTestId(rail(view.host), "nav-records");
      expect(railEntry.querySelector("[data-nav-badge-dot]")).toBeNull();
      expect(railEntry.querySelectorAll(".sr-only")).toHaveLength(1);
      await view.unmount();
      window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
      view = await mount(sidebar(model));
      const entry = byTestId(view.host, "nav-records");
      expect(entry.querySelector("[data-nav-badge]")).toBeNull();
      expect(entry.querySelector(".sr-only")).toBeNull();
      await view.unmount();
      view = null;
    }
  });

  it("有节点缺图标 → 旧窄轨原样(没有图标按钮)", async () => {
    storeCollapsed();
    view = await mount(sidebar(partialModel));
    expect(rail(view.host).querySelector("[data-test-id='sidebar-rail-nav']")).toBeNull();
    expect(rail(view.host).querySelector("a")).toBeNull();
  });

  it("旧模型 → 窄轨只有展开按钮 + 窥视区", async () => {
    storeCollapsed();
    view = await mount(sidebar(legacyModel));
    const railEl = rail(view.host);
    expect(railEl.querySelector("[data-test-id='sidebar-rail-nav']")).toBeNull();
    expect(railEl.children).toHaveLength(2);
    expect(byTestId(railEl, "sidebar-expand")).toBeTruthy();
    expect(byTestId(railEl, "sidebar-rail-peek-zone")).toBeTruthy();
  });
});

describe("手机抽屉:图标与角标", () => {
  it("抽屉里的条目带图标与角标", async () => {
    installReducedMotion(false);
    view = await mount(
      <MobileNav model={iconModel} renderLink={renderLink} testId="admin-mobile-nav" />,
    );
    await click(byTestId(view.host, "admin-mobile-nav-trigger"));
    const drawer = byTestId(document.body, "admin-mobile-nav-drawer");
    expect(byTestId(drawer, "nav-home").querySelector("[data-glyph='home']")).toBeTruthy();
    const entry = byTestId(drawer, "nav-records");
    expect(entry.querySelector("[data-nav-badge]")?.textContent).toBe("3");
    expect(entry.querySelector(".sr-only")?.textContent).toBe(", 3 条待处理");
  });
});
