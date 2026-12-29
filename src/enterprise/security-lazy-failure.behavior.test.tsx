// @vitest-environment happy-dom
/**
 * 用户风险:安全设置的身份验证器分包取不到(部署后旧分包 404、断网)时,页面永远停在「加载中」占位(`aria-busy` 不撤),
 * 没有重试;网络恢复后同一次会话里再进页面也一直卡住,只能整页刷新。
 * 分包导入换成可控的失败 / 成功(失败时 vi.mock 工厂抛错,不缓存,下次导入重新调用工厂)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const control = vi.hoisted(() => ({ fail: true, imports: 0 }));

vi.mock("qrcode", () => ({ default: { toDataURL: () => Promise.resolve("data:image/png;base64,") } }));

vi.mock("./security-totp", async (importOriginal) => {
  control.imports += 1;
  if (control.fail) throw new Error("ChunkLoadError");
  return importOriginal();
});

import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterpriseAccountSecuritySurface, type EnterpriseSecurityPermissions } from "./security-workspace";
import { byTestId, click, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" });
const ROOT = "enterprise-security-settings";
const TOTP_ONLY: EnterpriseSecurityPermissions = { password: false, totpStatus: true, createTotp: true, disableTotp: true, viewPasskeys: false, canRegisterPasskeys: false, canDeletePasskeys: false };

function surface() {
  return (
    <EnterpriseAccountSecuritySurface
      adapter={{
        changePassword: () => Promise.resolve(),
        loadTotpStatus: () => Promise.resolve({ enabled: false }),
        beginTotp: () => Promise.resolve({ secret: "S", otpauthUri: "otpauth://totp/x" }),
        confirmTotp: () => Promise.resolve(),
        disableTotp: () => Promise.resolve(),
      }}
      labels={labels.security}
      permissions={TOTP_ONLY}
    />
  );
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
});

describe("身份验证器分包取不到", () => {
  it("显式失败态(不停在 aria-busy 占位),给出重试与刷新页面;再次进入页面也不卡在占位;重试成功即揭示", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (let visit = 0; visit < 3; visit += 1) {
      view = await mount(surface());
      const failed = await waitFor(view.host, `${ROOT}-totp-part-failed`);
      expect(failed.textContent).toContain(labels.security.partLoadFailed);
      expect(view.host.querySelector("[aria-busy='true']")).toBeNull();
      expect(view.host.querySelector(`[data-test-id='${ROOT}-totp-pending']`)).toBeNull();
      expect(byTestId(view.host, `${ROOT}-totp-part-reload`).textContent).toBe(labels.security.reloadPage);
      if (visit < 2) {
        await view.unmount();
        view = null;
      }
    }
    // 第三次进入:按挂载的自动重试已用尽,不再请求,直接是失败态
    expect(control.imports).toBe(2);
    control.fail = false;
    await click(byTestId(view!.host, `${ROOT}-totp-part-retry`));
    const enable = await waitFor(view!.host, `${ROOT}-totp-enable-btn`);
    expect(enable.textContent).toBe(labels.security.enable);
    expect(view!.host.querySelector(`[data-test-id='${ROOT}-totp-part-failed']`)).toBeNull();
    vi.restoreAllMocks();
  });
});
