// @vitest-environment happy-dom
/**
 * 用户风险:关掉水印后页面上仍有层(或仍在加载隐水印编码器);没有载荷数字时挂出空的隐水印;
 * 管理员调了深浅 / 字号 / 密度,页面上的明水印不变(或深色主题、打印用错透明度);
 * 时间行停在打开页面那一分钟、或按本机错时钟走;整分后不重取载荷(底纹里的分钟永远是旧的)。
 * antd 部分(visible-mark)与隐水印分包(invisible-layers)换成桩:只看 EasyWatermark 的编排。
 */
import { act } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";

const mounted = vi.fn();
const destroyed = vi.fn();

vi.mock("./visible-mark", () => ({
  VisibleMark: ({ lines, style, onDrawn }: { lines: readonly string[]; style: { color: string; fontSize: number; gap: number }; onDrawn: () => void }) => (
    <button
      type="button"
      data-test-id="mark-stub"
      data-lines={lines.join("|")}
      data-color={style.color}
      data-font-size={style.fontSize}
      data-gap={style.gap}
      onClick={onDrawn}
    />
  ),
}));

vi.mock("./invisible-layers", () => ({
  mountInvisibleLayer: async (options: { digits: string; scheme: string; codecStyle?: object }) => {
    mounted(options);
    return { destroy: () => destroyed(options.digits) };
  },
}));

import { EasyWatermark } from "./easy-watermark";
import { preloadVisibleMark } from "./visible-mark-loader";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkIdentity, type WatermarkSession, type WatermarkSettings } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identity: WatermarkIdentity = { name: "王小明", username: "wangxm" };
const LOCAL_NOW = Date.UTC(2026, 9, 18, 8, 12, 0);
const session: WatermarkSession = { wmId: 42, siteId: 0, serverTime: "2026-10-18T08:12:30.000Z", minute: 0, payloadDigits: "001234567890123456789012" };

function settings(patch: Partial<WatermarkSettings>): WatermarkSettings {
  return { ...DEFAULT_WATERMARK_SETTINGS, ...patch };
}

let view: MountedView | null = null;

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function visibleLayer(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-test-id='wm-visible']");
}

// 明水印 antd 部分是按需分包:先备好,挂载即同步可用(按需加载本身见 visible-mark-loader.behavior.test.tsx)
beforeAll(async () => {
  await preloadVisibleMark();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(LOCAL_NOW);
  mounted.mockReset();
  destroyed.mockReset();
});

