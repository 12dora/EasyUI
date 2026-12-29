// @vitest-environment happy-dom
/**
 * 用户风险:Issuer 输入框旁的「发现」按钮曾写死 h-[34px],比当时 36px 的输入框矮 2px,一行两种高度。
 * 现在两者都走尺寸体系:缺省同为 md,ControlSizeProvider 换档时一起换。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ControlSizeProvider } from "../control-size";
import { byTestId, installReducedMotion, mount, type MountedView } from "./behavior-test-utils";
import {
  EnterpriseOidcConfigurationForm,
  type EnterpriseIntegrationConfigurationLabels,
  type EnterpriseOidcConfigurationValue,
} from "./integration-configuration-forms";
import { createEnterpriseLabelCatalog } from "./label-catalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const catalog = createEnterpriseLabelCatalog("en", { appName: "Test", appDescription: "Test" });
const labels: EnterpriseIntegrationConfigurationLabels = {
  ...catalog.access.configuration,
  scopesHint: "Information requested from the sign-in service.",
  scopeOptions: { openid: "Basic identity (required)", profile: "Name and avatar", email: "Email address", dingtalk: "DingTalk user ID" },
};

const settings: EnterpriseOidcConfigurationValue = {
  enabled: true,
  issuer: "https://id.example.com",
  authorizationEndpoint: "",
  tokenEndpoint: "",
  jwksUri: "",
  userinfoEndpoint: "",
  clientId: "example-app",
  hasClientSecret: true,
  scopes: "openid profile",
  redirectBaseUrl: "https://app.example.com",
  redirectUri: "",
  frontendBaseUrl: "",
  serverBaseUrl: "",
};

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Form() {
  return (
    <EnterpriseOidcConfigurationForm
      labels={labels}
      value={settings}
      clientSecret={{ value: "", clear: false }}
      onChange={() => undefined}
      onClientSecretChange={() => undefined}
      onSave={() => undefined}
      onDiscover={() => undefined}
    />
  );
}

function classesOf(element: Element | null): string[] {
  return (element?.getAttribute("class") ?? "").split(/\s+/);
}

describe("OIDC「发现」按钮与 Issuer 输入框同高", () => {
  it("缺省同为 h-8,不再有 h-[34px]", async () => {
    view = await mount(<Form />);
    const discover = byTestId(view.host, "identity-integration-section-discover");
    expect(classesOf(discover)).toContain("h-8");
    expect(classesOf(discover)).not.toContain("h-[34px]");
    expect(classesOf(view.host.querySelector("#enterprise-oidc-issuer"))).toContain("h-8");
  });

  it("ControlSizeProvider 换档时按钮与输入框一起换", async () => {
    view = await mount(
      <ControlSizeProvider size="lg">
        <Form />
      </ControlSizeProvider>,
    );
    expect(classesOf(byTestId(view.host, "identity-integration-section-discover"))).toContain("h-10");
    expect(classesOf(view.host.querySelector("#enterprise-oidc-issuer"))).toContain("h-10");
  });
});
