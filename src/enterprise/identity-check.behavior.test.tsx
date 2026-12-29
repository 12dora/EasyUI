// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "disableIframePageLoading": true } }
/**
 * User risk: a silent identity re-check runs with the user's session token in a
 * hidden frame. It must hand the token to the parent only over a same-origin
 * message, never leave it in the address bar, never loop when the page is opened
 * directly, never strand the app with a frame that hangs forever, and only run
 * when the host asks (after a 401) — never as background traffic.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { IDENTITY_CHECK_MESSAGE_TYPE, type IdentityCheckOutcome } from "./identity-check";
import {
  abortEnterpriseIdentityChecks,
  EnterpriseOidcSilentCompleteController,
  IDENTITY_CHECK_FRAME_TEST_ID,
  resetEnterpriseIdentityCheckAbort,
  useEnterpriseIdentityCheck,
  type EnterpriseIdentityCheckHandle,
  type EnterpriseIdentityCheckOptions,
} from "./identity-check-controller";
import { byTestId, mount, type MountedView } from "./behavior-test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SILENT_URL = "https://api.example.test/auth/oidc/authorize?silent=1";
const labels = { standalone: "此页面由应用自动打开,无需手工访问。", back: "返回登录" };

let view: MountedView | null = null;
let handle: EnterpriseIdentityCheckHandle | null = null;

function frames(): HTMLIFrameElement[] {
  return [...document.querySelectorAll<HTMLIFrameElement>(`[data-test-id='${IDENTITY_CHECK_FRAME_TEST_ID}']`)];
}

async function postMessageEvent(data: unknown, origin: string = window.location.origin): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new MessageEvent("message", { data, origin }));
    await Promise.resolve();
  });
}

function authenticatedMessage(token = "jwt-1", accountId = "acc-7") {
  return { type: IDENTITY_CHECK_MESSAGE_TYPE, outcome: "authenticated", token, accountId };
}

function Harness(props: EnterpriseIdentityCheckOptions) {
  handle = useEnterpriseIdentityCheck(props);
  return <div data-test-id="harness" />;
}

function hookOptions(overrides: Partial<EnterpriseIdentityCheckOptions> = {}): EnterpriseIdentityCheckOptions {
  return {
    enabled: true,
    silentAuthorizeUrl: SILENT_URL,
    currentAccountId: "acc-7",
    timeoutMs: 40,
    ...overrides,
  };
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: state });
}

beforeEach(() => {
  setVisibility("visible");
  window.history.replaceState(null, "", "/en/login/oidc-silent");
});

afterEach(async () => {
  // 登出的中止闩是模块级状态 —— 用例之间必须自己解开。
  resetEnterpriseIdentityCheckAbort();
  await view?.unmount();
  view = null;
  handle = null;
  for (const frame of frames()) frame.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("EnterpriseOidcSilentCompleteController", () => {
  it("posts the parsed outcome to the parent frame and strips the token from the URL", async () => {
    const postMessage = vi.fn();
    Object.defineProperty(window, "parent", { configurable: true, value: { postMessage } });
    window.history.replaceState(null, "", "/en/login/oidc-silent?x=1#outcome=authenticated&token=jwt-1&account=acc-7");
    view = await mount(<EnterpriseOidcSilentCompleteController labels={labels} />);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      { type: IDENTITY_CHECK_MESSAGE_TYPE, outcome: "authenticated", token: "jwt-1", accountId: "acc-7" },
      window.location.origin,
    );
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?x=1");
    expect(view.host.textContent).toBe("");
    Object.defineProperty(window, "parent", { configurable: true, value: window });
  });

  it("forwards a provider logout outcome without inventing an authenticated result", async () => {
    const postMessage = vi.fn();
    Object.defineProperty(window, "parent", { configurable: true, value: { postMessage } });
    window.history.replaceState(null, "", "/en/login/oidc-silent#outcome=logged_out&kind=login_required");
    view = await mount(<EnterpriseOidcSilentCompleteController labels={labels} />);
    expect(postMessage).toHaveBeenCalledExactlyOnceWith(
      { type: IDENTITY_CHECK_MESSAGE_TYPE, outcome: "logged_out", kind: "login_required" },
      window.location.origin,
    );
    Object.defineProperty(window, "parent", { configurable: true, value: window });
  });

  it("shows the standalone hint and posts nothing when opened top-level", async () => {
    const postMessage = vi.spyOn(window, "postMessage").mockImplementation(() => undefined);
    window.history.replaceState(null, "", "/en/login/oidc-silent#outcome=authenticated&token=jwt-1&account=acc-7");
    view = await mount(<EnterpriseOidcSilentCompleteController labels={labels} renderBackLink={(label) => <a href="/en/login" data-test-id="back">{label}</a>} />);
    expect(postMessage).not.toHaveBeenCalled();
    expect(byTestId(view.host, "oidc-silent-page-standalone").textContent).toBe(labels.standalone);
    expect(byTestId(view.host, "back").textContent).toBe(labels.back);
    expect(window.location.hash).toBe("");
  });
});

const AUTHENTICATED: IdentityCheckOutcome = { outcome: "authenticated", token: "jwt-1", accountId: "acc-7" };

describe("useEnterpriseIdentityCheck", () => {
  it("opens no frame on mount, on enable or when the tab becomes visible again", async () => {
    const options = hookOptions({ enabled: false });
    view = await mount(<Harness {...options} />);
    await view.rerender(<Harness {...options} enabled />);
    expect(frames()).toHaveLength(0);
    setVisibility("hidden");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    setVisibility("visible");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(frames()).toHaveLength(0);
  });

  it("runCheck mounts one hidden, inert frame on the silent authorize URL and removes it on the result", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    const pending = handle!.runCheck();
    const [frame] = frames();
    expect(frames()).toHaveLength(1);
    expect(frame.getAttribute("src")).toBe(SILENT_URL);
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    expect(frame.getAttribute("tabindex")).toBe("-1");
    expect(frame.style.width).toBe("0px");
    expect(frame.style.height).toBe("0px");
    await postMessageEvent(authenticatedMessage());
    expect(frames()).toHaveLength(0);
    await expect(pending).resolves.toEqual(AUTHENTICATED);
  });

  it("returns a provider logout outcome as is", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    const pending = handle!.runCheck();
    await postMessageEvent({ type: IDENTITY_CHECK_MESSAGE_TYPE, outcome: "logged_out", kind: "login_required" });
    await expect(pending).resolves.toEqual({ outcome: "logged_out", kind: "login_required" });
  });

  it("ignores cross-origin messages and same-origin messages of another type", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    let answered: IdentityCheckOutcome | null = null;
    const pending = handle!.runCheck().then((outcome) => { answered = outcome; return outcome; });
    await postMessageEvent(authenticatedMessage("stolen-jwt", "acc-999"), "https://evil.example.test");
    await postMessageEvent({ type: "other-widget", outcome: "logged_out" });
    expect(answered).toBeNull();
    expect(frames()).toHaveLength(1);
    await postMessageEvent(authenticatedMessage());
    await expect(pending).resolves.toEqual(AUTHENTICATED);
  });

  it("times out a frame that never answers and tears it down", async () => {
    vi.useFakeTimers();
    view = await mount(<Harness {...hookOptions()} />);
    const pending = handle!.runCheck();
    expect(frames()).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(40); });
    await expect(pending).resolves.toEqual({ outcome: "error", kind: "timeout" });
    expect(frames()).toHaveLength(0);
  });

  it("coalesces concurrent runCheck calls into a single frame and resolves every caller", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    const first = handle!.runCheck();
    const second = handle!.runCheck();
    expect(frames()).toHaveLength(1);
    await postMessageEvent(authenticatedMessage());
    await expect(first).resolves.toEqual(AUTHENTICATED);
    await expect(second).resolves.toEqual(AUTHENTICATED);
    // 结束后再调是新的一次。
    void handle!.runCheck();
    expect(frames()).toHaveLength(1);
  });

  it("answers runCheck with the disabled outcome and mounts nothing while disabled", async () => {
    view = await mount(<Harness {...hookOptions({ enabled: false })} />);
    await expect(handle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "disabled" });
    expect(frames()).toHaveLength(0);
  });

  it("settles an in-flight check as aborted on logout, and mounts no frame afterwards", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    const pending = handle!.runCheck();
    expect(frames()).toHaveLength(1);
    await act(async () => { abortEnterpriseIdentityChecks(); await Promise.resolve(); });
    expect(frames()).toHaveLength(0);
    await expect(pending).resolves.toEqual({ outcome: "error", kind: "aborted" });
    // 闩住之后宿主的 401 重试不会再挂一个能在清会话之后带回新 token 的 iframe。
    await expect(handle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "aborted" });
    expect(frames()).toHaveLength(0);
  });
});

describe("useEnterpriseIdentityCheck session latch and teardown", () => {
  it("re-enables silent checks when a new account session starts after a logout", async () => {
    const options = hookOptions();
    view = await mount(<Harness {...options} />);
    await act(async () => { abortEnterpriseIdentityChecks(); await Promise.resolve(); });
    // 登出后账号清空:闩仍然保持。
    await view.rerender(<Harness {...options} currentAccountId={null} />);
    await expect(handle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "aborted" });
    expect(frames()).toHaveLength(0);
    // 同一运行时里再次登录:新会话解闩,但换账号本身不挂 iframe。
    await view.rerender(<Harness {...options} currentAccountId="acc-8" />);
    expect(frames()).toHaveLength(0);
    const pending = handle!.runCheck();
    expect(frames()).toHaveLength(1);
    await postMessageEvent(authenticatedMessage("jwt-2", "acc-8"));
    await expect(pending).resolves.toEqual({ outcome: "authenticated", token: "jwt-2", accountId: "acc-8" });
  });

  it("stays latched when enabled flips false to true during the logout window with the same account", async () => {
    const options = hookOptions();
    view = await mount(<Harness {...options} />);
    await act(async () => { abortEnterpriseIdentityChecks(); await Promise.resolve(); });
    // revoke 窗口里宿主的 enabled 翻转不是新凭据:闩保持,不挂 iframe。
    await view.rerender(<Harness {...options} enabled={false} />);
    await view.rerender(<Harness {...options} />);
    await expect(handle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "aborted" });
    expect(frames()).toHaveLength(0);
  });

  it("stays latched when the hook unmounts and remounts during the logout window with the same account", async () => {
    const options = hookOptions();
    view = await mount(<Harness {...options} />);
    await act(async () => { abortEnterpriseIdentityChecks(); await Promise.resolve(); });
    // revoke 窗口里布局重挂、账号仍在:不是新凭据,闩保持。
    await view.unmount();
    view = await mount(<Harness {...options} />);
    await expect(handle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "aborted" });
    expect(frames()).toHaveLength(0);
  });

  it("stays latched when the account is briefly empty and then resolves to the same account, across a remount", async () => {
    const options = hookOptions();
    view = await mount(<Harness {...options} />);
    await act(async () => { abortEnterpriseIdentityChecks(); await Promise.resolve(); });
    // 重挂的外壳先没有身份、随后解析回原账号:不是新登录,闩保持。
    await view.rerender(<Harness {...options} currentAccountId={null} />);
    await view.unmount();
    view = await mount(<Harness {...options} currentAccountId={null} />);
    await view.rerender(<Harness {...options} />);
    await expect(handle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "aborted" });
    expect(frames()).toHaveLength(0);
    // 同一账号真的重新登录:宿主显式开新会话后恢复。
    resetEnterpriseIdentityCheckAbort();
    void handle!.runCheck();
    expect(frames()).toHaveLength(1);
  });

  it("re-enables silent checks after a remount when a different account signs in", async () => {
    const options = hookOptions();
    view = await mount(<Harness {...options} />);
    await act(async () => { abortEnterpriseIdentityChecks(); await Promise.resolve(); });
    await view.unmount();
    view = await mount(<Harness {...options} currentAccountId={null} />);
    await view.rerender(<Harness {...options} currentAccountId="acc-9" />);
    expect(frames()).toHaveLength(0);
    void handle!.runCheck();
    expect(frames()).toHaveLength(1);
  });

  it("does not hand over a token whose check finished just before logout started", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    const pending = handle!.runCheck();
    expect(frames()).toHaveLength(1);
    await act(async () => {
      // iframe 已回结论(还没交给调用方),紧接着同步登出。
      window.dispatchEvent(new MessageEvent("message", { data: authenticatedMessage(), origin: window.location.origin }));
      abortEnterpriseIdentityChecks();
      await Promise.resolve();
    });
    await expect(pending).resolves.toEqual({ outcome: "error", kind: "aborted" });
  });

  it("does not unlock on the first account seen when logout started before any account was recorded", async () => {
    vi.resetModules();
    const fresh = await import("./identity-check-controller");
    let freshHandle: EnterpriseIdentityCheckHandle | null = null;
    function FreshHarness(props: EnterpriseIdentityCheckOptions) {
      freshHandle = fresh.useEnterpriseIdentityCheck(props);
      return <div data-test-id="fresh-harness" />;
    }
    fresh.abortEnterpriseIdentityChecks();
    try {
      // 重挂的外壳在登出途中解析回原账号:此前没记下过账号,不能当成换人。
      view = await mount(<FreshHarness {...hookOptions()} />);
      await expect(freshHandle!.runCheck()).resolves.toEqual({ outcome: "error", kind: "aborted" });
      expect(frames()).toHaveLength(0);
    } finally {
      fresh.resetEnterpriseIdentityCheckAbort();
    }
  });

  it("removes the frame and settles the pending check as aborted once the host unmounts", async () => {
    view = await mount(<Harness {...hookOptions()} />);
    const pending = handle!.runCheck();
    expect(frames()).toHaveLength(1);
    await view.unmount();
    view = null;
    expect(frames()).toHaveLength(0);
    await expect(pending).resolves.toEqual({ outcome: "error", kind: "aborted" });
  });
});
