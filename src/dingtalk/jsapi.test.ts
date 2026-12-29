// @vitest-environment happy-dom
/**
 * 用户风险:免登卡在某一步却不知道卡哪;一次性 authCode 超时后迟到,被误当成功再用一次。
 * 锁住:ready、三种 API 的回退(回调 vs Promise、同步抛错)、超时与迟到值丢弃。脚本注入见 jsapi-load.test.ts。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DingTalkAuthError as AuthErrorType, DingTalkJsApi } from "./jsapi";

async function loadModule() {
  vi.resetModules();
  return import("./jsapi");
}

function setDd(dd: DingTalkJsApi | undefined): void {
  (window as unknown as { dd?: DingTalkJsApi }).dd = dd;
}

/** 拦截脚本注入:不真的联网,把 script 节点交给用例手动派发 load / error。 */
function captureScripts(): HTMLScriptElement[] {
  const scripts: HTMLScriptElement[] = [];
  vi.spyOn(document.head, "appendChild").mockImplementation(((node: Node) => {
    scripts.push(node as HTMLScriptElement);
    return node;
  }) as typeof document.head.appendChild);
  return scripts;
}

async function stageOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const failure = error as AuthErrorType;
    return `${failure.stage}/${failure.detail ?? ""}`;
  }
  return "resolved";
}

