// @vitest-environment happy-dom
/**
 * 用户风险:390px 的顶栏放不下"地球 + 铃铛 + 头像"三个入口,挤到品牌标题只剩两三个字。
 * 手机上语言切换要搬进用户菜单 —— 但如果搬的时候丢了 role/aria-checked 或者换了 test id,
 * 读屏用户就听不出当前语言,宿主 e2e 也会静默失效;反过来桌面上要是被顺手改成菜单项,
 * 所有桌面用户的切换路径就变了。这里把两侧各自的形态钉死。
 */
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { byTestId, click, mount, type MountedView } from "./behavior-test-utils";
import type { ShellActionsPlacement } from "../shell/AppShell";
import type { EnterpriseLinkRenderer, EnterpriseShellLabels } from "./models";
import { EnterpriseTopbarActions } from "./topbar-actions";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");

/** 视口 mock:只有共享 hook 的手机断点按 `phone` 回答,其余查询(减少动效等)一律 false。 */
function installViewport(phone: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query === PHONE_MEDIA_QUERY,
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

const labels: EnterpriseShellLabels = {
  switchLanguage: "切换语言",
  notifications: "通知",
  notificationsEmpty: "暂无通知",
  notificationsLoadFailed: "加载失败",
  notificationsClearAll: "全部清除",
  notificationsViewAll: "查看全部",
  notificationsDismiss: "忽略",
  userMenu: "账户菜单",
  securitySettings: "安全设置",
  logout: "退出登录",
  loggingOut: "退出中",
};

const renderLink: EnterpriseLinkRenderer = ({ href, className, testId, role, children }) => (
  <a href={href} className={className} role={role} data-test-id={testId}>
    {children}
  </a>
);

const localeOptions = [
  { code: "zh-CN", label: "简体中文" },
  { code: "en", label: "English" },
] as const;

function renderActions(onLocaleChange: (locale: string) => void = () => undefined, placement?: ShellActionsPlacement) {
  return (
    <EnterpriseTopbarActions
      placement={placement}
      locale="zh-CN"
      localeOptions={localeOptions}
      onLocaleChange={onLocaleChange}
      labels={labels}
      notifications={{ items: [], viewAllHref: "/notifications" }}
      user={{ name: "张三", identity: "管理员", permissionSummary: "3 项权限" }}
      securityHref="/security"
      renderLink={renderLink}
      onLogout={() => undefined}
    />
  );
}

function classesOf(node: Element | null | undefined): string[] {
  if (!(node instanceof HTMLElement)) throw new Error("节点不存在");
  return node.className.split(/\s+/);
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
});

