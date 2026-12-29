// @vitest-environment happy-dom
/**
 * User risk: a failed connection test that hides the server's own reason ("颁发者地址无法访问") behind
 * a generic "操作失败" leaves the admin guessing. The library fallback must show a server 4xx reason when
 * there is one, and keep its own sentence when the server only sent filler.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../behavior-test-utils";
import { createEnterpriseLabelCatalog } from "../label-catalog";
import type { EnterpriseAccessSettingsAdapter } from "./types";
import { useIdentitySettings, type IdentitySettings } from "./use-identity-settings";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" }).access.configuration;
let view: MountedView | null = null;

const OIDC = {
  enabled: true,
  issuer: "https://id.example.com",
  authorizationEndpoint: "",
  tokenEndpoint: "",
  jwksUri: "",
  userinfoEndpoint: "",
  clientId: "example-app",
  hasClientSecret: true,
  scopes: "openid",
  redirectBaseUrl: "https://app.example.com",
  redirectUri: "",
  frontendBaseUrl: "",
  serverBaseUrl: "",
};

async function failedConnectionTest(rejection: unknown): Promise<IdentitySettings["result"]> {
  const adapter = {
    loadOidcSettings: vi.fn().mockResolvedValue(OIDC),
    testIdentityConnection: vi.fn().mockRejectedValue(rejection),
  } as unknown as EnterpriseAccessSettingsAdapter;
  const ref = { current: undefined as unknown as IdentitySettings };
  function Probe() {
    ref.current = useIdentitySettings({ adapter, labels, feedbackMode: "inline" });
    return null;
  }
  await view?.unmount();
  view = await mount(<Probe />);
  await settle();
  await act(async () => {
    await ref.current.testConnection();
  });
  await settle();
  return ref.current.result;
}

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("access settings — failure copy", () => {
  it("shows the server's 4xx reason for a rejected connection test", async () => {
    expect(await failedConnectionTest({ status: 400, detail: { message: "颁发者地址无法访问" } })).toEqual({
      ok: false,
      message: "颁发者地址无法访问",
    });
  });

  it("keeps the library fallback when the server only sent filler or the failure is not an HTTP error", async () => {
    expect(await failedConnectionTest({ status: 400, detail: { message: "操作失败" } })).toEqual({ ok: false, message: labels.operationFailed });
    expect(await failedConnectionTest(new Error("timeout"))).toEqual({ ok: false, message: labels.operationFailed });
  });
});
