// @vitest-environment happy-dom
/**
 * 用户风险:明水印 antd 部分分包取不到时,覆盖层空着却撤掉 `aria-busy`,自动打印 / 「打印」照样出一张没有水印的纸;
 * 挂着的外壳一直不重试,网络恢复后也要整页刷新才有水印;失败无人知晓、用户也没有可点的「重试」。
 * 加载器换成可控的导入(失败 / 成功),部件换成桩;定时器用假的,推进退避。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";

type Loader = ReturnType<typeof import("./visible-mark-loader").createVisibleMarkLoader>;

const control = vi.hoisted(() => ({ fail: true, calls: 0, create: null as null | (() => Loader), loader: null as null | Loader }));

// 每个用例一个新加载器(模块级缓存不串到下一个用例)
vi.mock("./visible-mark-loader", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./visible-mark-loader")>();
  control.create = () =>
    actual.createVisibleMarkLoader(() => {
      control.calls += 1;
      if (control.fail) return Promise.reject(new Error("ChunkLoadError"));
      return Promise.resolve({ VisibleMark: ({ onDrawn }: { onDrawn: () => void }) => <button type="button" data-test-id="mark-stub" onClick={onDrawn} /> });
    });
  return { ...actual, useVisibleMark: (onFailed: (cause: unknown) => void) => control.loader!.useVisibleMark(onFailed) };
});

import { EasyWatermark } from "./easy-watermark";
import { PrintDocument } from "../print/print-document";
import { PrintBlockedError, waitForPrintable } from "../print/print-ready";
import { PRINT_STATUS_IDLE, setPrintStatus } from "../print/print-status";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkLayerError } from "./types";
import { VISIBLE_MARK_RETRY_DELAYS_MS } from "./visible-mark-loader";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identity = { name: "王小明" };
const ON = { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true };

let view: MountedView | null = null;

beforeEach(() => {
  control.fail = true;
  control.calls = 0;
  control.loader = control.create!();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame"] });
  Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() }, configurable: true });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  setPrintStatus(PRINT_STATUS_IDLE);
});

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function layer(): HTMLElement {
  return document.querySelector<HTMLElement>("[data-test-id='wm-visible']")!;
}

describe("明水印分包取不到", () => {
  it("挂着期间按退避自动重试;用尽后标 data-print-blocked、报 load 一次、给出重试;打印被拦下", async () => {
    const onLayerError = vi.fn<(error: WatermarkLayerError) => void>();
    view = await mount(<EasyWatermark settings={ON} identity={identity} onLayerError={onLayerError} testId="wm"><p>内容</p></EasyWatermark>);
    await advance(0);
    expect(control.calls).toBe(1);
    expect(layer().getAttribute("aria-busy")).toBe("true");
    expect(layer().hasAttribute("data-print-blocked")).toBe(false);
    for (const [index, delay] of VISIBLE_MARK_RETRY_DELAYS_MS.entries()) {
      await advance(delay);
      expect(control.calls).toBe(index + 2);
    }
    expect(layer().getAttribute("aria-busy")).toBe("true");
    expect(layer().getAttribute("data-print-blocked")).toBe("watermark");
    expect(onLayerError).toHaveBeenCalledTimes(1);
    expect(onLayerError.mock.calls[0]![0]).toMatchObject({ code: "load", layer: "visible" });
    const notice = document.querySelector<HTMLElement>("[data-test-id='wm-visible-failed']");
    expect(notice?.getAttribute("role")).toBe("alert");
    expect(notice?.textContent).toContain("水印加载失败");

    const printed = waitForPrintable(view.host).catch((error: unknown) => error);
    await advance(0);
    expect(await printed).toBeInstanceOf(PrintBlockedError);

    // 用尽后不再自己请求
    await advance(60_000);
    expect(control.calls).toBe(VISIBLE_MARK_RETRY_DELAYS_MS.length + 1);
  });

  it("点「重试」重新加载:成功即揭示水印、撤掉拦截与提示,画好后放行打印", async () => {
    view = await mount(<EasyWatermark settings={ON} identity={identity} testId="wm"><p>内容</p></EasyWatermark>);
    for (const delay of [0, ...VISIBLE_MARK_RETRY_DELAYS_MS]) await advance(delay);
    const retry = document.querySelector<HTMLElement>("[data-test-id='wm-visible-failed'] button")!;
    control.fail = false;
    await act(async () => retry.click());
    await advance(0);
    const stub = document.querySelector<HTMLElement>("[data-test-id='mark-stub']");
    expect(stub).not.toBeNull();
    expect(layer().hasAttribute("data-print-blocked")).toBe(false);
    expect(document.querySelector("[data-test-id='wm-visible-failed']")).toBeNull();
    await act(async () => stub!.click());
    expect(layer().hasAttribute("aria-busy")).toBe(false);
    const done = vi.fn();
    void waitForPrintable(view.host).then(done);
    await advance(0);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("重试期间恢复网络:下一次自动重试即揭示,不报错", async () => {
    const onLayerError = vi.fn();
    view = await mount(<EasyWatermark settings={ON} identity={identity} onLayerError={onLayerError} testId="wm"><p>内容</p></EasyWatermark>);
    await advance(0);
    control.fail = false;
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[0]!);
    expect(document.querySelector("[data-test-id='mark-stub']")).not.toBeNull();
    expect(onLayerError).not.toHaveBeenCalled();
  });
});

function printStatusText(): string | null {
  return document.querySelector("[data-test-id='doc-print-status']")?.textContent ?? null;
}

function mountPrintPage() {
  return mount(
    <PrintDocument title="单据" ready testId="doc" locale="zh-CN">
      <EasyWatermark settings={ON} identity={identity} invisible={false} testId="wm">
        <p>内容</p>
      </EasyWatermark>
    </PrintDocument>,
  );
}

async function drawStub() {
  const stub = document.querySelector<HTMLElement>("[data-test-id='mark-stub']");
  expect(stub).not.toBeNull();
  await act(async () => stub!.click());
}

describe("打印纸面里的明水印在重试", () => {
  let print: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    print = vi.fn();
    window.print = print as unknown as typeof window.print;
  });

  it("末次自动重试(17 秒后)才取到:自动打印不放弃,工具栏先提示等待,画好后打印一次", async () => {
    view = await mountPrintPage();
    await advance(0);
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[0]!);
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[1]!);
    await advance(3_500);
    expect(print).not.toHaveBeenCalled();
    expect(printStatusText()).toBe("正在加载，就绪后打印");
    control.fail = false;
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[2]! - 3_400);
    await drawStub();
    await advance(200);
    expect(print).toHaveBeenCalledTimes(1);
    expect(printStatusText()).toBeNull();
  });

  it("重试用尽:工具栏提示未就绪、不打印;点「重试」画好后提示消失并接着自动打印", async () => {
    view = await mountPrintPage();
    for (const delay of [0, ...VISIBLE_MARK_RETRY_DELAYS_MS]) await advance(delay);
    await advance(200);
    expect(print).not.toHaveBeenCalled();
    const status = document.querySelector<HTMLElement>("[data-test-id='doc-print-status']");
    expect(status?.textContent).toBe("部分内容未就绪，暂不能打印");
    expect(status?.getAttribute("role")).toBe("alert");
    expect(status?.dataset.reason).toBe("watermark");
    control.fail = false;
    await act(async () => document.querySelector<HTMLElement>("[data-test-id='wm-visible-failed'] button")!.click());
    await advance(0);
    expect(print).not.toHaveBeenCalled();
    await drawStub();
    await advance(200);
    expect(print).toHaveBeenCalledTimes(1);
    expect(printStatusText()).toBeNull();
  });

  it("手动「打印」在重试期间:等到画好再打印,不静默放弃", async () => {
    view = await mount(
      <PrintDocument title="单据" ready autoPrint={false} testId="doc" locale="zh-CN">
        <EasyWatermark settings={ON} identity={identity} invisible={false} testId="wm">
          <p>内容</p>
        </EasyWatermark>
      </PrintDocument>,
    );
    await advance(0);
    await act(async () => document.querySelector<HTMLElement>("[data-test-id='doc-print']")!.click());
    await advance(11_000);
    expect(printStatusText()).toBe("正在加载，就绪后打印");
    control.fail = false;
    await advance(VISIBLE_MARK_RETRY_DELAYS_MS[2]!);
    await drawStub();
    await advance(200);
    expect(print).toHaveBeenCalledTimes(1);
    expect(printStatusText()).toBeNull();
  });
});