describe("EnterpriseTopbarActions — 桌面", () => {
  it("语言切换仍是顶栏上的独立入口,用户菜单里没有它", async () => {
    installViewport(false);
    view = await mount(renderActions());
    const switcher = byTestId(view.host, "admin-topbar-actions-language-switcher");
    await click(switcher.querySelector("button") as HTMLElement);
    const option = byTestId(view.host, "admin-topbar-actions-language-option-en");
    expect(option.getAttribute("role")).toBe("menuitemradio");
    expect(byTestId(view.host, "admin-topbar-actions-language-option-zh-CN").getAttribute("aria-checked")).toBe("true");
    // 桌面独立菜单的行样式保持原样(圆角 + px-3 py-2)。
    expect(option.className).toContain("rounded");

    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-menu-language']")).toBeNull();
    expect(byTestId(view.host, "admin-topbar-actions-user-menu-security")).toBeTruthy();
  });

  it("菜单内无焦点项时按 ↑ 落到最后一项", async () => {
    installViewport(false);
    view = await mount(renderActions());
    const switcher = byTestId(view.host, "admin-topbar-actions-language-switcher");
    await click(switcher.querySelector("button") as HTMLElement);
    const last = byTestId(view.host, "admin-topbar-actions-language-option-en");
    const menu = last.parentElement as HTMLElement;
    (document.activeElement as HTMLElement | null)?.blur();
    const up = new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true });
    await act(async () => { menu.dispatchEvent(up); });
    expect(up.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it("通知弹层的桌面定宽没有变", async () => {
    installViewport(false);
    view = await mount(renderActions());
    await click(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLElement);
    const classes = classesOf(byTestId(view.host, "admin-topbar-actions-notifications-menu"));
    expect(classes).toContain("w-75");
    expect(classes).toContain("shadow-raised");
    expect(classes).not.toContain("shadow-lg");
    expect(classes).toContain("absolute");
    expect(classes).toContain("right-0");
    // 36px 按钮 + 4px 间隙。
    expect(classes).toContain("top-10");
    expect(classes).not.toContain("top-11");
    // 桌面上不许出现无断点的 fixed —— 那会让弹层脱离顶栏锚点。
    expect(classes).not.toContain("fixed");
  });
});

describe("EnterpriseTopbarActions — 弹层阴影", () => {
  it("用户菜单用统一的 raised 阴影,不再有手写阴影值", async () => {
    installViewport(false);
    view = await mount(renderActions());
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    const classes = classesOf(byTestId(view.host, "admin-topbar-actions-user-menu"));
    expect(classes).toContain("shadow-raised");
    expect(classes.some((name) => name.startsWith("shadow-["))).toBe(false);
  });
});

describe("EnterpriseTopbarActions — 手机", () => {
  it("顶栏不再有独立语言入口,铃铛与头像照旧", async () => {
    installViewport(true);
    view = await mount(renderActions());
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-language-switcher']")).toBeNull();
    const trigger = byTestId(view.host, "admin-topbar-actions-user-trigger");
    expect(trigger.getAttribute("aria-label")).toBe("账户菜单");
    // < sm 触发器盒子 = 32px 头像,触控命中区由 easy-hit 补到 44px;sm 起仍是 h-9 带内边距。
    const classes = trigger.className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["h-9", "easy-hit", "max-sm:h-8", "max-sm:px-0"]));
    expect(trigger.className).not.toContain("min-w-9");
    const bell = byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLElement;
    expect(bell.className.split(/\s+/)).toEqual(expect.arrayContaining(["easy-hit", "h-9", "w-9", "max-sm:h-8", "max-sm:w-8"]));
    expect(trigger.className).not.toContain("max-md:h-10");
    expect(byTestId(view.host, "admin-topbar-actions-user-avatar")).toBeTruthy();
  });

  it("手机顶栏只剩头像:姓名/身份 < sm 隐藏,sm 起身份也单行截断,不会把顶栏撑宽", async () => {
    installViewport(true);
    view = await mount(renderActions());
    const identity = classesOf(byTestId(view.host, "admin-topbar-actions-user-identity"));
    expect(identity).toEqual(expect.arrayContaining(["hidden", "sm:flex"]));
    expect(classesOf(byTestId(view.host, "admin-topbar-actions-user-role"))).toEqual(expect.arrayContaining(["truncate", "max-w-37.5"]));
  });

  it("语言项落在用户菜单里,role/aria/test id 与桌面一致且可切换", async () => {
    installViewport(true);
    const picked: string[] = [];
    view = await mount(renderActions((locale) => picked.push(locale)));
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));

    const section = byTestId(view.host, "admin-topbar-actions-user-menu-language");
    expect(section.textContent).toContain("切换语言");
    const current = byTestId(view.host, "admin-topbar-actions-language-option-zh-CN");
    expect(section.contains(current)).toBe(true);
    expect(current.getAttribute("role")).toBe("menuitemradio");
    expect(current.getAttribute("aria-checked")).toBe("true");

    const english = byTestId(view.host, "admin-topbar-actions-language-option-en");
    expect(english.getAttribute("aria-checked")).toBe("false");
    await click(english);
    expect(picked).toEqual(["en"]);
    // 切换后菜单收起,避免停在半开状态挡住内容。
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-menu']")).toBeNull();
  });

  it("弹层在手机上改成相对视口定位,不会从右锚点溢出到屏幕外", async () => {
    installViewport(true);
    view = await mount(renderActions());

    // 锚点是铃铛按钮那层 relative,不是视口右缘:只放宽宽度反而会把左边推出屏幕。
    // 手机上改成 fixed + right-3 + top-12(顶栏 h-12 正下方),宽度取 min(300, 视口-24)。
    await click(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLElement);
    const notifications = classesOf(byTestId(view.host, "admin-topbar-actions-notifications-menu"));
    expect(notifications).toContain("max-md:fixed");
    expect(notifications).toContain("max-md:right-3");
    expect(notifications).toContain("max-md:left-auto");
    expect(notifications).toContain("max-md:top-12");
    expect(notifications).not.toContain("max-md:top-14");
    expect(notifications).toContain("max-md:w-[min(300px,calc(100vw-24px))]");
    // 旧的「只放宽宽度」写法必须消失,它正是溢出的来源。
    expect(notifications).not.toContain("max-md:max-w-[360px]");
    expect(notifications).not.toContain("max-md:w-[calc(100vw-24px)]");
    // 桌面侧原值仍在。
    expect(notifications).toContain("w-75");
    expect(notifications).toContain("absolute");
    expect(notifications).toContain("right-0");

    // 用户菜单只有下限宽度,权限摘要可能把它撑过屏宽,同样相对视口定位 + 封顶。
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    const userMenu = classesOf(byTestId(view.host, "admin-topbar-actions-user-menu"));
    expect(userMenu).toContain("max-md:fixed");
    expect(userMenu).toContain("max-md:right-3");
    expect(userMenu).toContain("max-md:left-auto");
    expect(userMenu).toContain("max-md:top-12");
    expect(userMenu).not.toContain("max-md:top-14");
    expect(userMenu).toContain("max-md:max-w-[calc(100vw-24px)]");
    expect(userMenu).toContain("min-w-50");
  });

  it("没有 user 时保留独立的语言入口 —— 否则手机上语言切换无处可去", async () => {
    installViewport(true);
    const picked: string[] = [];
    view = await mount(
      <EnterpriseTopbarActions
        locale="zh-CN"
        localeOptions={localeOptions}
        onLocaleChange={(locale) => picked.push(locale)}
        labels={labels}
        renderLink={renderLink}
      />,
    );
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user']")).toBeNull();
    const switcher = byTestId(view.host, "admin-topbar-actions-language-switcher");
    await click(switcher.querySelector("button") as HTMLElement);
    const english = byTestId(view.host, "admin-topbar-actions-language-option-en");
    expect(english.getAttribute("role")).toBe("menuitemradio");
    await click(english);
    expect(picked).toEqual(["en"]);
  });
});

