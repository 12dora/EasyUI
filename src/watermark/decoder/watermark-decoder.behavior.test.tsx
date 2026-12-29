// @vitest-environment happy-dom
/**
 * 用户风险:管理员上传截图后看不到「在还原」、解出的账号 / 时间错时区、HMAC 不通过却照常显示成可信结果、
 * 查账号失败没有重试、拍屏照片的四角矫正点完没反应或 Esc 关不掉、换图后旧结果串到新图上。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, click, installReducedMotion, mount, settle, type MountedView } from "../../enterprise/behavior-test-utils";
import type { DecodeErrorCode, DecodeResult, PixelBuffer, WatermarkResolution } from "./types";
import { WatermarkDecoder } from "./watermark-decoder";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type RunOptions = { signal?: AbortSignal; corners?: readonly { x: number; y: number }[]; onPath?: (path: "worker" | "main") => void };
const runDecode = vi.fn<(pixels: PixelBuffer, options?: RunOptions) => Promise<DecodeResult & { rectified?: PixelBuffer }>>();
vi.mock("./decode-worker", () => ({
  runDecodeInWorker: async (pixels: PixelBuffer, options?: RunOptions) => {
    const result = await runDecode(pixels, options);
    options?.onPath?.("worker");
    return result;
  },
}));

const SOURCE: PixelBuffer = { width: 40, height: 20, data: new Uint8ClampedArray(40 * 20 * 4).fill(240) };
const loadImage = vi.fn(async () => ({ pixels: SOURCE, decodePixels: SOURCE }));
vi.mock("./image-io", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./image-io")>()),
  fileToSources: () => loadImage(),
  paintPixels: () => undefined,
}));

const DIGITS = "046116860212460836489249";
const TILE: PixelBuffer = { width: 2, height: 2, data: new Uint8ClampedArray(16).fill(255) };

function decoded(ok: boolean, error: DecodeErrorCode = "no_signal"): DecodeResult {
  return {
    ok,
    digits: ok ? DIGITS : undefined,
    payload: ok ? { version: 1, siteId: 0, userWmId: 42, minute: 123456 } : undefined,
    enhanced: TILE,
    folded: TILE,
    diagnostics: { stages: [], input: { x: 40, y: 20 }, processed: { x: 40, y: 20 }, lattice: null, syncScore: 0, error: ok ? null : error },
  };
}

const RESOLVED: WatermarkResolution = {
  valid: true,
  version: 1,
  siteId: 0,
  siteMatch: true,
  wmId: 42,
  minute: 123456,
  time: "2026-03-27T17:36:00.000Z",
  user: { userId: "u-1", name: "王小明", username: "wangxm", employeeNumber: "ET-00123", email: "wangxm@example.com", active: true },
};

let view: MountedView | null = null;
const T = "wm-decoder";

beforeEach(() => {
  installReducedMotion(true);
  runDecode.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:shot-1");
  URL.revokeObjectURL = vi.fn();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(resolve: (digits: string) => Promise<WatermarkResolution>, timeZone?: string) {
  view = await mount(<WatermarkDecoder resolve={resolve} timeZone={timeZone} testId={T} />);
  return view.host;
}

async function pick(host: HTMLElement, file = new File([new Uint8Array([1, 2, 3])], "shot.png", { type: "image/png" })) {
  const input = byTestId(host, `${T}-input`) as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  await change(input);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("WatermarkDecoder 上传与结果", () => {
  it("解码中 aria-busy + 「正在还原」;解出后按数字串查账号,按业务时区显示时间,校验通过不加徽标", async () => {
    const pending = deferred<DecodeResult>();
    runDecode.mockReturnValue(pending.promise);
    const resolve = vi.fn(async () => RESOLVED);
    const host = await render(resolve, "Asia/Shanghai");
    await pick(host);
    await settle();
    expect(byTestId(host, T).getAttribute("aria-busy")).toBe("true");
    expect(byTestId(host, `${T}-busy`).textContent).toBe("正在还原");
    expect(byTestId(host, `${T}-views-tab-folded`).getAttribute("aria-disabled")).toBe("true");

    await act(async () => pending.resolve(decoded(true)));
    await settle();
    expect(resolve).toHaveBeenCalledWith(DIGITS);
    expect(byTestId(host, T).hasAttribute("aria-busy")).toBe(false);
    expect(byTestId(host, `${T}-result-user-name`).textContent).toBe("王小明");
    expect(byTestId(host, `${T}-result-summary-item-account`).textContent).toContain("wangxm");
    expect(byTestId(host, `${T}-result-summary-item-employee-number`).textContent).toContain("ET-00123");
    expect(byTestId(host, `${T}-result-summary-item-status`).textContent).toContain("正常");
    expect(byTestId(host, `${T}-result-summary-item-time`).textContent).toContain("2026-03-28 01:36");
    expect(host.querySelector(`[data-test-id='${T}-result-invalid']`)).toBeNull();
  });

  it("HMAC 未通过:结果区顶部警示;查不到账号时也照样警示", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const host = await render(async () => ({ ...RESOLVED, valid: false }));
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-result-invalid`).textContent).toContain("校验未通过");
    expect(host.firstElementChild!.getAttribute("data-decode-path")).toBe("worker");
    await view!.unmount();
    view = null;
    const orphan = await render(async () => ({ ...RESOLVED, valid: false, user: null }));
    await pick(orphan);
    await settle();
    expect(byTestId(orphan, `${T}-result-invalid`).textContent).toContain("校验未通过");
  });

  it("服务端 422(数字串不合法):提示编码无效,不给重试", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const host = await render(async () => {
      throw Object.assign(new Error("422"), { status: 422 });
    });
    await pick(host);
    await settle();
    const notice = byTestId(host, `${T}-result-resolve-error`);
    expect(notice.textContent).toContain("编码无效");
    expect(notice.querySelector("button")).toBeNull();
  });

  it("新文件被拒:清掉上一张图的结果,错误写明上限", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-result-user-name`)).toBeTruthy();
    const huge = new File([new Uint8Array([1])], "huge.png", { type: "image/png" });
    Object.defineProperty(huge, "size", { value: 30 * 1024 * 1024 });
    await pick(host, huge);
    await settle();
    expect(byTestId(host, `${T}-error`).textContent).toBe("图片超过 20 MB 上限");
    expect(host.querySelector(`[data-test-id='${T}-result-user-name']`)).toBeNull();
    expect(host.querySelector(`[data-test-id='${T}-views']`)).toBeNull();
  });

  it("没解出底纹:提示换图或四角矫正,不查账号", async () => {
    runDecode.mockResolvedValue(decoded(false));
    const resolve = vi.fn(async () => RESOLVED);
    const host = await render(resolve);
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-result-not-found`).textContent).toContain("未检测到水印");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("失败原因按错误码给一句话,不露诊断数字", async () => {
    runDecode.mockResolvedValueOnce(decoded(false, "too_small"));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    const small = byTestId(host, `${T}-result-not-found`).textContent ?? "";
    expect(small).toContain("图像过小");
    expect(small).not.toMatch(/\d/);
    runDecode.mockResolvedValueOnce(decoded(false, "crc"));
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-result-not-found`).textContent).toContain("水印受损");
  });

});

describe("WatermarkDecoder 结果分支", () => {
  it("站点不符:只提示来自其他站点(站点号),不出账号区与其它警示", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const host = await render(async () => ({ ...RESOLVED, valid: false, siteId: 5, siteMatch: false, user: null }));
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-result-other-site`).textContent).toContain("该截图来自其他站点（站点 5）");
    for (const id of ["summary", "invalid", "unknown-user", "user-name"]) expect(host.querySelector(`[data-test-id='${T}-result-${id}']`)).toBeNull();
  });

  it("未知 wmId:提示未找到账号,仍显示时间与站点", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const host = await render(async () => ({ ...RESOLVED, user: null }));
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-result-unknown-user`).textContent).toContain("未找到对应账号");
    expect(byTestId(host, `${T}-result-summary-item-site`).textContent).toContain("0");
    expect(host.querySelector(`[data-test-id='${T}-result-summary-item-user']`)).toBeNull();
  });

  it("查账号失败:报错并可重试", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const resolve = vi.fn<(digits: string) => Promise<WatermarkResolution>>().mockRejectedValueOnce(new Error("503")).mockResolvedValue(RESOLVED);
    const host = await render(resolve);
    await pick(host);
    await settle();
    const notice = byTestId(host, `${T}-result-resolve-error`);
    expect(notice.textContent).toContain("查询账号失败");
    await click(notice.querySelector("button")!);
    await settle();
    expect(resolve).toHaveBeenCalledTimes(2);
    expect(byTestId(host, `${T}-result-user-name`).textContent).toBe("王小明");
  });

  it("非图片文件:直接报错,不解码", async () => {
    const host = await render(async () => RESOLVED);
    await pick(host, new File([new Uint8Array([1])], "notes.txt", { type: "text/plain" }));
    await settle();
    expect(byTestId(host, `${T}-error`).textContent).toBe("请选择图片文件");
    expect(runDecode).not.toHaveBeenCalled();
  });

  it("文件头声明的像素数过大:提示「图片过大」,不解码", async () => {
    loadImage.mockRejectedValueOnce(Object.assign(new Error("image too large"), { code: "too_large" }));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-error`).textContent).toBe("图片过大");
    expect(runDecode).not.toHaveBeenCalled();
  });

  it("解码超时:提示「还原超时」,不再显示正在还原", async () => {
    runDecode.mockRejectedValueOnce(Object.assign(new Error("decode timeout"), { code: "timeout" }));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-error`).textContent).toBe("还原超时，请换一张更小的图片");
    expect(byTestId(host, T).hasAttribute("aria-busy")).toBe(false);
  });

  it("换图时中止上一轮解码,旧结果不落到新图上", async () => {
    const first = deferred<DecodeResult>();
    runDecode.mockReturnValueOnce(first.promise).mockResolvedValueOnce(decoded(false));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    const firstSignal = runDecode.mock.calls[0]?.[1]?.signal;
    await pick(host);
    await settle();
    expect(firstSignal?.aborted).toBe(true);
    await act(async () => first.resolve(decoded(true)));
    await settle();
    expect(byTestId(host, `${T}-result-not-found`)).toBeTruthy();
  });
});

describe("WatermarkDecoder 视图与四角矫正", () => {
  it("解出后增强 / 折叠砖页签可用:增强是单幅高通 × 权重拉伸图", async () => {
    runDecode.mockResolvedValue(decoded(true));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    expect(byTestId(host, `${T}-views-original`).getAttribute("src")).toBe("blob:shot-1");
    await click(byTestId(host, `${T}-views-tab-enhanced`));
    await settle();
    expect(byTestId(host, `${T}-views-enhanced`).tagName).toBe("CANVAS");
    expect(byTestId(host, `${T}-views-enhanced`).getAttribute("aria-label")).toBe("增强");
    expect(host.querySelector(`[data-test-id='${T}-views-text-layer']`)).toBeNull();
    await click(byTestId(host, `${T}-views-tab-folded`));
    expect(byTestId(host, `${T}-views-folded`).tagName).toBe("CANVAS");
  });

  it("全屏层 Esc 取消;点满四角后按矫正后的图重新解码", async () => {
    const RECTIFIED: PixelBuffer = { width: 37, height: 17, data: new Uint8ClampedArray(37 * 17 * 4) };
    runDecode.mockImplementation(async (_pixels, options) => ({ ...decoded(false), rectified: options?.corners ? RECTIFIED : undefined }));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    await click(byTestId(host, `${T}-corners`));
    const layer = byTestId(document.body, `${T}-corner-picker`);
    expect(layer.getAttribute("aria-modal")).toBe("true");
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(document.body.querySelector(`[data-test-id='${T}-corner-picker']`)).toBeNull();

    await click(byTestId(host, `${T}-corners`));
    const image = byTestId(document.body, `${T}-corner-picker-image`);
    image.getBoundingClientRect = () => ({ left: 0, top: 0, width: 40, height: 20, right: 40, bottom: 20, x: 0, y: 0, toJSON: () => ({}) });
    const corners = [
      [2, 2],
      [38, 2],
      [38, 18],
      [2, 18],
    ];
    for (const [x, y] of corners.slice(0, 3)) {
      await act(async () => image.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y })));
    }
    expect(byTestId(document.body, `${T}-corner-picker-hint`).textContent).toContain("3/4");
    await click(byTestId(document.body, `${T}-corner-picker-undo`));
    expect(document.body.querySelector(`[data-test-id='${T}-corner-picker-point-2']`)).toBeNull();
    for (const [x, y] of corners.slice(2)) {
      await act(async () => image.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y })));
    }
    await settle();
    expect(document.body.querySelector(`[data-test-id='${T}-corner-picker']`)).toBeNull();
    expect(runDecode).toHaveBeenCalledTimes(2);
    // 矫正在 Worker 里做:主线程只送源图 + 四角。
    const [sent, options] = runDecode.mock.calls[1]!;
    expect(sent).toBe(SOURCE);
    expect(options?.corners).toEqual([
      { x: 2, y: 2 },
      { x: 38, y: 2 },
      { x: 38, y: 18 },
      { x: 2, y: 18 },
    ]);
    expect(byTestId(host, `${T}-views-rectified`).tagName).toBe("CANVAS");
  });

  it("键盘放点:方向键移动准星,Enter / 空格放点,满 4 个按四角重新解码", async () => {
    runDecode.mockResolvedValue(decoded(false));
    const host = await render(async () => RESOLVED);
    await pick(host);
    await settle();
    await click(byTestId(host, `${T}-corners`));
    const image = byTestId(document.body, `${T}-corner-picker-image`);
    expect(image.tabIndex).toBe(0);
    expect(image.getAttribute("aria-describedby")).toBeTruthy();
    const key = (k: string, shiftKey = false) => act(async () => image.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true })));
    await act(async () => image.focus());
    expect(byTestId(document.body, `${T}-corner-picker-crosshair`)).toBeTruthy();
    // 40×20:一步 1px,Shift 10px;起点在中心 (19.5, 9.5)。
    await key("ArrowLeft", true);
    await key("ArrowUp");
    await key("Enter");
    expect(byTestId(document.body, `${T}-corner-picker-hint`).textContent).toContain("1/4");
    await key("ArrowRight", true);
    await key(" ");
    await key("ArrowDown", true);
    await key("Enter");
    await key("ArrowLeft", true);
    await key("Enter");
    await settle();
    expect(document.body.querySelector(`[data-test-id='${T}-corner-picker']`)).toBeNull();
    expect(runDecode.mock.calls[1]?.[1]?.corners).toEqual([
      { x: 9.5, y: 8.5 },
      { x: 19.5, y: 8.5 },
      { x: 19.5, y: 18.5 },
      { x: 9.5, y: 18.5 },
    ]);
  });
});
