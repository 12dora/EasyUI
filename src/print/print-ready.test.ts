// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VISIBLE_MARK_RETRY_DELAYS_MS } from "../watermark/visible-mark-loader";
import {
  AUTO_PRINT_TIMEOUT_MS,
  PrintBlockedError,
  REQUIRED_PART_TIMEOUT_MS,
  autoPrintEnabled,
  closePrintPage,
  printBlocker,
  printWhenReady,
  resetPrintStatus,
  sheetSettled,
  waitForPrintable,
  waitForUnblocked,
} from "./print-ready";
import { clearPrintStatuses, getPrintStatus } from "./print-status";

function sheetWith(html: string): HTMLElement {
  const sheet = document.createElement("article");
  sheet.innerHTML = html;
  return sheet;
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() }, configurable: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  clearPrintStatuses();
  document.body.replaceChildren();
});

describe("autoPrintEnabled", () => {
  it("只有 autoprint=0 关闭自动打印", () => {
    expect(autoPrintEnabled("?autoprint=0")).toBe(false);
    expect(autoPrintEnabled("?a=1&autoprint=0")).toBe(false);
    expect(autoPrintEnabled("?autoprint=1")).toBe(true);
    expect(autoPrintEnabled("")).toBe(true);
  });
});

describe("sheetSettled", () => {
  it("无纸面、无占位视为已落定;aria-busy 占位未落定", () => {
    expect(sheetSettled(null)).toBe(true);
    expect(sheetSettled(sheetWith("<p>正文</p>"))).toBe(true);
    expect(sheetSettled(sheetWith('<span aria-busy="true"></span>'))).toBe(false);
  });
});

