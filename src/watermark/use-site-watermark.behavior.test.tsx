// @vitest-environment happy-dom
/**
 * 用户风险:设置读不到时外壳被挡住或水印乱开;换账号后上一位的载荷挂到新账号头上(迟到响应);
 * 整分重取失败让隐水印消失;管理员保存后外壳不换新设置;打印页在设置落定前就开印(`settled` 过早)。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { WatermarkAdapter } from "./adapter";
import { SiteWatermark } from "./site-watermark";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkSession, type WatermarkSettings } from "./types";
import { useSiteWatermark, type SiteWatermarkState } from "./use-site-watermark";

vi.mock("./invisible-layers", () => ({
  mountInvisibleLayer: async () => ({ destroy: () => undefined }),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** 每次调用排一个待定的 Promise,测试按顺序手动落定。 */
function fakeAdapter() {
  const settingsCalls: Array<Deferred<WatermarkSettings>> = [];
  const sessionCalls: Array<Deferred<WatermarkSession | null>> = [];
  const listeners = new Set<(settings: WatermarkSettings) => void>();
  const adapter: WatermarkAdapter = {
    loadSettings: () => {
      const call = deferred<WatermarkSettings>();
      settingsCalls.push(call);
      return call.promise;
    },
    saveSettings: async (next) => next,
    loadSession: () => {
      const call = deferred<WatermarkSession | null>();
      sessionCalls.push(call);
      return call.promise;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const push = (settings: WatermarkSettings) => act(async () => listeners.forEach((listener) => listener(settings)));
  return { adapter, settingsCalls, sessionCalls, listeners, push };
}

const ON: WatermarkSettings = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, invisibleEnabled: true };

function session(wmId: number): WatermarkSession {
  return { wmId, siteId: 0, serverTime: new Date().toISOString(), minute: 0, payloadDigits: null };
}

async function land<T>(call: Deferred<T> | undefined, value: T): Promise<void> {
  await act(async () => call?.resolve(value));
}

async function fail(call: Deferred<unknown> | undefined): Promise<void> {
  await act(async () => call?.reject(new Error("network")));
}

let latest: SiteWatermarkState | null = null;

function Probe({ adapter, accountKey }: { adapter: WatermarkAdapter; accountKey: string | null }) {
  latest = useSiteWatermark({ adapter, accountKey });
  return null;
}

function state(): SiteWatermarkState {
  if (!latest) throw new Error("probe not rendered");
  return latest;
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  latest = null;
});

describe("useSiteWatermark", () => {
  it("accountKey 为 null:不取数、两项都关、未落定", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey={null} />);
    expect(fake.settingsCalls).toHaveLength(0);
    expect(fake.sessionCalls).toHaveLength(0);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().session).toBeNull();
    expect(state().settled).toBe(false);
  });

  it("设置与会话各自落定;两次都结束才 settled", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    await land(fake.sessionCalls[0], session(1));
    expect(state().session?.wmId).toBe(1);
    expect(state().settled).toBe(false);
    await land(fake.settingsCalls[0], ON);
    expect(state().settings).toEqual(ON);
    expect(state().settled).toBe(true);
  });

  it("设置读不到 → 两项都关;会话照常挂上;仍算落定", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await fail(fake.settingsCalls[0]);
    await land(fake.sessionCalls[0], session(1));
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().session?.wmId).toBe(1);
    expect(state().settled).toBe(true);
  });

  it("settingsLoaded:读取中 / 读取失败 / 身份未落定为 false;读取成功为 true", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey={null} />);
    expect(state().settingsLoaded).toBe(false);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u1" />);
    expect(state().settingsLoaded).toBe(false);
    await land(fake.settingsCalls[0], ON);
    expect(state().settingsLoaded).toBe(true);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u2" />);
    expect(state().settingsLoaded).toBe(false);
    await fail(fake.settingsCalls[1]);
    expect(state().settingsLoaded).toBe(false);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
  });

  it("settingsLoaded:读取期间收到保存推送 → true,之后读取失败也保持;读取失败后再收到推送 → true", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await fake.push(ON);
    expect(state().settingsLoaded).toBe(true);
    await fail(fake.settingsCalls[0]);
    expect(state().settings).toEqual(ON);
    expect(state().settingsLoaded).toBe(true);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u2" />);
    await fail(fake.settingsCalls[1]);
    expect(state().settingsLoaded).toBe(false);
    await fake.push(ON);
    expect(state().settingsLoaded).toBe(true);
  });
});

