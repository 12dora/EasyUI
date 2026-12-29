// @vitest-environment happy-dom
/**
 * 用户风险:外网里钉钉外打开落地页还提示「使用账号登录」(外网不收账号登录,点了只会被拒);
 * 免登失败面板把人引去账号登录;公司网络里的落地页被改。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { PublicZoneProvider } from "../public-zone/context";
import { PUBLIC_ZONE_LABEL_CATALOG } from "../public-zone/labels";
import { DingTalkH5LoginFailure, DingTalkH5LoginLanding } from "./auth-ui";
import { ZH, fakeAdapter, outside, queryTestId } from "./auth-ui-test-utils";
import { DingTalkAuthError } from "./jsapi";
import { resetDingTalkH5Session } from "./session";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PZ = PUBLIC_ZONE_LABEL_CATALOG["zh-CN"];
let view: MountedView | null = null;

beforeEach(() => resetDingTalkH5Session());

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("钉钉免登 · 外网模式", () => {
  it("落地页钉钉外:画「请在钉钉中打开」,不给账号登录", async () => {
    view = await mount(
      <PublicZoneProvider zone="public">
        <DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={outside} next="/h5" replace={vi.fn()} accountLoginHref="/login" />
      </PublicZoneProvider>,
    );
    await settle();
    const notice = byTestId(view.host, "dingtalk-h5-login-outside");
    expect(notice.textContent).toContain(PZ.openInDingTalkTitle);
    expect(notice.textContent).not.toContain(ZH.notInDingTalk);
    expect(queryTestId(view.host, "dingtalk-h5-login-outside-account")).toBeNull();
  });

  it("失败面板外网不给「使用账号登录」,公司网络照旧", async () => {
    const error = new DingTalkAuthError("script_load_failed");
    view = await mount(
      <>
        <PublicZoneProvider zone="public">
          <DingTalkH5LoginFailure error={error} onRetry={vi.fn()} accountLoginHref="/login" testId="pub" />
        </PublicZoneProvider>
        <DingTalkH5LoginFailure error={error} onRetry={vi.fn()} accountLoginHref="/login" testId="plain" />
      </>,
    );
    expect(queryTestId(view.host, "pub-retry")).not.toBeNull();
    expect(queryTestId(view.host, "pub-account")).toBeNull();
    expect(queryTestId(view.host, "plain-account")).not.toBeNull();
  });

  it("没挂 Provider:钉钉外照旧提示账号登录", async () => {
    view = await mount(<DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={outside} next="/h5" replace={vi.fn()} accountLoginHref="/login" />);
    await settle();
    expect(byTestId(view.host, "dingtalk-h5-login-outside").textContent).toContain(ZH.notInDingTalk);
    expect(queryTestId(view.host, "dingtalk-h5-login-outside-account")).not.toBeNull();
  });
});
