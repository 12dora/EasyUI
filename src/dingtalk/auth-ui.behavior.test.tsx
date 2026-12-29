// @vitest-environment happy-dom
/**
 * 用户风险:钉钉内免登卡住没有出路、失败原因看不懂(后端错误码没映射、JSAPI 阶段混成一句)、
 * 重试不真正重新免登、防循环时还给一个必然失败的重试、钉钉外或已登录也先闪一帧「正在登录」。
 * 用假适配器,不碰真实 JSAPI。落地页与水合见 `auth-ui-landing.behavior.test.tsx`。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DingTalkH5AuthGate, DingTalkH5LoginFailure, dingTalkH5MessageOf } from "./auth-ui";
import { HostHttpError, ZH, fakeAdapter, inside, outside, queryTestId } from "./auth-ui-test-utils";
import { DingTalkAuthError, getAuthCode } from "./jsapi";
import { DINGTALK_H5_LABEL_CATALOG } from "./labels";
import { DingTalkSessionError, ensureDingTalkH5Session, resetDingTalkH5Session, type DingTalkH5AuthAdapter } from "./session";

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
});

function query(testId: string): Element | null {
  return queryTestId(view?.host, testId);
}

describe("dingTalkH5MessageOf", () => {
  it("宿主映射优先,再按 JSAPI 阶段与会话防循环,最后兜底", () => {
    const hosted = (error: unknown) => (error instanceof HostHttpError ? `host:${error.code}` : undefined);
    expect(dingTalkH5MessageOf(new HostHttpError("inactive"), ZH, hosted)).toBe("host:inactive");
    expect(dingTalkH5MessageOf(new DingTalkAuthError("not_in_dingtalk"), ZH, hosted)).toBe(ZH.notInDingTalk);
    expect(dingTalkH5MessageOf(new DingTalkAuthError("script_load_failed"), ZH)).toBe(ZH.scriptFailed);
    expect(dingTalkH5MessageOf(new DingTalkAuthError("ready_timeout"), ZH)).toBe(ZH.readyTimeout);
    expect(dingTalkH5MessageOf(new DingTalkAuthError("authcode_failed", "timeout"), ZH)).toBe(ZH.generic);
    expect(dingTalkH5MessageOf(new DingTalkSessionError("relogin_guard"), ZH)).toBe(ZH.sessionRejected);
    expect(dingTalkH5MessageOf(new Error("boom"), ZH, hosted)).toBe(ZH.generic);
  });
});

describe("DingTalkH5LoginFailure", () => {
  it("标题、原因、重试与账号登录;英文与逐键覆盖", async () => {
    const onRetry = vi.fn();
    view = await mount(<DingTalkH5LoginFailure error={new DingTalkAuthError("ready_timeout")} onRetry={onRetry} accountLoginHref="/login" />);
    const panel = byTestId(view.host, "dingtalk-h5-login-failed");
    expect(panel.getAttribute("data-part")).toBe("dingtalk-h5-failure");
    expect(panel.querySelector("h1")?.textContent).toBe(ZH.failed);
    expect(panel.querySelector("[role='alert']")?.textContent).toContain(ZH.readyTimeout);
    expect(byTestId(view.host, "dingtalk-h5-login-failed-account").getAttribute("href")).toBe("/login");
    await click(byTestId(view.host, "dingtalk-h5-login-failed-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await view.unmount();

    view = await mount(<DingTalkH5LoginFailure locale="en" error={new Error("x")} onRetry={onRetry} accountLoginHref="/login" labels={{ retry: "Try again" }} headingLevel={2} testId="f" />);
    expect(byTestId(view.host, "f-retry").textContent).toBe("Try again");
    expect(byTestId(view.host, "f-account").textContent).toBe(DINGTALK_H5_LABEL_CATALOG.en.useAccount);
    expect(byTestId(view.host, "f").textContent).toContain(DINGTALK_H5_LABEL_CATALOG.en.generic);
    expect(byTestId(view.host, "f").querySelector("h1")).toBeNull();
    expect(byTestId(view.host, "f").querySelector("h2")?.textContent).toBe(DINGTALK_H5_LABEL_CATALOG.en.failed);
  });

  it("会话防循环:不给重试,账号登录升为主按钮", async () => {
    view = await mount(<DingTalkH5LoginFailure error={new DingTalkSessionError("relogin_guard")} onRetry={vi.fn()} accountLoginHref="/login" />);
    expect(byTestId(view.host, "dingtalk-h5-login-failed").textContent).toContain(ZH.sessionRejected);
    expect(query("dingtalk-h5-login-failed-retry")).toBeNull();
    const account = byTestId(view.host, "dingtalk-h5-login-failed-account");
    expect(account.className.split(/\s+/)).toContain("bg-action");
  });
});

describe("DingTalkH5AuthGate", () => {
  it("钉钉外直接放行,不取配置", async () => {
    const adapter = fakeAdapter();
    view = await mount(<DingTalkH5AuthGate adapter={adapter} ensureOptions={outside} accountLoginHref="/login"><p data-test-id="biz">biz</p></DingTalkH5AuthGate>);
    await settle();
    expect(query("biz")).not.toBeNull();
    expect(adapter.loadConfig).not.toHaveBeenCalled();
  });

  it("免登中显示骨架,成功后挂载 children", async () => {
    let release: (code: string) => void = () => undefined;
    getAuthCodeMock.mockImplementation(() => new Promise<string>((resolve) => (release = resolve)));
    const adapter = fakeAdapter();
    view = await mount(<DingTalkH5AuthGate adapter={adapter} ensureOptions={inside} accountLoginHref="/login"><p data-test-id="biz">biz</p></DingTalkH5AuthGate>);
    await settle();
    const pending = byTestId(view.host, "dingtalk-h5-auth-pending");
    expect(pending.getAttribute("data-part")).toBe("dingtalk-h5-gate");
    expect(pending.querySelector("h1")?.textContent).toBe(ZH.signingIn);
    expect(query("dingtalk-h5-auth-pending-skeleton")).not.toBeNull();
    expect(query("biz")).toBeNull();
    release("code-1");
    await settle();
    expect(query("biz")).not.toBeNull();
    expect(adapter.exchangeCode).toHaveBeenCalledWith("code-1");
  });

  it("失败显示宿主映射的原因;重试真正重新免登", async () => {
    getAuthCodeMock.mockResolvedValue("code-1");
    const exchangeCode = vi
      .fn<DingTalkH5AuthAdapter["exchangeCode"]>()
      .mockRejectedValueOnce(new HostHttpError("not_in_directory"))
      .mockResolvedValueOnce({ token: "t-ok", expiresAt: null });
    const messageOf = (error: unknown) => (error instanceof HostHttpError ? "不在通讯录中" : undefined);
    view = await mount(
      <DingTalkH5AuthGate adapter={fakeAdapter({ exchangeCode })} ensureOptions={inside} messageOf={messageOf} accountLoginHref="/login">
        <p data-test-id="biz">biz</p>
      </DingTalkH5AuthGate>,
    );
    await settle();
    expect(byTestId(view.host, "dingtalk-h5-auth-failed").textContent).toContain("不在通讯录中");
    expect(byTestId(view.host, "dingtalk-h5-auth-failed-account").getAttribute("href")).toBe("/login");
    await click(byTestId(view.host, "dingtalk-h5-auth-failed-retry"));
    await settle();
    expect(exchangeCode).toHaveBeenCalledTimes(2);
    expect(query("biz")).not.toBeNull();
  });

  it("renderPending / renderFailure 插槽整体替换缺省画面", async () => {
    let fail: (error: unknown) => void = () => undefined;
    getAuthCodeMock.mockImplementation(() => new Promise<string>((_resolve, reject) => (fail = reject)));
    const renderFailure = vi.fn(({ message, retryable }: { message: string; retryable: boolean }) => <p data-test-id="custom-failed" data-retryable={String(retryable)}>{message}</p>);
    view = await mount(
      <DingTalkH5AuthGate adapter={fakeAdapter()} ensureOptions={inside} accountLoginHref="/login" renderPending={() => <p data-test-id="custom-pending" />} renderFailure={renderFailure}>
        <p>biz</p>
      </DingTalkH5AuthGate>,
    );
    await settle();
    expect(query("custom-pending")).not.toBeNull();
    expect(query("dingtalk-h5-auth-pending")).toBeNull();
    fail(new DingTalkAuthError("script_load_failed"));
    await settle();
    expect(byTestId(view.host, "custom-failed").textContent).toBe(ZH.scriptFailed);
    expect(byTestId(view.host, "custom-failed").getAttribute("data-retryable")).toBe("true");
    expect(query("dingtalk-h5-auth-failed")).toBeNull();
  });
});

describe("DingTalkH5AuthGate 首屏", () => {
  it("钉钉外首帧就放行,不画「正在登录」", async () => {
    const renderPending = vi.fn(() => <p data-test-id="custom-pending" />);
    view = await mount(<DingTalkH5AuthGate adapter={fakeAdapter()} ensureOptions={outside} accountLoginHref="/login" renderPending={renderPending}><p data-test-id="biz">biz</p></DingTalkH5AuthGate>);
    expect(renderPending).not.toHaveBeenCalled();
    expect(query("biz")).not.toBeNull();
  });

  it("本页会话已成功:重新挂载的门首帧就放行,不再免登", async () => {
    getAuthCodeMock.mockResolvedValue("code-1");
    const adapter = fakeAdapter();
    await ensureDingTalkH5Session(adapter, inside);
    const renderPending = vi.fn(() => <p data-test-id="custom-pending" />);
    view = await mount(<DingTalkH5AuthGate adapter={adapter} ensureOptions={inside} accountLoginHref="/login" renderPending={renderPending}><p data-test-id="biz">biz</p></DingTalkH5AuthGate>);
    await settle();
    expect(renderPending).not.toHaveBeenCalled();
    expect(query("biz")).not.toBeNull();
    expect(adapter.exchangeCode).toHaveBeenCalledTimes(1);
  });
});
