// @vitest-environment happy-dom
/**
 * 用户风险:侧栏里两块业务(学员自己的考试 / 管理侧的题库与阅卷)只靠一条分隔线隔开时,
 * 用户读不出"线的上下是两回事",只会觉得菜单很长。分组标题必须在桌面侧栏与手机抽屉
 * **同时**出现,而且不能把条目挪出原来的列表(否则选中标记与内边距全乱)。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MobileNav } from "./MobileNav";
import { Sidebar } from "./Sidebar";
import type { NavModel, RenderNavLink } from "./nav-model";
import { SIDEBAR_STORAGE_KEY } from "./sidebar-state";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

const model: NavModel = {
  groups: [
    { key: "main", testId: "nav-group-main", nodes: [{ kind: "link", link: { key: "home", label: "工作台", href: "/app", active: true, testId: "nav-home" } }] },
    {
      key: "learner",
      label: "我的学习",
      testId: "nav-group-learner",
      nodes: [{ kind: "link", link: { key: "my-exams", label: "我的考试", href: "/app/my-exams", active: false, testId: "nav-my-exams" } }],
    },
    {
      key: "manage",
      label: "考试管理",
      testId: "nav-group-manage",
      divider: true,
      nodes: [{ kind: "link", link: { key: "banks", label: "题库", href: "/app/question-banks", active: false, testId: "nav-banks" } }],
    },
  ],
};

const renderLink: RenderNavLink = ({ href, className, testId, onNavigate, children }) => (
  <a href={href} className={className} data-test-id={testId} onClick={onNavigate}>
    {children}
  </a>
);

// 侧栏收起静止时不渲染展开层导航;这里只关心分组标题,两档都固定为展开。
beforeEach(() => {
  window.localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify({ wide: false, narrow: false }));
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

describe("NavGroup 分组标题", () => {
  it("桌面侧栏:有标题的分组画出小标题,没标题的分组一个字都不多", async () => {
    view = await mount(
      <Sidebar model={model} openPanelId={null} onOpenPanel={() => undefined} onBack={() => undefined} renderLink={renderLink} />,
    );
    expect(byTestId(view.host, "nav-group-learner-label").textContent).toBe("我的学习");
    expect(byTestId(view.host, "nav-group-manage-label").textContent).toBe("考试管理");
    expect(view.host.querySelector("[data-test-id='nav-group-main-label']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='nav-group-main']")).toBeNull();
  });

  it("标题只是条目列表上方的一行,条目仍在同一个 <ol> 里", async () => {
    view = await mount(
      <Sidebar model={model} openPanelId={null} onOpenPanel={() => undefined} onBack={() => undefined} renderLink={renderLink} />,
    );
    const group = byTestId(view.host, "nav-group-learner");
    const label = byTestId(view.host, "nav-group-learner-label");
    expect(group.firstElementChild).toBe(label);
    expect(label.nextElementSibling?.tagName).toBe("OL");
    expect(group.querySelectorAll("ol > li").length).toBe(1);
  });

  it("分隔线画在标题之上,不会夹在标题与它的条目之间", async () => {
    view = await mount(
      <Sidebar model={model} openPanelId={null} onOpenPanel={() => undefined} onBack={() => undefined} renderLink={renderLink} />,
    );
    const group = byTestId(view.host, "nav-group-manage");
    expect(group.className).toContain("border-t");
    const label = byTestId(view.host, "nav-group-manage-label");
    expect(label.className).not.toContain("border-t");
    // 标题走套件的 eyebrow(12px 排版下限),不自带一档更小的字号。
    expect(label.className).toContain("eyebrow");
    expect((group.querySelector("ol") as HTMLElement).className).not.toContain("border-t");
  });

  it("手机抽屉读同一份模型,标题一样出现", async () => {
    view = await mount(<MobileNav variant="trigger" model={model} renderLink={renderLink} testId="admin-mobile-nav" />);
    await click(byTestId(view.host, "admin-mobile-nav-trigger"));
    const drawer = document.body.querySelector("[data-test-id='admin-mobile-nav-drawer']");
    if (!drawer) throw new Error("drawer did not open");
    expect(byTestId(drawer, "nav-group-learner-label").textContent).toBe("我的学习");
    expect(byTestId(drawer, "nav-group-manage-label").textContent).toBe("考试管理");
  });

  it("分组以 role=group + aria-labelledby 指向标题(读屏把标题读成这组链接的名称)", async () => {
    view = await mount(<Sidebar model={model} openPanelId={null} onOpenPanel={() => undefined} onBack={() => undefined} renderLink={renderLink} />);
    const group = byTestId(view.host, "nav-group-learner");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-labelledby")).toBe(byTestId(view.host, "nav-group-learner-label").id);
  });
});

const panelModel: NavModel = {
  groups: [
    {
      key: "main",
      nodes: [
        {
          kind: "panel",
          panel: {
            id: "settings",
            label: "设置",
            active: true,
            firstHref: "/app/settings/users",
            testId: "nav-settings",
            viewTestId: "nav-settings-view",
            groups: [
              {
                key: "org",
                label: "组织",
                testId: "nav-settings-org",
                items: [{ key: "users", label: "成员", href: "/app/settings/users", active: true, testId: "nav-users" }],
              },
              {
                key: "system",
                label: "系统",
                testId: "nav-settings-system",
                items: [
                  { key: "audit", label: "审计日志", href: "/app/settings/audit", active: false, testId: "nav-audit" },
                  { key: "backup", label: "备份", href: "/app/settings/backup", active: false, testId: "nav-backup" },
                ],
              },
            ],
          },
        },
      ],
    },
  ],
};

describe("NavPanel 小节(groups)", () => {
  it("桌面侧栏下钻:每节标题 + 本节链接,role=group 以标题命名", async () => {
    view = await mount(
      <Sidebar model={panelModel} openPanelId="settings" onOpenPanel={() => undefined} onBack={() => undefined} renderLink={renderLink} />,
    );
    const system = byTestId(view.host, "nav-settings-system");
    expect(system.getAttribute("role")).toBe("group");
    const label = byTestId(view.host, "nav-settings-system-label");
    expect(label.textContent).toBe("系统");
    expect(system.getAttribute("aria-labelledby")).toBe(label.id);
    expect(system.querySelectorAll("ol > li")).toHaveLength(2);
    expect(byTestId(view.host, "nav-settings-org").querySelector("[data-test-id='nav-users']")?.className).toContain("bg-nav-active-soft");
  });

  it("手机抽屉下钻同样分节;顶栏标题取分节里的选中叶子", async () => {
    view = await mount(<MobileNav model={panelModel} renderLink={renderLink} testId="admin-mobile-nav" />);
    expect(byTestId(view.host, "admin-mobile-nav-current").textContent).toBe("成员");
    await click(byTestId(view.host, "admin-mobile-nav-trigger"));
    const drawer = document.body.querySelector("[data-test-id='admin-mobile-nav-drawer']");
    if (!drawer) throw new Error("drawer did not open");
    await click(byTestId(drawer, "nav-settings"));
    expect(byTestId(drawer, "nav-settings-org-label").textContent).toBe("组织");
    expect(byTestId(drawer, "nav-settings-system").querySelectorAll("li")).toHaveLength(2);
  });
});
