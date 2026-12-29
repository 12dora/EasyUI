// @vitest-environment happy-dom
/**
 * 用户风险:外网里进不去却看到「连不上服务器」、文案不对、没挂 Provider 的宿主被误判为外网。
 */
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { PublicZoneProvider, usePublicZone } from "./context";
import { PUBLIC_ZONE_LABEL_CATALOG } from "./labels";
import { PublicZoneState } from "./state";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ZH = PUBLIC_ZONE_LABEL_CATALOG["zh-CN"];
const EN = PUBLIC_ZONE_LABEL_CATALOG.en;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function Probe() {
  return <span data-test-id="probe">{usePublicZone() ? "public" : "internal"}</span>;
}

describe("PublicZoneProvider / usePublicZone", () => {
  it("没挂 Provider 为 false;只有 zone=public 为 true", async () => {
    view = await mount(
      <>
        <div data-test-id="none"><Probe /></div>
        <div data-test-id="public"><PublicZoneProvider zone="public"><Probe /></PublicZoneProvider></div>
        <div data-test-id="internal"><PublicZoneProvider zone="internal"><Probe /></PublicZoneProvider></div>
        <div data-test-id="unknown"><PublicZoneProvider zone={null}><Probe /></PublicZoneProvider></div>
      </>,
    );
    expect(byTestId(view.host, "none").textContent).toBe("internal");
    expect(byTestId(view.host, "public").textContent).toBe("public");
    expect(byTestId(view.host, "internal").textContent).toBe("internal");
    expect(byTestId(view.host, "unknown").textContent).toBe("internal");
  });
});

describe("PublicZoneState", () => {
  it.each([
    ["open-in-dingtalk", ZH.openInDingTalkTitle, ZH.openInDingTalkHint, "auth"],
    ["remote-access-denied", ZH.remoteAccessDeniedTitle, ZH.remoteAccessDeniedHint, "forbidden"],
    ["unavailable-outside", ZH.unavailableOutsideTitle, ZH.unavailableOutsideHint, "forbidden"],
  ] as const)("%s:整页标题 + 说明 + 圆标", async (kind, title, hint, errorKind) => {
    view = await mount(<PublicZoneState kind={kind} />);
    const page = byTestId(view.host, "public-zone-state");
    expect(page.tagName).toBe("MAIN");
    expect(page.getAttribute("data-public-zone-kind")).toBe(kind);
    const state = byTestId(view.host, "public-zone-state-state");
    expect(state.getAttribute("data-error-kind")).toBe(errorKind);
    expect(state.querySelector("h1")?.textContent).toBe(title);
    expect(state.textContent).toContain(hint);
    expect(state.textContent).not.toMatch(/40[13]/);
  });

  it("页内尺寸不带 main;labels 覆盖、action 渲染、语言跟随 UiLocaleProvider", async () => {
    view = await mount(
      <UiLocaleProvider locale="en">
        <PublicZoneState kind="unavailable-outside" size="section" labels={{ hint: "Use the office network." }} action={<button type="button" data-test-id="home">Home</button>} testId="pz" />
      </UiLocaleProvider>,
    );
    const state = byTestId(view.host, "pz");
    expect(view.host.querySelector("main")).toBeNull();
    expect(state.querySelector("h2")?.textContent).toBe(EN.unavailableOutsideTitle);
    expect(state.textContent).toContain("Use the office network.");
    expect(state.textContent).not.toMatch(/40[13]/);
    expect(byTestId(view.host, "home").textContent).toBe("Home");
  });
});