describe("useSiteWatermark:会话与推送", () => {
  it("会话首次读不到 → null;设置照常;仍算落定", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], ON);
    await fail(fake.sessionCalls[0]);
    expect(state().settings).toEqual(ON);
    expect(state().session).toBeNull();
    expect(state().settled).toBe(true);
  });

  it("onNeedSession:成功换新载荷,失败保留旧的", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], ON);
    await land(fake.sessionCalls[0], session(1));
    await act(async () => state().onNeedSession());
    await land(fake.sessionCalls[1], session(2));
    expect(state().session?.wmId).toBe(2);
    await act(async () => state().onNeedSession());
    await fail(fake.sessionCalls[2]);
    expect(state().session?.wmId).toBe(2);
    expect(state().settled).toBe(true);
  });

  it("并发重取:先发的后到不覆盖后发的结果", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.sessionCalls[0], session(1));
    await act(async () => state().onNeedSession());
    await act(async () => state().onNeedSession());
    await land(fake.sessionCalls[2], session(3));
    await land(fake.sessionCalls[1], session(2));
    expect(state().session?.wmId).toBe(3);
  });

  it("保存推送即时换上设置,不重取会话;读取期间收到推送,迟到的读取不盖掉推送值", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    const pushed = { ...ON, customText: "保存后" };
    await fake.push(pushed);
    expect(state().settings).toEqual(pushed);
    await land(fake.settingsCalls[0], ON);
    expect(state().settings).toEqual(pushed);
    expect(fake.sessionCalls).toHaveLength(1);
  });

  it("换账号:立即回到两项都关 / 无载荷并重取;上一位账号迟到的响应丢弃", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], ON);
    await land(fake.sessionCalls[0], session(1));
    await act(async () => state().onNeedSession());
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u2" />);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().session).toBeNull();
    expect(state().settled).toBe(false);
    expect(fake.settingsCalls).toHaveLength(2);
    // u1 的整分重取迟到:不能挂到 u2 头上
    await land(fake.sessionCalls[1], session(1));
    expect(state().session).toBeNull();
    await land(fake.sessionCalls[2], session(2));
    await land(fake.settingsCalls[1], DEFAULT_WATERMARK_SETTINGS);
    expect(state().session?.wmId).toBe(2);
    expect(state().settled).toBe(true);
  });

  it("换账号后旧账号的初次读取迟到也丢弃;旧订阅已退订", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u2" />);
    expect(fake.listeners.size).toBe(1);
    await land(fake.settingsCalls[0], ON);
    await land(fake.sessionCalls[0], session(1));
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().session).toBeNull();
  });

  it("身份退回 null(登出):回到两项都关并退订", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], ON);
    await view.rerender(<Probe adapter={fake.adapter} accountKey={null} />);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(fake.listeners.size).toBe(0);
    await act(async () => state().onNeedSession());
    expect(fake.sessionCalls).toHaveLength(1);
  });

  it("卸载后迟到的响应不报错,订阅已退", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await view.unmount();
    view = null;
    expect(fake.listeners.size).toBe(0);
    await land(fake.settingsCalls[0], ON);
    await fail(fake.sessionCalls[0]);
  });
});