afterEach(() => {
  setDd(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("getAuthCode:API 回退", () => {
  it("有 clientId 优先走 dd.requestAuthCode(回调式)", async () => {
    const { getAuthCode } = await loadModule();
    const requestAuthCode = vi.fn(({ onSuccess }: { onSuccess: (r: unknown) => void }) => onSuccess({ code: "c-new" }));
    const getAuthCodeApi = vi.fn();
    setDd({ requestAuthCode, getAuthCode: getAuthCodeApi });
    await expect(getAuthCode("corp-1", { clientId: "client-1" })).resolves.toBe("c-new");
    expect(requestAuthCode).toHaveBeenCalledWith(expect.objectContaining({ corpId: "corp-1", clientId: "client-1" }));
    expect(getAuthCodeApi).not.toHaveBeenCalled();
  });

  it("API 返回 Promise 也能取到码;回调与 Promise 同时到只认第一个", async () => {
    const { getAuthCode } = await loadModule();
    setDd({
      requestAuthCode: ({ onSuccess }) => {
        onSuccess({ code: "from-callback" });
        return Promise.resolve({ code: "from-promise" });
      },
    });
    await expect(getAuthCode("corp-1", { clientId: "client-1" })).resolves.toBe("from-callback");

    setDd({ requestAuthCode: () => Promise.resolve({ code: "only-promise" }) });
    await expect(getAuthCode("corp-1", { clientId: "client-1" })).resolves.toBe("only-promise");
  });

  it("没有 clientId(含空串)跳过新 API,走 dd.getAuthCode", async () => {
    const { getAuthCode } = await loadModule();
    const requestAuthCode = vi.fn();
    const getAuthCodeApi = vi.fn(({ onSuccess }: { onSuccess: (r: unknown) => void }) => onSuccess({ code: "c-old" }));
    setDd({ requestAuthCode, getAuthCode: getAuthCodeApi });
    await expect(getAuthCode("corp-1")).resolves.toBe("c-old");
    await expect(getAuthCode("corp-1", { clientId: "" })).resolves.toBe("c-old");
    await expect(getAuthCode("corp-1", { clientId: null })).resolves.toBe("c-old");
    expect(requestAuthCode).not.toHaveBeenCalled();
    expect(getAuthCodeApi).toHaveBeenCalledWith(expect.objectContaining({ corpId: "corp-1" }));
  });

  it("缺 requestAuthCode / getAuthCode 时回退 runtime.permission.requestAuthCode", async () => {
    const { getAuthCode } = await loadModule();
    const legacy = vi.fn(({ onSuccess }: { onSuccess: (r: unknown) => void }) => onSuccess({ code: "c-legacy" }));
    setDd({ runtime: { permission: { requestAuthCode: legacy } } });
    await expect(getAuthCode("corp-1", { clientId: "client-1" })).resolves.toBe("c-legacy");
    expect(legacy).toHaveBeenCalledWith(expect.objectContaining({ corpId: "corp-1" }));
  });

  it("较新的 API 同步抛错 → 试下一个", async () => {
    const { getAuthCode } = await loadModule();
    const requestAuthCode = vi.fn(() => {
      throw new Error("not supported");
    });
    const getAuthCodeApi = vi.fn(({ onSuccess }: { onSuccess: (r: unknown) => void }) => onSuccess({ code: "c-fallback" }));
    setDd({ requestAuthCode, getAuthCode: getAuthCodeApi });
    await expect(getAuthCode("corp-1", { clientId: "client-1" })).resolves.toBe("c-fallback");
    expect(requestAuthCode).toHaveBeenCalledTimes(1);
  });
});

describe("getAuthCode:失败与超时", () => {
  it("onFail → authcode_failed,携带原因", async () => {
    const { getAuthCode } = await loadModule();
    setDd({ getAuthCode: ({ onFail }) => onFail({ errorMessage: "denied" }) });
    expect(await stageOf(getAuthCode("corp-1"))).toBe("authcode_failed/denied");
  });

  it("码为空或缺失 → authcode_failed / empty_auth_code", async () => {
    const { getAuthCode } = await loadModule();
    setDd({ getAuthCode: ({ onSuccess }) => onSuccess({ code: "" }) });
    expect(await stageOf(getAuthCode("corp-1"))).toBe("authcode_failed/empty_auth_code");
    setDd({ getAuthCode: ({ onSuccess }) => onSuccess(undefined) });
    expect(await stageOf(getAuthCode("corp-1"))).toBe("authcode_failed/empty_auth_code");
  });

  it("三种 API 都没有 → authcode_failed / jsapi_unavailable", async () => {
    const { getAuthCode } = await loadModule();
    setDd({});
    expect(await stageOf(getAuthCode("corp-1", { clientId: "client-1" }))).toBe("authcode_failed/jsapi_unavailable");
  });

  it("dd.env.platform 为 notInDingTalk → not_in_dingtalk,不等 ready", async () => {
    const { getAuthCode } = await loadModule();
    const ready = vi.fn();
    setDd({ env: { platform: "notInDingTalk" }, ready });
    expect(await stageOf(getAuthCode("corp-1"))).toBe("not_in_dingtalk/");
    expect(ready).not.toHaveBeenCalled();
  });

  it("dd.ready 不回调 → ready_timeout;抛错同样", async () => {
    const { getAuthCode } = await loadModule();
    setDd({ ready: () => undefined, getAuthCode: ({ onSuccess }) => onSuccess({ code: "x" }) });
    expect(await stageOf(getAuthCode("corp-1", { readyTimeoutMs: 5 }))).toBe("ready_timeout/");
    setDd({
      ready: () => {
        throw new Error("boom");
      },
    });
    expect(await stageOf(getAuthCode("corp-1"))).toBe("ready_timeout/ready_threw");
  });

  it("dd.ready 回调后才取码;没有 ready 视为已就绪", async () => {
    const { getAuthCode } = await loadModule();
    const getAuthCodeApi = vi.fn(({ onSuccess }: { onSuccess: (r: unknown) => void }) => onSuccess({ code: "c1" }));
    let fireReady: () => void = () => undefined;
    setDd({ ready: (callback) => (fireReady = callback), getAuthCode: getAuthCodeApi });
    const pending = getAuthCode("corp-1");
    await Promise.resolve();
    expect(getAuthCodeApi).not.toHaveBeenCalled();
    fireReady();
    await expect(pending).resolves.toBe("c1");

    setDd({ getAuthCode: getAuthCodeApi });
    await expect(getAuthCode("corp-1")).resolves.toBe("c1");
  });

  it("取码超时 → authcode_failed / timeout;迟到的码被丢弃,不再交给调用方", async () => {
    const { getAuthCode } = await loadModule();
    let late: (result: unknown) => void = () => undefined;
    setDd({ getAuthCode: ({ onSuccess }) => (late = onSuccess) });
    const outcomes: string[] = [];
    const pending = getAuthCode("corp-1", { authCodeTimeoutMs: 5 });
    pending.then(
      (code) => outcomes.push(`resolved:${code}`),
      (error: AuthErrorType) => outcomes.push(`${error.stage}/${error.detail}`),
    );
    expect(await stageOf(pending)).toBe("authcode_failed/timeout");
    late({ code: "one-time-late" });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(outcomes).toEqual(["authcode_failed/timeout"]);
  });

  it("script 选项转给脚本注入", async () => {
    const { getAuthCode } = await loadModule();
    const scripts = captureScripts();
    const pending = getAuthCode("corp-1", { script: { src: "https://mirror.example.com/dd.js", integrity: "sha384-demo" } });
    expect(scripts[0]?.src).toBe("https://mirror.example.com/dd.js");
    expect(scripts[0]?.integrity).toBe("sha384-demo");
    setDd({ getAuthCode: ({ onSuccess }) => onSuccess({ code: "c1" }) });
    scripts[0]?.dispatchEvent(new Event("load"));
    await expect(pending).resolves.toBe("c1");
  });
});
