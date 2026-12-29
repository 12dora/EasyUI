// @vitest-environment happy-dom
/**
 * 用户风险:宿主让页面占满工作区后,库内设置面的输入框、开关行被拉到工作区那么宽(一千四百多像素),
 * 或者某个设置面的页头被一起限宽、右缘与其它页面对不齐。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

import { SETTINGS_WIDTH_REM } from "../templates/settings-page-template";
import { byTestId, mount, type MountedView } from "./behavior-test-utils";
import { EnterprisePasswordRecoverySurface, EnterpriseSettingsPageFrame } from "./page-frames";
import { ENTERPRISE_SETTINGS_BODY_CLASS, ENTERPRISE_SETTINGS_MEASURE_CLASS, ENTERPRISE_SETTINGS_MEASURE_REM, ENTERPRISE_SETTINGS_ROW_CLASS, EnterpriseSettingsBody } from "./settings-body";
import { EnterpriseSecurityWorkspace, EnterpriseUpstreamHealth } from "./settings-surfaces";
import { EnterprisePermissionDeniedPage } from "./surface-helpers";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HERE = dirname(fileURLToPath(import.meta.url));
/** Tailwind 的 max-w 档(rem);只列用得到的。 */
const TAILWIND_MAX_W_REM: Record<string, number> = { "max-w-3xl": 48, "max-w-5xl": 64 };
/** 每个自带 PageHeader 的设置面:正文都要走 EnterpriseSettingsBody,有几个页面状态就有几处。 */
const SURFACES: Record<string, number> = {
  "general-settings-surface.tsx": 1,
  "notification-settings-surface.tsx": 1,
  "appearance-settings-surface.tsx": 1,
  "settings-surfaces.tsx": 3,
  "surface-helpers.tsx": 1,
};

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

const body = (root: Element) => root.querySelector("[data-part='enterprise-settings-body']") as HTMLElement;
const header = (root: Element) => root.querySelector("[data-part='page-header']") as HTMLElement;