/**
 * 桌面没有顶栏后,同一组入口挂在侧栏底部("sidebar")或收起后的 44px 窄轨("rail")。
 * 风险:语言入口没有地方放而丢失;弹层沿用顶栏的「右上角向下」定位,在侧栏底部会弹出屏幕;
 * 窄轨里塞进姓名把 44px 撑破。这些位置只在桌面渲染,视口一律按桌面 mock。
 */
describe("EnterpriseTopbarActions — 侧栏底部", () => {
  it("侧栏 ⇄ 窄轨切换只挪位置:铃铛按钮还是同一个 DOM 节点(不卸载重挂)", async () => {
    installViewport(false);
    view = await mount(renderActions(undefined, "sidebar"));
    const bell = byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button");
    const user = byTestId(view.host, "admin-topbar-actions-user");
    expect(bell).not.toBeNull();
    await view.rerender(renderActions(undefined, "rail"));
    expect(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button")).toBe(bell);
    expect(byTestId(view.host, "admin-topbar-actions-user")).toBe(user);
    await view.rerender(renderActions(undefined, "sidebar"));
    expect(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button")).toBe(bell);
  });

  it("一行:用户在前占满剩余宽度、铃铛在后;头像在姓名左边且姓名可截断", async () => {
    installViewport(false);
    view = await mount(renderActions(undefined, "sidebar"));
    const root = byTestId(view.host, "admin-topbar-actions");
    expect(root.getAttribute("data-placement")).toBe("sidebar");
    expect(classesOf(root)).not.toContain("flex-col");
    // 内边距只由侧栏底部区域给;这里再叠一层会让整行比侧栏内容窄一圈、通知弹层离侧栏边缘 16px。
    expect(classesOf(root).some((name) => /^(px|py|p)-/.test(name))).toBe(false);
    const user = byTestId(view.host, "admin-topbar-actions-user");
    const bell = byTestId(view.host, "admin-topbar-actions-notifications");
    expect(Array.from(root.children)).toEqual([user, bell]);
    expect(classesOf(user)).toContain("flex-1");
    expect(classesOf(user)).toContain("min-w-0");

    const trigger = byTestId(view.host, "admin-topbar-actions-user-trigger");
    expect(classesOf(trigger)).toContain("w-full");
    expect(classesOf(trigger)).toContain("hover:bg-ink/[0.04]");
    const avatar = byTestId(view.host, "admin-topbar-actions-user-avatar");
    const identity = byTestId(view.host, "admin-topbar-actions-user-identity");
    expect(trigger.firstElementChild).toBe(avatar);
    expect(avatar.nextElementSibling).toBe(identity);
    // 侧栏上身份块始终可见(不是顶栏那种 hidden sm:flex),且不再限制 150px。
    expect(classesOf(identity)).not.toContain("hidden");
    expect(classesOf(byTestId(view.host, "admin-topbar-actions-user-name"))).toContain("truncate");
    expect(classesOf(byTestId(view.host, "admin-topbar-actions-user-name"))).not.toContain("max-w-37.5");
    expect(classesOf(byTestId(view.host, "admin-topbar-actions-user-role"))).toContain("truncate");
  });

  it("语言项在用户菜单里且可切换;独立语言入口不存在", async () => {
    installViewport(false);
    const picked: string[] = [];
    view = await mount(renderActions((locale) => picked.push(locale), "sidebar"));
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-language-switcher']")).toBeNull();
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    const section = byTestId(view.host, "admin-topbar-actions-user-menu-language");
    const english = byTestId(view.host, "admin-topbar-actions-language-option-en");
    expect(section.contains(english)).toBe(true);
    expect(english.getAttribute("role")).toBe("menuitemradio");
    expect(byTestId(view.host, "admin-topbar-actions-language-option-zh-CN").getAttribute("aria-checked")).toBe("true");
    await click(english);
    expect(picked).toEqual(["en"]);
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-menu']")).toBeNull();
  });

  it("用户菜单向上弹、左对齐;通知弹到侧栏右侧、底边对齐", async () => {
    installViewport(false);
    view = await mount(renderActions(undefined, "sidebar"));
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    const userMenu = classesOf(byTestId(view.host, "admin-topbar-actions-user-menu"));
    expect(userMenu).toContain("absolute");
    expect(userMenu).toContain("bottom-[calc(100%+6px)]");
    expect(userMenu).toContain("left-0");
    expect(userMenu).not.toContain("right-0");
    expect(userMenu.some((name) => name.startsWith("top-") || name.startsWith("max-md:"))).toBe(false);

    await click(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLElement);
    // 同一时刻只开一个弹层。
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-menu']")).toBeNull();
    const notifications = classesOf(byTestId(view.host, "admin-topbar-actions-notifications-menu"));
    expect(notifications).toContain("absolute");
    expect(notifications).toContain("bottom-0");
    expect(notifications).toContain("left-[calc(100%+16px)]");
    expect(notifications).toContain("w-75");
    expect(notifications).not.toContain("right-0");
    expect(notifications.some((name) => name.startsWith("top-") || name.startsWith("max-md:"))).toBe(false);
  });

  it("侧栏收起 / 展开时实例保留,但开着的弹层随摆放位置变化收起", async () => {
    installViewport(false);
    view = await mount(renderActions(undefined, "sidebar"));
    const rootBefore = byTestId(view.host, "admin-topbar-actions");
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-menu']")).not.toBeNull();

    await view.rerender(renderActions(undefined, "rail"));
    const rootAfter = byTestId(view.host, "admin-topbar-actions");
    expect(rootAfter).toBe(rootBefore);
    expect(rootAfter.getAttribute("data-placement")).toBe("rail");
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-menu']")).toBeNull();

    await click(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLElement);
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-notifications-menu']")).not.toBeNull();
    await view.rerender(renderActions(undefined, "sidebar"));
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-notifications-menu']")).toBeNull();
  });
});

describe("EnterpriseTopbarActions — 窄轨", () => {
  it("竖排:铃铛在上、头像在下,36px 头像按钮里没有姓名", async () => {
    installViewport(false);
    view = await mount(renderActions(undefined, "rail"));
    const root = byTestId(view.host, "admin-topbar-actions");
    expect(root.getAttribute("data-placement")).toBe("rail");
    expect(classesOf(root)).toContain("flex-col");
    expect(classesOf(root)).toContain("items-center");
    const bell = byTestId(view.host, "admin-topbar-actions-notifications");
    const user = byTestId(view.host, "admin-topbar-actions-user");
    expect(Array.from(root.children)).toEqual([bell, user]);

    const trigger = byTestId(view.host, "admin-topbar-actions-user-trigger");
    expect(classesOf(trigger)).toEqual(expect.arrayContaining(["h-9", "w-9", "justify-center"]));
    expect(trigger.getAttribute("aria-label")).toBe("账户菜单");
    expect(trigger.getAttribute("title")).toBe("张三");
    expect(byTestId(view.host, "admin-topbar-actions-user-avatar")).toBeTruthy();
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-user-identity']")).toBeNull();
    expect(view.host.querySelector("[data-test-id='admin-topbar-actions-language-switcher']")).toBeNull();
  });

  it("语言项在用户菜单里;两个弹层都弹到窄轨右侧、底边对齐", async () => {
    installViewport(false);
    view = await mount(renderActions(undefined, "rail"));
    await click(byTestId(view.host, "admin-topbar-actions-user-trigger"));
    expect(byTestId(view.host, "admin-topbar-actions-user-menu-language").contains(byTestId(view.host, "admin-topbar-actions-language-option-en"))).toBe(true);
    const userMenu = classesOf(byTestId(view.host, "admin-topbar-actions-user-menu"));
    expect(userMenu).toEqual(expect.arrayContaining(["absolute", "bottom-0", "left-[calc(100%+8px)]"]));
    expect(userMenu).not.toContain("right-0");

    await click(byTestId(view.host, "admin-topbar-actions-notifications").querySelector("button") as HTMLElement);
    const notifications = classesOf(byTestId(view.host, "admin-topbar-actions-notifications-menu"));
    expect(notifications).toEqual(expect.arrayContaining(["absolute", "bottom-0", "left-[calc(100%+8px)]", "w-75"]));
    expect(notifications).not.toContain("right-0");
    expect(notifications.some((name) => name.startsWith("top-") || name.startsWith("max-md:"))).toBe(false);
  });

  it("没有 user 时语言入口独立保留,弹层同样弹到右侧", async () => {
    installViewport(false);
    view = await mount(
      <EnterpriseTopbarActions placement="rail" locale="zh-CN" localeOptions={localeOptions} onLocaleChange={() => undefined} labels={labels} renderLink={renderLink} />,
    );
    await click(byTestId(view.host, "admin-topbar-actions-language-switcher").querySelector("button") as HTMLElement);
    const menu = classesOf(byTestId(view.host, "admin-topbar-actions-language-menu"));
    expect(menu).toEqual(expect.arrayContaining(["absolute", "bottom-0", "left-[calc(100%+8px)]"]));
    expect(menu).not.toContain("right-0");
  });
});
