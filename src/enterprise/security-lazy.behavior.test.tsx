// @vitest-environment happy-dom
/**
 * 用户风险:安全设置的身份验证器 / 通行密钥改成按需分包后,`./enterprise` 首屏又把 `qrcode` 静态带回来;
 * 分包加载期间版面空掉或跳动;服务端渲染(Next app router)碰到 lazy 部件直接报错,或流式输出的标记水合不上。
 * 用例按顺序跑(模块缓存是共享的):先验证「不开第二因素时 qrcode 根本不加载」,再验证占位与揭示。
 */
import { readFileSync } from "node:fs";
import { PassThrough } from "node:stream";

import type { ReactNode } from "react";
import { renderToPipeableStream, renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const { qrcodeEvaluated } = vi.hoisted(() => ({ qrcodeEvaluated: vi.fn() }));

vi.mock("qrcode", () => {
  qrcodeEvaluated();
  return { default: { toDataURL: () => Promise.resolve("data:image/png;base64,") } };
});

import { createEnterpriseLabelCatalog } from "./label-catalog";
import { EnterpriseAccountSecuritySurface, type EnterpriseSecurityAdapter, type EnterpriseSecurityPermissions } from "./security-workspace";
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("zh-CN", { appName: "测试", appDescription: "测试" });
const ROOT = "enterprise-security-settings";

const PASSWORD_ONLY: EnterpriseSecurityPermissions = { password: true, totpStatus: false, createTotp: false, disableTotp: false, viewPasskeys: false, canRegisterPasskeys: false, canDeletePasskeys: false };
const ALL: EnterpriseSecurityPermissions = { password: true, totpStatus: true, createTotp: true, disableTotp: true, viewPasskeys: true, canRegisterPasskeys: true, canDeletePasskeys: true };

function adapter(): EnterpriseSecurityAdapter {
  return {
    changePassword: () => Promise.resolve(),
    loadTotpStatus: () => Promise.resolve({ enabled: false }),
    beginTotp: () => Promise.resolve({ secret: "S", otpauthUri: "otpauth://totp/x" }),
    confirmTotp: () => Promise.resolve(),
    disableTotp: () => Promise.resolve(),
    loadPasskeys: () => Promise.resolve([]),
  };
}

function surface(permissions: EnterpriseSecurityPermissions) {
  return <EnterpriseAccountSecuritySurface adapter={adapter()} labels={labels.security} permissions={permissions} />;
}

/** 等按需分包揭示(冷加载要经模块转换,轮询真实时间)。 */
async function waitFor(host: ParentNode, testId: string, rounds = 100): Promise<HTMLElement> {
  for (let round = 0; round < rounds; round += 1) {
    const found = host.querySelector(`[data-test-id='${testId}']`);
    if (found instanceof HTMLElement) return found;
    await settle(20);
  }
  return byTestId(host, testId);
}

/** 流式服务端渲染,等全部 Suspense 落定后收齐输出(同 Next 对客户端组件的 SSR)。 */
function streamToString(node: ReactNode): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = "";
    const sink = new PassThrough();
    sink.on("data", (chunk: Buffer) => {
      html += chunk.toString("utf8");
    });
    sink.on("end", () => resolve(html));
    const stream = renderToPipeableStream(node, { onAllReady: () => stream.pipe(sink), onShellError: reject, onError: reject });
  });
}

