// @vitest-environment happy-dom
/**
 * 用户风险:落地页成功后不跳转、钉钉外停在空白页、已有会话还先闪一帧「正在登录」;
 * 服务端渲染与客户端首帧不一致导致水合报错。用假适配器,不碰真实 JSAPI。
 */
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DingTalkH5AuthGate, DingTalkH5LoginLanding } from "./auth-ui";
import { ZH, fakeAdapter, inside, outside, queryTestId } from "./auth-ui-test-utils";
import { DingTalkAuthError, getAuthCode } from "./jsapi";
import { ensureDingTalkH5Session, resetDingTalkH5Session } from "./session";

vi.mock("./jsapi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./jsapi")>()),
  getAuthCode: vi.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const getAuthCodeMock = vi.mocked(getAuthCode);

let view: MountedView | null = null;

beforeEach(() => {
  resetDingTalkH5Session();
  getAuthCodeMock.mockReset();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function query(testId: string): Element | null {
  return queryTestId(view?.host, testId);
}

describe("DingTalkH5LoginLanding", () => {
  it("钉钉内免登成功后 replace(next)", async () => {
    getAuthCodeMock.mockResolvedValue("code-1");
    const replace = vi.fn();
    view = await mount(<DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={inside} next="/h5/inbox" replace={replace} accountLoginHref="/login" />);
    expect(byTestId(view.host, "dingtalk-h5-login-pending").getAttribute("data-part")).toBe("dingtalk-h5-landing");
    await settle();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/h5/inbox");
  });

  it("钉钉外无会话:提示并给账号登录;已有会话则直接跳走", async () => {
    const replace = vi.fn();
    view = await mount(<DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={outside} next="/h5" replace={replace} accountLoginHref="/login?next=%2Fh5" />);
    await settle();
    const notice = byTestId(view.host, "dingtalk-h5-login-outside");
    expect(notice.querySelector("h1")?.textContent).toBe(ZH.title);
    expect(notice.textContent).toContain(ZH.notInDingTalk);
    expect(byTestId(view.host, "dingtalk-h5-login-outside-account").getAttribute("href")).toBe("/login?next=%2Fh5");
    expect(replace).not.toHaveBeenCalled();
    await view.unmount();

    view = await mount(<DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={outside} hasToken={() => true} next="/h5" replace={replace} accountLoginHref="/login" />);
    await settle();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledWith("/h5");
  });

  it("失败显示失败面板(含账号登录),重试后成功再跳转", async () => {
    getAuthCodeMock.mockRejectedValueOnce(new DingTalkAuthError("authcode_failed", "timeout")).mockResolvedValueOnce("code-2");
    const replace = vi.fn();
    view = await mount(<DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={inside} next="/h5" replace={replace} accountLoginHref="/login" />);
    await settle();
    expect(byTestId(view.host, "dingtalk-h5-login-failed").textContent).toContain(ZH.generic);
    expect(byTestId(view.host, "dingtalk-h5-login-failed-account").getAttribute("href")).toBe("/login");
    await click(byTestId(view.host, "dingtalk-h5-login-failed-retry"));
    await settle();
    expect(getAuthCodeMock).toHaveBeenCalledTimes(2);
    expect(replace).toHaveBeenCalledWith("/h5");
  });

  it("renderOutside 插槽替换钉钉外画面", async () => {
    view = await mount(
      <DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={outside} next="/h5" replace={vi.fn()} accountLoginHref="/login" renderOutside={() => <p data-test-id="custom-outside" />} />,
    );
    await settle();
    expect(query("custom-outside")).not.toBeNull();
    expect(query("dingtalk-h5-login-outside")).toBeNull();
  });
});

describe("DingTalkH5LoginLanding 首屏", () => {
  it("钉钉外无会话:首帧就是提示页,不画「正在登录」", async () => {
    const renderPending = vi.fn(() => <p data-test-id="custom-pending" />);
    view = await mount(<DingTalkH5LoginLanding adapter={fakeAdapter()} ensureOptions={outside} next="/h5" replace={vi.fn()} accountLoginHref="/login" renderPending={renderPending} />);
    expect(renderPending).not.toHaveBeenCalled();
    expect(query("dingtalk-h5-login-outside")).not.toBeNull();
  });

  it("本页会话已成功:首帧即跳转,只跳一次", async () => {
    getAuthCodeMock.mockResolvedValue("code-1");
    const adapter = fakeAdapter();
    await ensureDingTalkH5Session(adapter, inside);
    const replace = vi.fn();
    view = await mount(<DingTalkH5LoginLanding adapter={adapter} ensureOptions={inside} next="/h5" replace={replace} accountLoginHref="/login" />);
    await settle();
    expect(replace).toHaveBeenCalledTimes(1);
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(1);
  });
});

describe("服务端渲染与水合", () => {
  function gate() {
    return (
      <DingTalkH5AuthGate adapter={fakeAdapter()} ensureOptions={outside} accountLoginHref="/login">
        <p data-test-id="biz">biz</p>
      </DingTalkH5AuthGate>
    );
  }

  it("服务端不知道 UA 与令牌,一律画「正在登录」", () => {
    const html = renderToString(gate());
    expect(html).toContain("dingtalk-h5-auth-pending");
    expect(html).not.toContain("biz");
  });

  it("水合首帧与服务端一致(无水合错误),随后按客户端判定放行", async () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(gate());
    document.body.appendChild(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      root = hydrateRoot(host, gate(), { onRecoverableError: (error) => errors.push(error) });
    });
    await settle();
    expect(errors).toEqual([]);
    expect(host.querySelector("[data-test-id='biz']")).not.toBeNull();
    expect(host.querySelector("[data-test-id='dingtalk-h5-auth-pending']")).toBeNull();
    await act(async () => (root as ReturnType<typeof hydrateRoot> | null)?.unmount());
  });
});
