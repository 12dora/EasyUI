// @vitest-environment happy-dom
/**
 * 用户风险:脚本加载卡住 / 失败后页面永远停在「登录中」,或重试时叠一堆脚本标签。
 * 锁住:UA 识别、脚本注入与复用、加载超时、失败摘标签并允许重试。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { detectWebView } from "../errors/report";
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

function fire(script: HTMLScriptElement | undefined, type: "load" | "error"): void {
  script?.dispatchEvent(new Event(type));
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

describe("isInDingTalk", () => {
  it("与错误上报的 detectWebView 同一套 UA 识别", async () => {
    const { isInDingTalk } = await loadModule();
    const agents = ["Mozilla/5.0 DingTalk/7.0", "Mozilla/5.0 MicroMessenger/8", "Mozilla/5.0 Chrome/120", ""];
    for (const ua of agents) expect(isInDingTalk(ua)).toBe(detectWebView(ua) === "dingtalk");
    expect(isInDingTalk("Mozilla/5.0 dingtalk/7.0")).toBe(true);
  });

  it("缺省读 navigator.userAgent", async () => {
    const { isInDingTalk } = await loadModule();
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 DingTalk/7.0" });
    expect(isInDingTalk()).toBe(true);
  });
});

describe("loadDingTalkJsapi:注入", () => {
  it("已有 window.dd 时不注入脚本", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    const dd: DingTalkJsApi = {};
    setDd(dd);
    await expect(loadDingTalkJsapi()).resolves.toBe(dd);
    expect(scripts).toHaveLength(0);
  });

  it("缺省地址;并发共用同一次注入", async () => {
    const { loadDingTalkJsapi, DINGTALK_JSAPI_SRC } = await loadModule();
    const scripts = captureScripts();
    const first = loadDingTalkJsapi();
    const second = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" });
    expect(scripts).toHaveLength(1);
    expect(scripts[0]?.src).toBe(DINGTALK_JSAPI_SRC);
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(scripts[0], "load");
    await expect(first).resolves.toBe(dd);
    await expect(second).resolves.toBe(dd);
  });

  it("src 覆盖在首次注入时生效", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    void loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 5 }).catch(() => undefined);
    expect(scripts[0]?.src).toBe("https://mirror.example.com/dd.js");
  });

  it("integrity 写到标签上,未给 crossOrigin 时补 anonymous", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    void loadDingTalkJsapi({ integrity: "sha384-abc", loadTimeoutMs: 5 }).catch(() => undefined);
    expect(scripts[0]?.getAttribute("integrity")).toBe("sha384-abc");
    expect(scripts[0]?.getAttribute("crossorigin")).toBe("anonymous");
  });

  it("显式 crossOrigin 原样使用;不给 integrity 时不写两个属性", async () => {
    const first = await loadModule();
    const scripts = captureScripts();
    void first.loadDingTalkJsapi({ integrity: "sha384-abc", crossOrigin: "use-credentials", loadTimeoutMs: 5 }).catch(() => undefined);
    expect(scripts[0]?.getAttribute("crossorigin")).toBe("use-credentials");

    const second = await loadModule();
    void second.loadDingTalkJsapi({ loadTimeoutMs: 5 }).catch(() => undefined);
    expect(scripts[1]?.hasAttribute("integrity")).toBe(false);
    expect(scripts[1]?.hasAttribute("crossorigin")).toBe(false);
  });

  it("复用同地址已有的 <script>,不再追加新标签", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    const existing = document.createElement("script");
    existing.setAttribute("src", "https://mirror.example.com/dd.js");
    const realQuery = document.getElementsByTagName.bind(document);
    vi.spyOn(document, "getElementsByTagName").mockImplementation(((name: string) =>
      name === "script" ? [existing] : realQuery(name)) as typeof document.getElementsByTagName);
    const pending = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" });
    expect(scripts).toHaveLength(0);
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(existing, "load");
    await expect(pending).resolves.toBe(dd);
  });
});

describe("loadDingTalkJsapi:失败与超时", () => {
  it("加载失败摘掉标签,清掉在途状态,重试会重新注入", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    const failed = loadDingTalkJsapi();
    const remove = vi.spyOn(scripts[0] as HTMLScriptElement, "remove");
    fire(scripts[0], "error");
    expect(await stageOf(failed)).toBe("script_load_failed/load_error");
    expect(remove).toHaveBeenCalledTimes(1);

    const retry = loadDingTalkJsapi();
    expect(scripts).toHaveLength(2);
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(scripts[1], "load");
    await expect(retry).resolves.toBe(dd);
  });

  it("脚本加载完却没有 window.dd → script_load_failed,并摘掉标签", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    const pending = loadDingTalkJsapi();
    const remove = vi.spyOn(scripts[0] as HTMLScriptElement, "remove");
    fire(scripts[0], "load");
    expect(await stageOf(pending)).toBe("script_load_failed/no_dd_global");
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("加载超过 loadTimeoutMs → script_load_failed / load_timeout,摘标签,重试重新注入", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    const stalled = loadDingTalkJsapi({ loadTimeoutMs: 5 });
    const remove = vi.spyOn(scripts[0] as HTMLScriptElement, "remove");
    expect(await stageOf(stalled)).toBe("script_load_failed/load_timeout");
    expect(remove).toHaveBeenCalledTimes(1);

    void loadDingTalkJsapi({ loadTimeoutMs: 5 }).catch(() => undefined);
    expect(scripts).toHaveLength(2);
  });

  it("getAuthCode 的 script.loadTimeoutMs 转给脚本加载", async () => {
    const { getAuthCode } = await loadModule();
    captureScripts();
    expect(await stageOf(getAuthCode("corp-1", { script: { loadTimeoutMs: 5 } }))).toBe("script_load_failed/load_timeout");
  });

  it("哈希不符(浏览器拒绝执行,派发 error)→ script_load_failed / load_error,摘标签", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    const scripts = captureScripts();
    const pending = loadDingTalkJsapi({ integrity: "sha384-wrong" });
    const remove = vi.spyOn(scripts[0] as HTMLScriptElement, "remove");
    fire(scripts[0], "error");
    expect(await stageOf(pending)).toBe("script_load_failed/load_error");
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

/** 页面加载阶段;缺省 `loading`,需要「页面已加载完」的用例自己改成 `complete`。 */
function setReadyState(state: DocumentReadyState): void {
  Object.defineProperty(document, "readyState", { configurable: true, get: () => state });
}