describe("useSiteWatermark:回到先前的账号 / 换数据口", () => {
  const OFF_SAVED: WatermarkSettings = { ...DEFAULT_WATERMARK_SETTINGS, customText: "旧" };

  it("登出再登入同一账号(不刷新):不拿旧值冒充、settled 重新等,新读到的设置生效", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], OFF_SAVED);
    await land(fake.sessionCalls[0], session(1));
    expect(state().settled).toBe(true);
    await view.rerender(<Probe adapter={fake.adapter} accountKey={null} />);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u1" />);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().session).toBeNull();
    expect(state().settled).toBe(false);
    await land(fake.settingsCalls[1], ON);
    await land(fake.sessionCalls[1], session(2));
    expect(state().settings).toEqual(ON);
    expect(state().session?.wmId).toBe(2);
    expect(state().settled).toBe(true);
  });

  it("A→B→A 且 B 还没落定:回到 A 从空开始,A 的新读取生效,B 迟到的响应丢弃", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], OFF_SAVED);
    await land(fake.sessionCalls[0], session(1));
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u2" />);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u1" />);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().settled).toBe(false);
    await land(fake.settingsCalls[2], ON);
    await land(fake.sessionCalls[2], session(3));
    await land(fake.settingsCalls[1], OFF_SAVED);
    await land(fake.sessionCalls[1], session(2));
    expect(state().settings).toEqual(ON);
    expect(state().session?.wmId).toBe(3);
    expect(state().settled).toBe(true);
  });

  it("上一轮的推送不挡本轮的首次读取", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await fake.push(OFF_SAVED);
    await view.rerender(<Probe adapter={fake.adapter} accountKey={null} />);
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[1], ON);
    expect(state().settings).toEqual(ON);
  });

  it("旧一轮的整分重取迟到,不挡本轮会话", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    const stale = state().onNeedSession;
    await view.rerender(<Probe adapter={fake.adapter} accountKey="u2" />);
    await act(async () => stale());
    await land(fake.sessionCalls[2], session(9));
    await land(fake.sessionCalls[1], session(2));
    expect(state().session?.wmId).toBe(2);
  });

  it("同一账号重新挂载:重新读取,不复用上一个实例的值", async () => {
    const fake = fakeAdapter();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    await land(fake.settingsCalls[0], OFF_SAVED);
    await land(fake.sessionCalls[0], session(1));
    await view.unmount();
    view = await mount(<Probe adapter={fake.adapter} accountKey="u1" />);
    expect(state().settled).toBe(false);
    expect(fake.settingsCalls).toHaveLength(2);
    await land(fake.settingsCalls[1], ON);
    await land(fake.sessionCalls[1], session(2));
    expect(state().settings).toEqual(ON);
    expect(state().settled).toBe(true);
  });

  it("换数据口(同一账号):清空、重新取数并改订阅新数据口;旧数据口的响应与推送丢弃", async () => {
    const first = fakeAdapter();
    const second = fakeAdapter();
    view = await mount(<Probe adapter={first.adapter} accountKey="u1" />);
    await land(first.settingsCalls[0], OFF_SAVED);
    await land(first.sessionCalls[0], session(1));
    await view.rerender(<Probe adapter={second.adapter} accountKey="u1" />);
    expect(state().settings).toEqual(DEFAULT_WATERMARK_SETTINGS);
    expect(state().settled).toBe(false);
    expect(first.listeners.size).toBe(0);
    expect(second.listeners.size).toBe(1);
    await land(second.settingsCalls[0], ON);
    await land(second.sessionCalls[0], session(2));
    expect(state().settings).toEqual(ON);
    expect(state().settled).toBe(true);
    await first.push(OFF_SAVED);
    expect(state().settings).toEqual(ON);
  });
});

describe("SiteWatermark", () => {
  it("透传 className / testId;设置落定前只有包裹层,开了明水印后出现覆盖层", async () => {
    const fake = fakeAdapter();
    view = await mount(
      <SiteWatermark adapter={fake.adapter} accountKey="u1" identity={{ name: "王小明" }} className="h-full" testId="wm">
        <p data-test-id="content">内容</p>
      </SiteWatermark>,
    );
    const wrapper = byTestId(view.host, "wm");
    expect(wrapper.classList.contains("h-full")).toBe(true);
    expect(wrapper.firstElementChild).toBe(byTestId(view.host, "content"));
    expect(view.host.querySelector('[data-test-id="wm-visible"]')).toBeNull();
    await land(fake.settingsCalls[0], { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true });
    await land(fake.sessionCalls[0], session(1));
    await settle();
    expect(byTestId(view.host, "wm-visible").classList.contains("easy-watermark-visible")).toBe(true);
  });

  it("invisible={false}(打印纸面):隐水印打开时也不要载荷,只取一次会话", async () => {
    const fake = fakeAdapter();
    view = await mount(
      <SiteWatermark adapter={fake.adapter} accountKey="u1" identity={{ name: "王小明" }} invisible={false} testId="wm">
        <p>内容</p>
      </SiteWatermark>,
    );
    await land(fake.settingsCalls[0], { ...DEFAULT_WATERMARK_SETTINGS, invisibleEnabled: true });
    await land(fake.sessionCalls[0], session(1));
    await settle();
    expect(fake.sessionCalls).toHaveLength(1);
    expect(view.host.querySelector('[data-test-id="wm-visible"]')).toBeNull();
  });

  it("隐水印打开而载荷没有数字:EasyWatermark 经 onNeedSession 重取会话", async () => {
    const fake = fakeAdapter();
    view = await mount(
      <SiteWatermark adapter={fake.adapter} accountKey="u1" identity={{ name: "王小明" }} testId="wm">
        <p>内容</p>
      </SiteWatermark>,
    );
    await land(fake.sessionCalls[0], session(1));
    await land(fake.settingsCalls[0], { ...DEFAULT_WATERMARK_SETTINGS, invisibleEnabled: true });
    await settle();
    expect(fake.sessionCalls.length).toBeGreaterThan(1);
  });
});