describe("EnterpriseSettingsBody", () => {
  it("0.70:正文栏与页头同宽、不限宽(卡片铺满);readable 框架仍是 64rem 居中", async () => {
    expect(TAILWIND_MAX_W_REM[ENTERPRISE_SETTINGS_MEASURE_CLASS]).toBe(SETTINGS_WIDTH_REM.lg);
    view = await mount(
      <EnterpriseSettingsPageFrame width="readable">
        <EnterpriseSettingsBody>
          <input />
        </EnterpriseSettingsBody>
      </EnterpriseSettingsPageFrame>,
    );
    const column = body(view.host);
    expect(column.className.split(/\s+/)).toEqual(ENTERPRISE_SETTINGS_BODY_CLASS.split(" "));
    expect(column.className).not.toContain("max-w-");
    const frame = byTestId(view.host, "enterprise-settings-page").className.split(/\s+/);
    expect(frame).toContain(ENTERPRISE_SETTINGS_MEASURE_CLASS);
    expect(frame).toContain("mx-auto");
  });

  it("卡片铺满、卡片里成行内容收在 48rem 可读宽(类名数值 = 常量);账号安全的密码 / 两步验证内容都在可读栏里", async () => {
    expect(Number(/max-w-\[(\d+)rem\]/.exec(ENTERPRISE_SETTINGS_ROW_CLASS)?.[1])).toBe(ENTERPRISE_SETTINGS_MEASURE_REM);
    view = await mount(
      <EnterpriseSecurityWorkspace
        labels={{ title: "账号安全", description: "", passwordTitle: "密码", passwordDescription: "", twoFactorTitle: "两步验证", twoFactorDescription: "" }}
        password={<form data-test-id="pw" />}
        twoFactor={<div data-test-id="tf" />}
        testId="sec"
      />,
    );
    for (const id of ["pw", "tf"]) {
      const measure = byTestId(view.host, id).closest("[data-part='enterprise-settings-measure']") as HTMLElement;
      expect(measure.className).toBe(ENTERPRISE_SETTINGS_ROW_CLASS);
      expect(measure.closest("[data-part='card']")).not.toBeNull();
    }
    expect(byTestId(view.host, "sec-password-card").className).not.toContain("max-w-");
  });

  it.each(Object.entries(SURFACES))("%s 的正文走 EnterpriseSettingsBody,自己不另写 max-w", (file, count) => {
    const source = readFileSync(join(HERE, file), "utf8");
    expect(source.match(/<EnterpriseSettingsBody>/g) ?? []).toHaveLength(count);
    expect(source).not.toMatch(/max-w-(?:[2-7]xl|\[\d+rem\])/);
  });

  it("账号安全:页头在正文栏外面,设置分组在里面", async () => {
    view = await mount(
      <EnterpriseSecurityWorkspace
        labels={{ title: "账号安全", description: "", passwordTitle: "密码", passwordDescription: "", twoFactorTitle: "两步验证", twoFactorDescription: "" }}
        password={<button type="button">修改密码</button>}
        testId="sec"
      />,
    );
    const column = body(view.host);
    expect(column.contains(header(view.host))).toBe(false);
    expect(column.contains(byTestId(view.host, "sec-password-card"))).toBe(true);
  });

  it("上游状态:提示与卡片区在正文栏里,页头(刷新)在外面", async () => {
    view = await mount(
      <EnterpriseUpstreamHealth
        labels={{ title: "上游状态", description: "", refresh: "刷新", empty: "暂无", lastChecked: "上次检查", endpoint: "地址" }}
        integrations={[]}
        onRefresh={() => undefined}
        testId="up"
      />,
    );
    const column = body(view.host);
    expect(column.contains(byTestId(view.host, "up-cards"))).toBe(true);
    expect(column.contains(byTestId(view.host, "up-refresh"))).toBe(false);
  });

  it("无权限页:行内提示在正文栏里;整页空状态(toast 模式)不限宽", async () => {
    view = await mount(<EnterprisePermissionDeniedPage title="通用" message="无权限" testId="deny" />);
    expect(body(view.host).contains(byTestId(view.host, "deny-denied"))).toBe(true);
    await view.unmount();
    view = await mount(<EnterprisePermissionDeniedPage title="通用" message="无权限" feedbackMode="toast" testId="deny" />);
    expect(body(view.host)).toBeNull();
  });
});

describe("EnterprisePasswordRecoverySurface 宽度", () => {
  it("非强制:页头与表单卡片都随容器铺满(0.70 起卡片不再收窄)", async () => {
    view = await mount(
      <EnterprisePasswordRecoverySurface title="修改密码" forced={false} forcedNotice="" testId="pwd">
        <form data-test-id="pwd-form" />
      </EnterprisePasswordRecoverySurface>,
    );
    const root = byTestId(view.host, "pwd");
    expect(root.className).not.toContain("max-w-");
    expect(header(root).parentElement).toBe(root);
    const column = root.querySelector("[data-part='password-settings-card']") as HTMLElement;
    expect(column.className.split(/\s+/)).toEqual(["w-full", "min-w-0"]);
    expect(column.contains(byTestId(view.host, "pwd-form"))).toBe(true);
    expect(column.contains(header(root))).toBe(false);
  });

  it("强制:仍是居中的 max-w-sm 窄卡,没有页头", async () => {
    view = await mount(
      <EnterprisePasswordRecoverySurface title="修改密码" forced forcedNotice="必须修改" testId="pwd">
        <form data-test-id="pwd-form" />
      </EnterprisePasswordRecoverySurface>,
    );
    const root = byTestId(view.host, "pwd");
    expect(root.getAttribute("data-enterprise-surface")).toBe("forced-password-recovery");
    expect(root.className).toContain("justify-center");
    expect(header(root)).toBeNull();
    expect((root.firstElementChild as HTMLElement).className).toContain("max-w-sm");
  });
});