/** 宿主自己写的同地址同步标签(`findScript` 能找到它)。 */
function hostScript(src: string): HTMLScriptElement {
  const node = document.createElement("script");
  node.setAttribute("src", src);
  node.async = false;
  const realQuery = document.getElementsByTagName.bind(document);
  vi.spyOn(document, "getElementsByTagName").mockImplementation(((name: string) =>
    name === "script" ? [node] : realQuery(name)) as typeof document.getElementsByTagName);
  return node;
}

/** Resource Timing 的条目:只说明取完了,不说明执行完了,不能据此判定「已结束」。 */
function stubResourceTiming(entries: Array<{ responseEnd: number }>): void {
  vi.spyOn(performance, "getEntriesByName").mockImplementation(((name: string, type?: string) =>
    type === "resource" && name === "https://mirror.example.com/dd.js" ? entries : []) as typeof performance.getEntriesByName);
}

describe("loadDingTalkJsapi:宿主标签", () => {
  beforeEach(() => setReadyState("loading"));
  afterEach(() => {
    Reflect.deleteProperty(document, "readyState");
  });

  it("同步宿主标签已取完(Resource Timing 有响应记录)但还没执行 → 不判为已结束,等 load / error", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    stubResourceTiming([{ responseEnd: 120 }]);
    setReadyState("complete");
    const remove = vi.spyOn(host, "remove");
    const pending = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 60_000 });
    // 按序执行:等前面的脚本执行完它才执行、派发 load
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(host, "load");
    await expect(pending).resolves.toBe(dd);

    const second = await loadModule();
    setDd(undefined);
    const failed = second.loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 60_000 });
    fire(host, "error");
    expect(await stageOf(failed)).toBe("script_load_failed/load_error");
    expect(remove).not.toHaveBeenCalled();
  });

  it("宿主标签还在加载(无响应记录)→ 继续等 load,事件到达后成功", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    stubResourceTiming([{ responseEnd: 0 }]);
    const pending = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 60_000 });
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(host, "load");
    await expect(pending).resolves.toBe(dd);
  });

  it("浏览器没有 Resource Timing 时不误判,退回等超时", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    hostScript("https://mirror.example.com/dd.js");
    vi.stubGlobal("performance", undefined);
    const outcome = await stageOf(loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 5 }));
    expect(outcome).toBe("script_load_failed/load_timeout");
  });

});

describe("loadDingTalkJsapi:宿主标签的失败与执行确认", () => {
  beforeEach(() => setReadyState("loading"));
  afterEach(() => {
    Reflect.deleteProperty(document, "readyState");
  });

  it("宿主标签加载失败 / 超时都不摘标签", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    const remove = vi.spyOn(host, "remove");
    const failed = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" });
    fire(host, "error");
    expect(await stageOf(failed)).toBe("script_load_failed/load_error");

    const second = await loadModule();
    const stalled = second.loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 5 });
    expect(await stageOf(stalled)).toBe("script_load_failed/load_timeout");
    expect(remove).not.toHaveBeenCalled();
  });

  it("旧 WebView 的 script.readyState 为 loaded → 判为已结束", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    Object.defineProperty(host, "readyState", { configurable: true, value: "loaded" });
    stubResourceTiming([]);
    const outcome = await stageOf(loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 60_000 }));
    expect(outcome).toBe("script_load_failed/no_dd_global");
  });

  it("页面已加载完后动态插入的同步宿主标签(async = false)仍在加载 → 不误判,继续等 load", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    stubResourceTiming([]);
    setReadyState("complete");
    const pending = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js", loadTimeoutMs: 60_000 });
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(host, "load");
    await expect(pending).resolves.toBe(dd);
  });

  it("超时那一刻 window.dd 已就绪 → 成功而不是失败", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const pending = loadDingTalkJsapi({ loadTimeoutMs: 5 });
    const dd: DingTalkJsApi = {};
    setDd(dd);
    await expect(pending).resolves.toBe(dd);
  });
});