/** 水合期的报错:可恢复错误 + 控制台里与水合有关的那几条。 */
function isHydrationMessage(args: unknown[]): boolean {
  return args.some((arg) => /hydrat|did not match|server rendered/i.test(String(arg)));
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("安全设置第二因素的按需分包", () => {
  it("首屏模块不静态引入身份验证器 / 通行密钥部件", () => {
    for (const file of ["./security-workspace.tsx", "./index.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source, file).not.toMatch(/^import\s+(?!type\b)[^;]*from\s+"\.\/security-(?:totp|passkeys)"/m);
      expect(source, file).not.toMatch(/^export\s+(?!type\b)[^;]*from\s+"\.\/security-(?:totp|passkeys)"/m);
    }
  });

  it("只开密码时不加载 qrcode", async () => {
    installReducedMotion();
    view = await mount(surface(PASSWORD_ONLY));
    await settle(50);
    expect(byTestId(view.host, `${ROOT}-password`)).toBeTruthy();
    expect(view.host.querySelector(`[data-test-id='${ROOT}-totp-pending']`)).toBeNull();
    expect(qrcodeEvaluated).not.toHaveBeenCalled();
  });

  it("服务端渲染(一次性):lazy 部件不报错,输出与加载态同形的占位", () => {
    const html = renderToString(surface(ALL));
    expect(html).toContain(`data-test-id="${ROOT}-totp-pending"`);
    expect(html).toContain(`data-test-id="${ROOT}-passkeys-pending"`);
    expect(html).toContain(labels.security.authenticator);
    expect(html).toContain(labels.security.passkeysTitle);
    expect(html).toContain(labels.security.loading);
  });

  it("流式服务端渲染 + 水合:用全新模块(分包未加载)水合服务端标记,无水合错误,控件可用", async () => {
    installReducedMotion();
    Object.defineProperty(window, "PublicKeyCredential", { value: function PublicKeyCredential() {}, configurable: true });
    Object.defineProperty(navigator, "credentials", { value: {}, configurable: true });
    const host = document.createElement("div");
    const errors: unknown[] = [];
    const consoleError = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      if (isHydrationMessage(args)) errors.push(args);
    });
    let root: { unmount(): void } | null = null;
    const registering: EnterpriseSecurityAdapter = { ...adapter(), beginPasskeyRegistration: () => Promise.resolve({ options: {}, stateToken: "t" }), completePasskeyRegistration: () => Promise.resolve() };
    try {
      const html = await streamToString(<EnterpriseAccountSecuritySurface adapter={registering} labels={labels.security} permissions={ALL} />);
      expect(html).toContain(`data-test-id="${ROOT}-totp"`);
      expect(html).toContain(`data-test-id="${ROOT}-passkeys"`);
      host.innerHTML = html;
      document.body.appendChild(host);
      // 客户端是一份新的模块实例:lazyPart 的分包尚未加载,与真实页面首屏一致
      vi.resetModules();
      const fresh = await import("./security-workspace");
      const { hydrateRoot } = await import("react-dom/client");
      const { act } = await import("react");
      await act(async () => {
        root = hydrateRoot(host, <fresh.EnterpriseAccountSecuritySurface adapter={registering} labels={labels.security} permissions={ALL} />, {
          onRecoverableError: (error) => errors.push(error),
        });
      });
      const enable = await waitFor(host, `${ROOT}-totp-enable-btn`);
      const add = await waitFor(host, `${ROOT}-passkeys-add-btn`);
      expect(errors).toEqual([]);
      // 服务端与水合首帧按「不支持通行密钥」渲染,水合后取到真值才可点
      expect(add.hasAttribute("disabled")).toBe(false);
      await act(async () => enable.click());
      await waitFor(document.body, `${ROOT}-totp-enable-dialog`);
      expect(errors).toEqual([]);
    } finally {
      const { act } = await import("react");
      await act(async () => (root as { unmount(): void } | null)?.unmount());
      host.remove();
      consoleError.mockRestore();
      Reflect.deleteProperty(window, "PublicKeyCredential");
      Reflect.deleteProperty(navigator, "credentials");
    }
  });

  it("客户端揭示真实部件并撤掉占位;此时才加载 qrcode", async () => {
    installReducedMotion();
    view = await mount(surface(ALL));
    const totp = await waitFor(view.host, `${ROOT}-totp-enable-btn`);
    const passkeys = await waitFor(view.host, `${ROOT}-passkeys-title`);
    expect(totp.textContent).toBe(labels.security.enable);
    expect(passkeys.textContent).toBe(labels.security.passkeysTitle);
    expect(view.host.querySelector(`[data-test-id='${ROOT}-totp-pending']`)).toBeNull();
    expect(view.host.querySelector(`[data-test-id='${ROOT}-passkeys-pending']`)).toBeNull();
    expect(qrcodeEvaluated).toHaveBeenCalled();
  });
});