describe("waitForPrintable", () => {
  it("已落定时立即放行", async () => {
    const done = vi.fn();
    void waitForPrintable(sheetWith("<p>正文</p>")).then(done);
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("占位一直在时,到兜底超时才放行", async () => {
    const done = vi.fn();
    void waitForPrintable(sheetWith('<span aria-busy="true"></span>')).then(done);
    await vi.advanceTimersByTimeAsync(AUTO_PRINT_TIMEOUT_MS - 100);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("占位换成内容后下一轮轮询放行", async () => {
    const sheet = sheetWith('<span aria-busy="true"></span>');
    const done = vi.fn();
    void waitForPrintable(sheet).then(done);
    await vi.advanceTimersByTimeAsync(300);
    expect(done).not.toHaveBeenCalled();
    sheet.innerHTML = "<p>正文</p>";
    await vi.advanceTimersByTimeAsync(150);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe("waitForPrintable 中止与清理", () => {
  it("放行后不留轮询与超时定时器", async () => {
    const done = vi.fn();
    void waitForPrintable(sheetWith("<p>正文</p>")).then(done);
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("中止:立即拒绝、停止轮询、清掉 10s 定时器", async () => {
    const controller = new AbortController();
    const failed = vi.fn();
    void waitForPrintable(sheetWith('<span aria-busy="true"></span>'), { signal: controller.signal }).catch(failed);
    await vi.advanceTimersByTimeAsync(300);
    controller.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("已中止的 signal 直接拒绝", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(waitForPrintable(null, { signal: controller.signal })).rejects.toBeDefined();
  });

  it("自定义 timeoutMs", async () => {
    const done = vi.fn();
    void waitForPrintable(sheetWith('<span aria-busy="true"></span>'), { timeoutMs: 500 }).then(done);
    await vi.advanceTimersByTimeAsync(600);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe("printWhenReady", () => {
  it("等待期间重复调用并入同一次,只打印一次;结束后可再打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith('<span aria-busy="true"></span>');
    const first = printWhenReady(sheet);
    expect(printWhenReady(sheet)).toBe(first);
    sheet.innerHTML = "<p>正文</p>";
    await vi.advanceTimersByTimeAsync(200);
    expect(print).toHaveBeenCalledTimes(1);
    await printWhenReady(sheet);
    expect(print).toHaveBeenCalledTimes(2);
  });

  it("中止后让出,不打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const controller = new AbortController();
    const first = printWhenReady(sheetWith('<span aria-busy="true"></span>'), controller.signal).catch(() => "aborted");
    controller.abort();
    expect(await first).toBe("aborted");
    expect(printWhenReady(null)).not.toBe(first);
    await vi.advanceTimersByTimeAsync(0);
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("自动打印中止不连累随后并入的工具栏点击:点击照常等到落定并打印一次", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith('<span aria-busy="true"></span>');
    const auto = new AbortController();
    const toolbar = new AbortController();
    const autoResult = printWhenReady(sheet, auto.signal).catch(() => "aborted");
    const click = printWhenReady(sheet, toolbar.signal);
    auto.abort();
    expect(await autoResult).toBe("aborted");
    sheet.innerHTML = "<p>正文</p>";
    await vi.advanceTimersByTimeAsync(200);
    await expect(click).resolves.toBeUndefined();
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("全部调用方中止才停止等待,且不留定时器", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith('<span aria-busy="true"></span>');
    const first = new AbortController();
    const second = new AbortController();
    const results = [printWhenReady(sheet, first.signal).catch(() => "aborted"), printWhenReady(sheet, second.signal).catch(() => "aborted")];
    first.abort();
    second.abort();
    expect(await Promise.all(results)).toEqual(["aborted", "aborted"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(print).not.toHaveBeenCalled();
  });

});

describe("printWhenReady:多份纸面与整页检查", () => {
  it("不同纸面不共用一次等待:各自落定后各打印一次", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const ready = sheetWith("<p>正文</p>");
    const busy = sheetWith('<span aria-busy="true"></span>');
    document.body.append(ready, busy);
    const busyResult = printWhenReady(busy);
    const readyResult = printWhenReady(ready);
    expect(readyResult).not.toBe(busyResult);
    await readyResult;
    expect(print).toHaveBeenCalledTimes(1);
    busy.innerHTML = "<p>正文</p>";
    await vi.advanceTimersByTimeAsync(200);
    await busyResult;
    expect(print).toHaveBeenCalledTimes(2);
  });

  it("打印框印整页:页里另一份纸面的必需部件已失败时,落定的纸面也不打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const ready = sheetWith("<p>正文</p>");
    const failed = sheetWith('<div data-print-required="true" data-print-blocked="watermark"></div>');
    document.body.append(ready, failed);
    const error = await printWhenReady(ready).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(PrintBlockedError);
    expect((error as PrintBlockedError).reason).toBe("watermark");
    expect(print).not.toHaveBeenCalled();
  });

  it("打印框印整页:页里另一份纸面的必需部件还在加载时等它落定再打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const ready = sheetWith("<p>正文</p>");
    const loading = sheetWith('<div data-print-required="true" aria-busy="true"></div>');
    document.body.append(ready, loading);
    const result = printWhenReady(ready);
    await vi.advanceTimersByTimeAsync(AUTO_PRINT_TIMEOUT_MS + 100);
    expect(print).not.toHaveBeenCalled();
    loading.firstElementChild!.removeAttribute("aria-busy");
    await vi.advanceTimersByTimeAsync(150);
    await result;
    expect(print).toHaveBeenCalledTimes(1);
  });

});

describe("printWhenReady:弹框前的最后检查", () => {
  it("传入没挂到页上的纸面:弹框前按整页再查,页上必需部件已失败就不打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    document.body.append(sheetWith('<div data-print-required="true" data-print-blocked="watermark"></div>'));
    const error = await printWhenReady(sheetWith("<p>正文</p>")).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(PrintBlockedError);
    expect(print).not.toHaveBeenCalled();
  });

  it("落定之后、弹框之前页上新出现失败的必需部件:不打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith("<p>正文</p>");
    document.body.append(sheet);
    const query = sheet.querySelectorAll.bind(sheet);
    // 落定判定(查纸面图片)的同一轮里排一次挂载:它先于「弹框」那一步运行
    vi.spyOn(sheet, "querySelectorAll").mockImplementation(((selector: string) => {
      if (selector === "img") queueMicrotask(() => document.body.append(sheetWith('<div data-print-required="true" data-print-blocked="watermark"></div>')));
      return query(selector);
    }) as typeof sheet.querySelectorAll);
    const error = await printWhenReady(sheet).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(PrintBlockedError);
    expect(print).not.toHaveBeenCalled();
  });

  it("打印时隐藏的区域(data-print-hide)里的必需部件不拦打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const screenOnly = document.createElement("div");
    screenOnly.setAttribute("data-print-hide", "");
    screenOnly.innerHTML = '<div data-print-required="true" data-print-blocked="watermark"></div><div data-print-required="true" aria-busy="true"></div>';
    const sheet = sheetWith("<p>正文</p>");
    document.body.append(screenOnly, sheet);
    await printWhenReady(sheet);
    expect(print).toHaveBeenCalledTimes(1);
    await expect(waitForUnblocked(document.body)).resolves.toBeUndefined();
  });

  it("落定之后、弹框之前最后一个调用方中止:不打印", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith("<p>正文</p>");
    const controller = new AbortController();
    const query = sheet.querySelectorAll.bind(sheet);
    // 落定判定(查图片)的同一轮里排一个中止:它先于「弹框」那一步运行
    vi.spyOn(sheet, "querySelectorAll").mockImplementation(((selector: string) => {
      queueMicrotask(() => controller.abort());
      return query(selector);
    }) as typeof sheet.querySelectorAll);
    const result = await printWhenReady(sheet, controller.signal).catch(() => "aborted");
    await vi.advanceTimersByTimeAsync(0);
    expect(result).toBe("aborted");
    expect(print).not.toHaveBeenCalled();
  });
});

describe("必须印上的部件拦着时不打印", () => {
  it("部件已失败(data-print-blocked):立即拒绝 PrintBlockedError,不等超时、不留定时器", async () => {
    const failed = vi.fn();
    void waitForPrintable(sheetWith('<div data-print-required="true" data-print-blocked="watermark" aria-busy="true"></div>')).catch(failed);
    await vi.advanceTimersByTimeAsync(0);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(failed.mock.calls[0]![0]).toBeInstanceOf(PrintBlockedError);
    expect(failed.mock.calls[0]![0]).toMatchObject({ reason: "watermark" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("必需部件到必需上限仍在加载:拒绝而不是放行;常规超时时不拒绝;普通占位到超时照样放行", async () => {
    const failed = vi.fn();
    const pending = vi.fn();
    void waitForPrintable(sheetWith('<div data-print-required="true" aria-busy="true"></div>'), { onRequiredPending: pending }).catch(failed);
    await vi.advanceTimersByTimeAsync(AUTO_PRINT_TIMEOUT_MS + 100);
    expect(failed).not.toHaveBeenCalled();
    expect(pending).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(REQUIRED_PART_TIMEOUT_MS);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    expect(failed.mock.calls[0]![0]).toMatchObject({ name: "PrintBlockedError", reason: "pending" });
    expect(printBlocker(sheetWith('<div data-print-required="true"></div>'), true)).toBeNull();
  });

  it("必需部件加载中途失败:下一轮轮询即拦下;printWhenReady 不弹打印框", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith('<div data-print-required="true" aria-busy="true"></div>');
    const result = printWhenReady(sheet).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(300);
    sheet.firstElementChild!.setAttribute("data-print-blocked", "watermark");
    await vi.advanceTimersByTimeAsync(150);
    expect(await result).toBeInstanceOf(PrintBlockedError);
    expect(print).not.toHaveBeenCalled();
  });
});

describe("必需部件的等待覆盖它自己的重试周期", () => {
  it("必需上限长于明水印分包整轮重试(末次加载在 2 + 5 + 10 秒后才开始),且留出末次加载的时间", () => {
    const lastAttemptAt = VISIBLE_MARK_RETRY_DELAYS_MS.reduce((sum, delay) => sum + delay, 0);
    expect(REQUIRED_PART_TIMEOUT_MS - lastAttemptAt).toBeGreaterThanOrEqual(20_000);
    expect(REQUIRED_PART_TIMEOUT_MS).toBeGreaterThan(AUTO_PRINT_TIMEOUT_MS);
  });

  it("过了常规超时、在末次重试里画好:放行(不拦);只剩普通占位也放行", async () => {
    const sheet = sheetWith('<div data-print-required="true" aria-busy="true"></div><span aria-busy="true"></span>');
    const done = vi.fn();
    void waitForPrintable(sheet).then(done);
    await vi.advanceTimersByTimeAsync(18_000);
    expect(done).not.toHaveBeenCalled();
    sheet.firstElementChild!.removeAttribute("aria-busy");
    await vi.advanceTimersByTimeAsync(150);
    expect(done).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("打印状态", () => {
  it("过了常规超时 → pending;画好后打印并回到 idle", async () => {
    const print = vi.fn();
    window.print = print as unknown as typeof window.print;
    const sheet = sheetWith('<div data-print-required="true" aria-busy="true"></div>');
    const result = printWhenReady(sheet);
    await vi.advanceTimersByTimeAsync(AUTO_PRINT_TIMEOUT_MS + 100);
    expect(getPrintStatus(sheet)).toEqual({ kind: "pending" });
    sheet.firstElementChild!.removeAttribute("aria-busy");
    await vi.advanceTimersByTimeAsync(150);
    await result;
    expect(print).toHaveBeenCalledTimes(1);
    expect(getPrintStatus(sheet)).toEqual({ kind: "idle" });
  });

  it("被拦下 → blocked(带原因);部件恢复后自动回到 idle", async () => {
    window.print = vi.fn() as unknown as typeof window.print;
    const sheet = sheetWith('<div data-print-required="true" data-print-blocked="watermark" aria-busy="true"></div>');
    await printWhenReady(sheet).catch(() => undefined);
    expect(getPrintStatus(sheet)).toEqual({ kind: "blocked", reason: "watermark" });
    const layer = sheet.firstElementChild!;
    layer.removeAttribute("data-print-blocked");
    await vi.advanceTimersByTimeAsync(0);
    expect(getPrintStatus(sheet)).toEqual({ kind: "blocked", reason: "watermark" });
    layer.removeAttribute("aria-busy");
    await vi.advanceTimersByTimeAsync(0);
    expect(getPrintStatus(sheet)).toEqual({ kind: "idle" });
  });

  it("中止回到 idle", async () => {
    const controller = new AbortController();
    const sheet = sheetWith('<div data-print-required="true" aria-busy="true"></div>');
    const result = printWhenReady(sheet, controller.signal).catch(() => undefined);
    await vi.advanceTimersByTimeAsync(AUTO_PRINT_TIMEOUT_MS + 100);
    expect(getPrintStatus(sheet).kind).toBe("pending");
    controller.abort();
    await result;
    expect(getPrintStatus(sheet).kind).toBe("idle");
  });

  it("按纸面记:一份纸面开始 / 结束打印、卸载复位都不清另一份的「未就绪」", async () => {
    window.print = vi.fn() as unknown as typeof window.print;
    const blocked = sheetWith('<div data-print-required="true" data-print-blocked="watermark"></div>');
    const other = sheetWith("<p>正文</p>");
    await printWhenReady(blocked).catch(() => undefined);
    expect(getPrintStatus(blocked)).toEqual({ kind: "blocked", reason: "watermark" });
    await printWhenReady(other);
    resetPrintStatus(other);
    expect(getPrintStatus(blocked)).toEqual({ kind: "blocked", reason: "watermark" });
    expect(getPrintStatus(other)).toEqual({ kind: "idle" });
    resetPrintStatus(blocked);
    expect(getPrintStatus(blocked)).toEqual({ kind: "idle" });
  });
});

describe("waitForUnblocked", () => {
  it("没拦着时立即放行;拦着时等必需部件落定;中止时拒绝", async () => {
    await expect(waitForUnblocked(sheetWith("<p>正文</p>"))).resolves.toBeUndefined();
    await expect(waitForUnblocked(null)).resolves.toBeUndefined();
    const sheet = sheetWith('<div data-print-required="true" data-print-blocked="watermark" aria-busy="true"></div>');
    const done = vi.fn();
    void waitForUnblocked(sheet).then(done);
    sheet.firstElementChild!.removeAttribute("data-print-blocked");
    await vi.advanceTimersByTimeAsync(0);
    expect(done).not.toHaveBeenCalled();
    sheet.firstElementChild!.removeAttribute("aria-busy");
    await vi.advanceTimersByTimeAsync(0);
    expect(done).toHaveBeenCalledTimes(1);
    const controller = new AbortController();
    const aborted = waitForUnblocked(sheetWith('<div data-print-blocked="watermark"></div>'), controller.signal);
    controller.abort();
    await expect(aborted).rejects.toBeDefined();
  });
});

describe("closePrintPage", () => {
  it("关不掉、有历史时后退", () => {
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    vi.spyOn(window.history, "length", "get").mockReturnValue(2);
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    closePrintPage({ fallbackHref: "/list" });
    expect(close).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("关不掉、也没有历史(WebView)时跳 fallbackHref", () => {
    vi.spyOn(window, "close").mockImplementation(() => undefined);
    vi.spyOn(window.history, "length", "get").mockReturnValue(1);
    const back = vi.spyOn(window.history, "back").mockImplementation(() => undefined);
    const assign = vi.spyOn(window.location, "assign").mockImplementation(() => undefined);
    closePrintPage({ fallbackHref: "/list" });
    expect(back).not.toHaveBeenCalled();
    expect(assign).toHaveBeenCalledWith("/list");
  });
});
