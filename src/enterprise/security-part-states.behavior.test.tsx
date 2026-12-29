// @vitest-environment happy-dom
/**
 * 用户风险:
 * - 自行拼装安全设置文案对象的宿主没给分包失败态的两键,失败态出现无名的「刷新页面」按钮;
 * - toast 模式下占位里加载中的「重试」可被 Tab 聚焦,键盘用户停在一个点了没用、随即消失的按钮上;
 * - 通行密钥「重试」随取数开始 / 结束出现转圈而变宽变窄,标题行在临界宽度来回换行。
 * 分包导入固定失败(vi.mock 工厂抛错),失败态由真实的 `EnterpriseAccountSecuritySurface` 渲染。
 */
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("qrcode", () => ({ default: { toDataURL: () => Promise.resolve("data:image/png;base64,") } }));

vi.mock("./security-totp", () => {
  throw new Error("ChunkLoadError");
});

import { createEnterpriseLabelCatalog } from "./label-catalog";
import { PasskeysPlaceholder, PasskeysRefreshButton, SECURITY_PART_LABEL_CATALOG, TotpPlaceholder } from "./security-part-states";
import { EnterpriseAccountSecuritySurface, type EnterpriseSecurityAdapter, type EnterpriseSecurityOperationsLabels, type EnterpriseSecurityPermissions } from "./security-workspace";
import { byTestId, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = "enterprise-security-settings";
const TOTP_ONLY: EnterpriseSecurityPermissions = { password: false, totpStatus: true, createTotp: true, disableTotp: true, viewPasskeys: false, canRegisterPasskeys: false, canDeletePasskeys: false };

const adapter: EnterpriseSecurityAdapter = {
  changePassword: () => Promise.resolve(),
  loadTotpStatus: () => Promise.resolve({ enabled: false }),
  beginTotp: () => Promise.resolve({ secret: "S", otpauthUri: "otpauth://totp/x" }),
  confirmTotp: () => Promise.resolve(),
  disableTotp: () => Promise.resolve(),
  loadPasskeys: () => Promise.resolve([]),
};

/** 宿主自行拼装、没有分包失败态两键的文案对象。 */
function withoutPartKeys(locale: "zh-CN" | "en"): EnterpriseSecurityOperationsLabels {
  const labels = { ...createEnterpriseLabelCatalog(locale, { appName: "测试", appDescription: "测试" }).security };
  delete labels.partLoadFailed;
  delete labels.reloadPage;
  return labels;
}

async function waitFor(host: ParentNode, testId: string, rounds = 100): Promise<HTMLElement> {
  for (let round = 0; round < rounds; round += 1) {
    const found = host.querySelector(`[data-test-id='${testId}']`);
    if (found instanceof HTMLElement) return found;
    await settle(20);
  }
  return byTestId(host, testId);
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("分包失败态文案", () => {
  it("双语目录两份键一致", () => {
    expect(Object.keys(SECURITY_PART_LABEL_CATALOG.en).sort()).toEqual(Object.keys(SECURITY_PART_LABEL_CATALOG["zh-CN"]).sort());
  });

  it("文案对象没给两键:按 locale 取库内缺省,按钮有名称;宿主给了则用宿主的", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    view = await mount(<EnterpriseAccountSecuritySurface adapter={adapter} labels={withoutPartKeys("en")} permissions={TOTP_ONLY} locale="en" />);
    const failed = await waitFor(view.host, `${ROOT}-totp-part-failed`);
    expect(failed.textContent).toContain("Failed to load");
    expect(byTestId(view.host, `${ROOT}-totp-part-reload`).textContent).toBe("Reload page");
    await view.unmount();

    view = await mount(<EnterpriseAccountSecuritySurface adapter={adapter} labels={withoutPartKeys("zh-CN")} permissions={TOTP_ONLY} />);
    await waitFor(view.host, `${ROOT}-totp-part-failed`);
    expect(byTestId(view.host, `${ROOT}-totp-part-reload`).textContent).toBe("刷新页面");
    await view.unmount();

    const custom = { ...withoutPartKeys("zh-CN"), partLoadFailed: "组件加载失败", reloadPage: "重新载入" };
    view = await mount(<EnterpriseAccountSecuritySurface adapter={adapter} labels={custom} permissions={TOTP_ONLY} locale="en" />);
    const customFailed = await waitFor(view.host, `${ROOT}-totp-part-failed`);
    expect(customFailed.textContent).toContain("组件加载失败");
    expect(byTestId(view.host, `${ROOT}-totp-part-reload`).textContent).toBe("重新载入");
  });
});

const zh = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" }).security;

/** 渲染到真实 DOM(服务端标记即占位的首帧)。 */
function renderMarkup(html: string): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = html;
  return host;
}

describe("toast 模式占位的按钮", () => {
  it("身份验证器占位:加载中的「重试」保留尺寸,但不进 Tab 顺序", () => {
    const host = renderMarkup(renderToString(<TotpPlaceholder adapter={adapter} labels={zh} canLoadStatus canCreate canDisable feedbackMode="toast" testId="totp" />));
    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) {
      expect(button.getAttribute("tabindex")).toBe("-1");
      expect(button.closest("[inert]")).not.toBeNull();
    }
  });

  it("通行密钥占位:「重试」与预留的「添加」都不进 Tab 顺序", () => {
    const host = renderMarkup(renderToString(<PasskeysPlaceholder adapter={adapter} labels={zh} canRegister canDelete feedbackMode="toast" testId="pk" />));
    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    for (const button of buttons) expect(button.closest("[inert]")).not.toBeNull();
    const refresh = host.querySelector("[data-part='passkeys-refresh']");
    expect(refresh?.hasAttribute("inert")).toBe(true);
  });
});

describe("通行密钥「重试」的宽度", () => {
  /** 一个「重试」的结构:隐形的转圈副本(定宽)+ 同格的真按钮。 */
  function structure(html: string) {
    const host = renderMarkup(html);
    const slot = host.querySelector<HTMLElement>("[data-part='passkeys-refresh']")!;
    const [reserve, real] = Array.from(slot.querySelectorAll("button"));
    return { slot, reserve: reserve!, real: real! };
  }

  it("占位、成品空闲(首帧)、成品取数中:都按转圈时的宽度留位,真按钮与留位同格", () => {
    const cases = [
      renderToString(<PasskeysRefreshButton label="重试" busy placeholder />),
      renderToString(<PasskeysRefreshButton label="重试" busy={false} testId="pk-refresh" />),
      renderToString(<PasskeysRefreshButton label="重试" busy testId="pk-refresh" />),
    ];
    for (const html of cases) {
      const { slot, reserve, real } = structure(html);
      expect(slot.className).toContain("inline-grid");
      expect(reserve.getAttribute("aria-busy")).toBe("true");
      expect(reserve.querySelector("[data-part='spinner']")).not.toBeNull();
      expect(reserve.closest(".invisible")?.getAttribute("aria-hidden")).toBe("true");
      expect(reserve.getAttribute("tabindex")).toBe("-1");
      expect(real.className).toContain("col-start-1");
      expect(real.className).toContain("row-start-1");
      expect(reserve.parentElement!.className).toContain("col-start-1");
    }
  });

  it("成品的「重试」可聚焦、可操作;占位的不可", async () => {
    const onClick = vi.fn();
    view = await mount(<PasskeysRefreshButton label="重试" busy={false} onClick={onClick} testId="pk-refresh" />);
    const button = byTestId(view.host, "pk-refresh");
    expect(button.getAttribute("tabindex")).toBeNull();
    expect(button.closest("[inert]")).toBeNull();
    button.click();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
