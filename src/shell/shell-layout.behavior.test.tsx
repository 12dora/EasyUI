// @vitest-environment happy-dom
/**
 * 用户风险:手机首屏被"框架"吃光 —— 顶栏留白按桌面走、内容区上下 24px,
 * 390px 宽的屏幕上正文要滚过 300px 才开始。这些都是纯 class 契约,回归时没有任何报错信号,
 * 所以在这里逐条钉住。AppShell 的挂载行为(顶栏 / 侧栏 / 页脚落点)见 app-shell.behavior.test.tsx。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import {
  APP_SHELL_MAIN_PADDING,
  APP_SHELL_MAIN_PADDING_BOTTOM_VAR,
  APP_SHELL_MAIN_PADDING_TOP_PX,
  APP_SHELL_MAIN_PADDING_TOP_VAR,
  APP_SHELL_MAIN_PADDING_X_VAR,
} from "./AppShell";
import { Topbar } from "./Topbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("Topbar", () => {
  it("手机上收窄内边距与间距;行高两端都是 48px", async () => {
    view = await mount(<Topbar brand={<span>品牌</span>} actions={<span>动作</span>} testId="topbar" />);
    const row = byTestId(view.host, "topbar").firstElementChild as HTMLElement;
    const classes = row.className.split(/\s+/);
    // 手机侧
    expect(classes).toContain("px-3");
    expect(classes).toContain("gap-2");
    // 桌面侧(原值)
    expect(classes).toContain("md:px-5");
    expect(classes).toContain("md:gap-4");
    // 56 → 48:原高度在小屏上太占首屏。
    expect(classes).toContain("h-12");
    expect(classes).not.toContain("h-14");
    // 旧的无断点写法必须消失,否则手机上仍按桌面留白。
    expect(classes).not.toContain("px-5");
    expect(classes).not.toContain("gap-4");
  });

  it("leading 插槽排在品牌之前(汉堡按钮的落点)", async () => {
    view = await mount(
      <Topbar testId="topbar" leading={<button data-test-id="lead" type="button" />} brand={<span data-test-id="brand" />} />,
    );
    const lead = byTestId(view.host, "lead");
    expect(lead.nextElementSibling?.getAttribute("data-test-id")).toBe("brand");
  });

  it("品牌优先:动作组先收缩(可截断项让位);动作组不小于最小内容宽,到底后品牌标题截断", async () => {
    view = await mount(<Topbar testId="topbar" brand={<span data-test-id="brand" />} actions={<span data-test-id="acts" />} />);
    const brandGroup = byTestId(view.host, "topbar-brand").className.split(/\s+/);
    expect(brandGroup).toEqual(expect.arrayContaining(["min-w-0", "max-w-[60%]"]));
    expect(brandGroup).not.toContain("shrink-0");
    const actionsGroup = byTestId(view.host, "topbar-actions").className.split(/\s+/);
    expect(actionsGroup).toEqual(expect.arrayContaining(["flex-1", "shrink-[1000]", "justify-end"]));
    // 不带 min-w-0:动作组最窄到最小内容宽,固定宽的按钮 / 头像 / 紧凑切换器不会被裁掉。
    expect(actionsGroup).not.toContain("min-w-0");
    expect(actionsGroup).not.toContain("shrink-0");
    const actionsNode = byTestId(view.host, "topbar-actions");
    expect(byTestId(actionsNode, "acts")).toBeTruthy();
  });

  it("没有 actions 时不渲染空的动作容器", async () => {
    view = await mount(<Topbar testId="topbar" brand={<span data-test-id="brand" />} />);
    expect(view.host.querySelector("[data-test-id='topbar-actions']")).toBeNull();
  });
});

describe("AppShell 内容列留白", () => {
  it("顶部 12px / 桌面 16px;手机左右 / 底部 16px;md 起左右与底部跟随「行距」变量,三者都有 CSS 变量", () => {
    const classes = APP_SHELL_MAIN_PADDING.split(/\s+/);
    // 左右:手机 16;md / xl 读 --ui-shell-px / --ui-shell-px-xl(紧凑 16 / 24、宽松 24 / 32),不再有 2xl/3xl 台阶。
    expect(classes).toEqual(expect.arrayContaining(["px-4", `md:px-[var(${APP_SHELL_MAIN_PADDING_X_VAR})]`]));
    for (const legacy of ["md:px-6", "xl:px-8", "md:px-10", "2xl:px-12", "3xl:px-16"]) expect(classes).not.toContain(legacy);
    expect(APP_SHELL_MAIN_PADDING_X_VAR).toBe("--app-shell-main-px");
    expect(classes).toEqual(
      expect.arrayContaining([
        `[${APP_SHELL_MAIN_PADDING_X_VAR}:16px]`,
        `md:[${APP_SHELL_MAIN_PADDING_X_VAR}:var(--ui-shell-px,24px)]`,
        `xl:[${APP_SHELL_MAIN_PADDING_X_VAR}:var(--ui-shell-px-xl,32px)]`,
      ]),
    );
    // 顶部留白走 CSS 变量,<main> 里的吸顶页头用同一个变量对齐,不再各自抄断点。
    expect(APP_SHELL_MAIN_PADDING_TOP_VAR).toBe("--app-shell-main-pt");
    expect(classes).toContain(`[${APP_SHELL_MAIN_PADDING_TOP_VAR}:12px]`);
    expect(classes).toContain(`md:[${APP_SHELL_MAIN_PADDING_TOP_VAR}:16px]`);
    expect(classes).toContain(`pt-[var(${APP_SHELL_MAIN_PADDING_TOP_VAR})]`);
    expect(APP_SHELL_MAIN_PADDING_TOP_PX).toEqual({ base: 12, md: 16 });
    // 底部留白:手机 16;md 起读 --ui-shell-pb(紧凑 16、宽松 24),并以变量形式给页脚出血用。
    expect(APP_SHELL_MAIN_PADDING_BOTTOM_VAR).toBe("--app-shell-main-pb");
    expect(classes).toEqual(
      expect.arrayContaining([
        "pb-4",
        `md:pb-[var(${APP_SHELL_MAIN_PADDING_BOTTOM_VAR})]`,
        `[${APP_SHELL_MAIN_PADDING_BOTTOM_VAR}:16px]`,
        `md:[${APP_SHELL_MAIN_PADDING_BOTTOM_VAR}:var(--ui-shell-pb,24px)]`,
      ]),
    );
    expect(classes).not.toContain("md:pb-8");
    // 旧的上下同值写法必须消失,否则顶部仍是 16 / 32px。
    for (const legacy of ["py-4", "md:py-8", "py-6", "md:py-12", "md:pt-8"]) expect(classes).not.toContain(legacy);
  });
});