afterEach(async () => {
  document.documentElement.removeAttribute("data-color-scheme");
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

describe("EasyWatermark 层的挂与撤", () => {
  it("两项都关:只有包裹层与内容,不渲染覆盖层、不加载隐水印", async () => {
    view = await mount(<EasyWatermark settings={settings({})} identity={identity} session={session} testId="wm"><p>内容</p></EasyWatermark>);
    await flush();
    expect(document.querySelector("[data-test-id='wm']")?.textContent).toBe("内容");
    expect(visibleLayer()).toBeNull();
    expect(mounted).not.toHaveBeenCalled();
  });

  it("明水印:覆盖层带打印配色类,画好之前 aria-busy,画好后撤掉", async () => {
    view = await mount(<EasyWatermark settings={settings({ visibleEnabled: true, includeAccount: true })} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
    await flush();
    const layer = visibleLayer()!;
    expect(layer.classList.contains("easy-watermark-visible")).toBe(true);
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(layer.getAttribute("aria-busy")).toBe("true");
    const stub = layer.querySelector<HTMLElement>("[data-test-id='mark-stub']")!;
    expect(stub.dataset.lines).toBe("王小明|wangxm");
    await act(async () => stub.click());
    expect(layer.hasAttribute("aria-busy")).toBe(false);
    expect(mounted).not.toHaveBeenCalled();
  });

  it("隐水印:没有载荷数字不挂;有数字挂上;关掉即撤", async () => {
    const invisible = settings({ invisibleEnabled: true });
    view = await mount(<EasyWatermark settings={invisible} identity={identity} session={{ ...session, payloadDigits: null }}><p>内容</p></EasyWatermark>);
    await flush();
    expect(mounted).not.toHaveBeenCalled();
    await view.rerender(<EasyWatermark settings={invisible} identity={identity} session={session}><p>内容</p></EasyWatermark>);
    await flush();
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(mounted.mock.calls[0]![0]).toMatchObject({ digits: session.payloadDigits, scheme: "light" });
    expect(visibleLayer()).toBeNull();
    await view.rerender(<EasyWatermark settings={settings({})} identity={identity} session={session}><p>内容</p></EasyWatermark>);
    await flush();
    expect(destroyed).toHaveBeenCalledWith(session.payloadDigits);
  });

  it("codecStyle 原样交给覆盖层;同值的新对象不重建,改值才重建", async () => {
    const invisible = settings({ invisibleEnabled: true });
    view = await mount(<EasyWatermark settings={invisible} identity={identity} session={session}><p>内容</p></EasyWatermark>);
    await flush();
    await view.rerender(<EasyWatermark settings={invisible} identity={identity} session={session} codecStyle={{ amplitude: 6, cellPx: 8 }}><p>内容</p></EasyWatermark>);
    await flush();
    expect(mounted).toHaveBeenCalledTimes(2);
    expect(mounted.mock.calls[1]![0].codecStyle).toEqual({ amplitude: 6, cellPx: 8 });
    await view.rerender(<EasyWatermark settings={invisible} identity={identity} session={session} codecStyle={{ amplitude: 6, cellPx: 8 }}><p>内容</p></EasyWatermark>);
    await flush();
    expect(mounted).toHaveBeenCalledTimes(2);
    // 部分覆盖:只给幅度也照常挂层(缺的一项由覆盖层并入缺省值)
    await view.rerender(<EasyWatermark settings={invisible} identity={identity} session={session} codecStyle={{ amplitude: 3 }}><p>内容</p></EasyWatermark>);
    await flush();
    expect(mounted).toHaveBeenCalledTimes(3);
    expect(mounted.mock.calls[2]![0].codecStyle).toMatchObject({ amplitude: 3 });
  });

  it("隐水印随屏幕深浅色重建;只改明水印样式、打印前后都不重建", async () => {
    const both = settings({ visibleEnabled: true, invisibleEnabled: true });
    view = await mount(<EasyWatermark settings={both} identity={identity} session={session}><p>内容</p></EasyWatermark>);
    await flush();
    expect(mounted).toHaveBeenCalledTimes(1);
    await view.rerender(<EasyWatermark settings={{ ...both, visibleOpacity: 20, visibleGap: 200 }} identity={identity} session={session}><p>内容</p></EasyWatermark>);
    await act(async () => void window.dispatchEvent(new Event("beforeprint")));
    await act(async () => void window.dispatchEvent(new Event("afterprint")));
    await flush();
    expect(mounted).toHaveBeenCalledTimes(1);
    await act(async () => void document.documentElement.setAttribute("data-color-scheme", "dark"));
    await flush();
    expect(mounted).toHaveBeenCalledTimes(2);
    expect(mounted.mock.calls[1]![0]).toMatchObject({ scheme: "dark" });
    expect(destroyed).toHaveBeenCalledWith(session.payloadDigits);
  });
});

describe("EasyWatermark 明水印样式取设置", () => {
  const stub = () => document.querySelector<HTMLElement>("[data-test-id='mark-stub']")!;

  it("缺省 10% / 16px / 间距 120;深浅、字号、间距按设置画", async () => {
    view = await mount(<EasyWatermark settings={settings({ visibleEnabled: true })} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset).toMatchObject({ color: "rgba(31, 35, 41, 0.1)", fontSize: "16", gap: "120" });
    await view.rerender(<EasyWatermark settings={settings({ visibleEnabled: true, visibleOpacity: 20, visibleFontSize: 24, visibleGap: 200 })} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset).toMatchObject({ color: "rgba(31, 35, 41, 0.2)", fontSize: "24", gap: "200" });
  });

  it("深色主题透明度 ×0.8;打印(beforeprint)与 scheme=light 用浅色原值", async () => {
    document.documentElement.setAttribute("data-color-scheme", "dark");
    const on = settings({ visibleEnabled: true, visibleOpacity: 20 });
    view = await mount(<EasyWatermark settings={on} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset.color).toMatch(/, 0\.16\)$/);
    await act(async () => void window.dispatchEvent(new Event("beforeprint")));
    expect(stub().dataset.color).toBe("rgba(31, 35, 41, 0.2)");
    await act(async () => void window.dispatchEvent(new Event("afterprint")));
    await view.rerender(<EasyWatermark settings={on} identity={identity} scheme="light"><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset.color).toBe("rgba(31, 35, 41, 0.2)");
  });

  it("越界 / 非数字的设置夹回范围", async () => {
    const wild = settings({ visibleEnabled: true, visibleOpacity: 99, visibleFontSize: 4, visibleGap: Number.NaN });
    view = await mount(<EasyWatermark settings={wild} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset).toMatchObject({ color: "rgba(31, 35, 41, 0.3)", fontSize: "12", gap: "120" });
  });

  it("非整数 / 不在档位的值:深浅、字号取整,间距对齐 8 的档位", async () => {
    view = await mount(<EasyWatermark settings={settings({ visibleEnabled: true, visibleOpacity: 12.6, visibleFontSize: 17.4, visibleGap: 124 })} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset).toMatchObject({ color: "rgba(31, 35, 41, 0.13)", fontSize: "17", gap: "128" });
    await view.rerender(<EasyWatermark settings={settings({ visibleEnabled: true, visibleGap: 123 })} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(stub().dataset.gap).toBe("120");
  });

  it("只改深浅 / 字号 / 间距(文字不变):覆盖层重新 aria-busy,等重新画好", async () => {
    const on = settings({ visibleEnabled: true });
    view = await mount(<EasyWatermark settings={on} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
    await flush();
    await act(async () => stub().click());
    expect(visibleLayer()!.hasAttribute("aria-busy")).toBe(false);
    for (const patch of [{ visibleOpacity: 12 }, { visibleFontSize: 20 }, { visibleGap: 160 }]) {
      await view.rerender(<EasyWatermark settings={{ ...on, ...patch }} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
      await flush();
      expect(visibleLayer()!.getAttribute("aria-busy")).toBe("true");
      await act(async () => stub().click());
      expect(visibleLayer()!.hasAttribute("aria-busy")).toBe(false);
    }
  });
});

describe("EasyWatermark 整分刷新", () => {
  it("按服务端时间走:整分 +1 秒更新时间行并调 onNeedSession", async () => {
    const onNeedSession = vi.fn();
    // 服务端比本机快 30 秒:本机再过 31 秒 = 服务端 08:13:01
    view = await mount(
      <EasyWatermark settings={settings({ visibleEnabled: true, includeDatetime: true })} identity={identity} session={session} onNeedSession={onNeedSession} testId="wm"><p>内容</p></EasyWatermark>,
    );
    await flush();
    const lines = () => visibleLayer()!.querySelector<HTMLElement>("[data-test-id='mark-stub']")!.dataset.lines;
    expect(lines()).toBe("王小明|2026-10-18 16:12");
    await flush(30_999);
    expect(onNeedSession).not.toHaveBeenCalled();
    await flush(1);
    expect(onNeedSession).toHaveBeenCalledTimes(1);
    expect(lines()).toBe("王小明|2026-10-18 16:13");
    await flush(60_000);
    expect(onNeedSession).toHaveBeenCalledTimes(2);
  });

  it("invisible={false}(打印纸面):设置开着也不挂隐水印", async () => {
    view = await mount(<EasyWatermark settings={settings({ visibleEnabled: true, invisibleEnabled: true })} identity={identity} session={session} invisible={false} testId="wm"><p>内容</p></EasyWatermark>);
    await flush();
    expect(visibleLayer()).not.toBeNull();
    expect(mounted).not.toHaveBeenCalled();
  });

  it("新会话到达(数字变了)即重建隐水印", async () => {
    const invisible = settings({ invisibleEnabled: true });
    view = await mount(<EasyWatermark settings={invisible} identity={identity} session={session}><p>内容</p></EasyWatermark>);
    await flush();
    const next = { ...session, serverTime: "2026-10-18T08:13:01.000Z", payloadDigits: "001234567890123456780000" };
    await view.rerender(<EasyWatermark settings={invisible} identity={identity} session={next}><p>内容</p></EasyWatermark>);
    await flush();
    expect(destroyed).toHaveBeenCalledWith(session.payloadDigits);
    expect(mounted).toHaveBeenLastCalledWith(expect.objectContaining({ digits: next.payloadDigits }));
  });
});

describe("EasyWatermark 打印恒用浅色", () => {
  const LIGHT = "rgba(31, 35, 41, 0.1)";
  const markColor = () => document.querySelector<HTMLElement>("[data-test-id='mark-stub']")!.dataset.color;
  const visibleOn = settings({ visibleEnabled: true });

  it("深色主题 + 打印纸面(.eui-print-doc 内):明水印用浅色一档", async () => {
    document.documentElement.setAttribute("data-color-scheme", "dark");
    view = await mount(<div className="eui-print-doc"><EasyWatermark settings={visibleOn} identity={identity} invisible={false}><p>纸面</p></EasyWatermark></div>);
    await flush();
    expect(markColor()).toBe(LIGHT);
  });

  it("深色主题的应用外壳:平时深色一档,beforeprint 转浅色,afterprint 恢复", async () => {
    document.documentElement.setAttribute("data-color-scheme", "dark");
    view = await mount(<EasyWatermark settings={visibleOn} identity={identity}><p>内容</p></EasyWatermark>);
    await flush();
    expect(markColor()).not.toBe(LIGHT);
    await act(async () => void window.dispatchEvent(new Event("beforeprint")));
    expect(markColor()).toBe(LIGHT);
    await act(async () => void window.dispatchEvent(new Event("afterprint")));
    expect(markColor()).not.toBe(LIGHT);
  });

  it("水印由关转开:立即调 onNeedSession(手里的会话可能已旧)", async () => {
    const onNeedSession = vi.fn();
    view = await mount(<EasyWatermark settings={settings({})} identity={identity} session={session} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    await view.rerender(<EasyWatermark settings={visibleOn} identity={identity} session={session} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).toHaveBeenCalledTimes(1);
  });

  it("明水印开着时再开隐水印:手里的会话没有载荷数字,立即重取一次;服务端仍给 null 不反复重取", async () => {
    const onNeedSession = vi.fn();
    const bare = { ...session, payloadDigits: null };
    const both = settings({ visibleEnabled: true, invisibleEnabled: true });
    view = await mount(<EasyWatermark settings={visibleOn} identity={identity} session={bare} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).not.toHaveBeenCalled();
    await view.rerender(<EasyWatermark settings={both} identity={identity} session={bare} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).toHaveBeenCalledTimes(1);
    await view.rerender(<EasyWatermark settings={both} identity={identity} session={{ ...bare, serverTime: "2026-10-18T08:12:31.000Z" }} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).toHaveBeenCalledTimes(1);
    await view.rerender(<EasyWatermark settings={both} identity={identity} session={session} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).toHaveBeenCalledTimes(1);
    expect(mounted).toHaveBeenLastCalledWith(expect.objectContaining({ digits: session.payloadDigits }));
  });

  it("再开隐水印时手里已有载荷数字不重取;两项同时由关转开只重取一次", async () => {
    const onNeedSession = vi.fn();
    const both = settings({ visibleEnabled: true, invisibleEnabled: true });
    view = await mount(<EasyWatermark settings={visibleOn} identity={identity} session={session} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    await view.rerender(<EasyWatermark settings={both} identity={identity} session={session} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).not.toHaveBeenCalled();
    const bare = { ...session, payloadDigits: null };
    await view.rerender(<EasyWatermark settings={settings({})} identity={identity} session={bare} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    await view.rerender(<EasyWatermark settings={both} identity={identity} session={bare} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    expect(onNeedSession).toHaveBeenCalledTimes(1);
  });

  it("标签页恢复:visibilitychange 与 focus 接连到达只重取一次会话;隔开后再次恢复照常重取", async () => {
    const onNeedSession = vi.fn();
    view = await mount(<EasyWatermark settings={visibleOn} identity={identity} session={session} onNeedSession={onNeedSession}><p>内容</p></EasyWatermark>);
    await flush();
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    expect(onNeedSession).toHaveBeenCalledTimes(1);
    await flush(2_000);
    await act(async () => void window.dispatchEvent(new Event("focus")));
    expect(onNeedSession).toHaveBeenCalledTimes(2);
  });
});
