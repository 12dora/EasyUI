// @vitest-environment happy-dom
/**
 * 用户风险:宿主自己在页面里写了钉钉脚本标签,它已执行完却没有 `window.dd`(被拦截 / 执行失败),
 * 免登空等满 8 秒才报错;或者反复重试在同一个宿主标签上越挂越多监听。
 * 锁住:文档就绪后复用宿主标签最多等 2 秒(等待中变为就绪也重排),仍在下载的标签照常成功,每次结算摘掉自己的监听。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DingTalkAuthError as AuthErrorType, DingTalkJsApi } from "./jsapi";

async function loadModule() {
  vi.resetModules();
  return import("./jsapi");
}

function setDd(dd: DingTalkJsApi | undefined): void {
  (window as unknown as { dd?: DingTalkJsApi }).dd = dd;
}

/** 拦截脚本注入:不真的联网。 */
function captureScripts(): void {
  vi.spyOn(document.head, "appendChild").mockImplementation(((node: Node) => node) as typeof document.head.appendChild);
}

function fire(script: HTMLScriptElement, type: "load" | "error"): void {
  script.dispatchEvent(new Event(type));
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

function setReadyState(state: DocumentReadyState): void {
  Object.defineProperty(document, "readyState", { configurable: true, get: () => state });
}

/** 宿主自己写的同地址标签(`findScript` 能找到它)。 */
function hostScript(src: string): HTMLScriptElement {
  const node = document.createElement("script");
  node.setAttribute("src", src);
  node.async = false;
  const realQuery = document.getElementsByTagName.bind(document);
  vi.spyOn(document, "getElementsByTagName").mockImplementation(((name: string) =>
    name === "script" ? [node] : realQuery(name)) as typeof document.getElementsByTagName);
  return node;
}

/** 记下 Promise 的结果(不 await,便于在推进计时器的过程中查看是否已结算)。 */
function track(promise: Promise<unknown>): { outcome: string | null } {
  const state: { outcome: string | null } = { outcome: null };
  void stageOf(promise).then((outcome) => {
    state.outcome = outcome;
  });
  return state;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  setDd(undefined);
  Reflect.deleteProperty(document, "readyState");
  vi.restoreAllMocks();
});

describe("loadDingTalkJsapi:页面已加载完时复用宿主标签", () => {
  it("已执行完却没有 window.dd(Chromium 无 readyState、load 不会再来):约 2 秒判 no_dd_global,不等满超时;标签保留", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    host.async = true;
    const remove = vi.spyOn(host, "remove");
    setReadyState("complete");
    const state = track(loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" }));
    await vi.advanceTimersByTimeAsync(1999);
    expect(state.outcome).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(state.outcome).toBe("script_load_failed/no_dd_global");
    expect(remove).not.toHaveBeenCalled();
  });

  it("页面加载完后才插入、仍在下载的宿主标签:等待期内到达的 load 照常成功", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    host.async = true;
    setReadyState("complete");
    const pending = loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" });
    await vi.advanceTimersByTimeAsync(1500);
    const dd: DingTalkJsApi = {};
    setDd(dd);
    fire(host, "load");
    await expect(pending).resolves.toBe(dd);
  });

  it("页面还在加载(interactive):宿主标签可能还在途,照旧等满 loadTimeoutMs 才判 load_timeout", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    hostScript("https://mirror.example.com/dd.js");
    setReadyState("interactive");
    const state = track(loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" }));
    await vi.advanceTimersByTimeAsync(7999);
    expect(state.outcome).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(state.outcome).toBe("script_load_failed/load_timeout");
  });
});

describe("loadDingTalkJsapi:复用宿主标签的重排与监听清理", () => {
  it("等待中文档变为就绪(interactive → complete):按新的上限重排,从开始计时约 2 秒判 no_dd_global", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    hostScript("https://mirror.example.com/dd.js");
    setReadyState("interactive");
    const state = track(loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" }));
    await vi.advanceTimersByTimeAsync(500);
    setReadyState("complete");
    document.dispatchEvent(new Event("readystatechange"));
    await vi.advanceTimersByTimeAsync(1499);
    expect(state.outcome).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(state.outcome).toBe("script_load_failed/no_dd_global");
  });

  it("反复重试复用同一个宿主标签:每次结算都摘掉本次的监听,不越挂越多", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    const host = hostScript("https://mirror.example.com/dd.js");
    setReadyState("complete");
    const added = vi.spyOn(host, "addEventListener");
    const removed = vi.spyOn(host, "removeEventListener");
    const removedFromDocument = vi.spyOn(document, "removeEventListener");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const state = track(loadDingTalkJsapi({ src: "https://mirror.example.com/dd.js" }));
      await vi.advanceTimersByTimeAsync(2000);
      expect(state.outcome).toBe("script_load_failed/no_dd_global");
    }
    const count = (spy: typeof added | typeof removed, type: string) => spy.mock.calls.filter(([name]) => name === type).length;
    // 「load」多出的一个是每个标签只挂一次的执行记录监听。
    expect(count(added, "load")).toBe(4);
    expect(count(removed, "load")).toBe(3);
    expect(count(added, "error")).toBe(3);
    expect(count(removed, "error")).toBe(3);
    expect(removedFromDocument.mock.calls.filter(([name]) => name === "readystatechange")).toHaveLength(3);
  });

  it("本库自己注入的标签不缩短等待:页面已加载完也等满 loadTimeoutMs", async () => {
    const { loadDingTalkJsapi } = await loadModule();
    captureScripts();
    setReadyState("complete");
    const state = track(loadDingTalkJsapi());
    await vi.advanceTimersByTimeAsync(2000);
    expect(state.outcome).toBeNull();
    await vi.advanceTimersByTimeAsync(6000);
    expect(state.outcome).toBe("script_load_failed/load_timeout");
  });
});
