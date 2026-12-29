// @vitest-environment happy-dom
/**
 * 用户风险:裁剪还没就绪就能点确定、导出空图;编码 / 上传中按 Esc 关掉对话框,结果丢失;
 * 超过大小上限时什么也不说。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { CropOutputTooLargeError } from "./crop-to-blob";
import { aspectRatioOf, normalizeRotation } from "./image-crop-dialog";
import { cropArea as area, cropDialogFile, cropSubmit as submit, pressCropEscape, renderCropDialog } from "./image-crop-dialog-test-support";
import { naturalAspect } from "./image-crop-stage";
import { FAKE_CROP_AREA as AREA } from "./image-crop-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// 裁剪库本身不在 happy-dom 里跑(依赖布局尺寸):替身只回报裁剪框并把收到的 props 写到属性上。
vi.mock("react-easy-crop", async () => (await import("./image-crop-test-support")).fakeCropperModule);

const cropToBlob = vi.fn();
vi.mock("./crop-to-blob", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./crop-to-blob")>()),
  cropToBlob: (...args: unknown[]) => cropToBlob(...args),
}));

let view: MountedView | null = null;

beforeEach(() => {
  installReducedMotion(true);
  cropToBlob.mockReset();
  cropToBlob.mockResolvedValue(new Blob([new Uint8Array(4)], { type: "image/webp" }));
  URL.createObjectURL = vi.fn(() => "blob:fake-1");
  URL.revokeObjectURL = vi.fn();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

describe("ImageCropDialog", () => {
  it("Blob 转对象 URL 给舞台,不自动注入样式;卸载时释放", async () => {
    const { node } = renderCropDialog();
    view = await mount(node);
    await settle(20);
    expect(area().getAttribute("data-src")).toBe("blob:fake-1");
    expect(area().getAttribute("data-no-inject")).toBe("true");
    expect(area().getAttribute("aria-label")).toBe("裁剪区域，方向键移动图片");
    await view.unmount();
    view = null;
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fake-1");
  });

  it("确定:按裁剪框 / 旋转 / 输出参数编码,交给 onCropped 后关闭", async () => {
    const output = { mime: "image/webp", maxBytes: 1000, maxWidth: 512 };
    const { props, node } = renderCropDialog({ aspect: "1:1", output });
    view = await mount(node);
    await settle(20);
    await click(byTestId(document.body, "crop-rotate-right"));
    await settle(10);
    expect(area().getAttribute("data-rotation")).toBe("90");
    await click(submit());
    await settle(20);
    expect(cropToBlob).toHaveBeenCalledWith(cropDialogFile, AREA, 90, output);
    expect(props.onCropped).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("编码进行中 busy:Esc 不关,提交按钮 aria-busy", async () => {
    let finish: (blob: Blob) => void = () => undefined;
    cropToBlob.mockImplementation(() => new Promise<Blob>((resolve) => { finish = resolve; }));
    const { props, node } = renderCropDialog();
    view = await mount(node);
    await settle(20);
    await click(submit());
    await settle(10);
    expect(submit().getAttribute("aria-busy")).toBe("true");
    await pressCropEscape();
    expect(props.onClose).not.toHaveBeenCalled();
    finish(new Blob([]));
    await settle(10);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("空闲时 Esc 关闭", async () => {
    const { props, node } = renderCropDialog();
    view = await mount(node);
    await settle(20);
    await pressCropEscape();
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it("超过大小上限:就地提示,不调 onCropped、不关闭", async () => {
    cropToBlob.mockRejectedValue(new CropOutputTooLargeError(5000, 1000));
    const { props, node } = renderCropDialog();
    view = await mount(node);
    await settle(20);
    await click(submit());
    await settle(20);
    expect(byTestId(document.body, "crop-error").textContent).toBe("裁剪后的图片超过大小上限，请缩小范围或换一张图片");
    expect(props.onCropped).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("onCropped 失败(如上传失败)对话框留着,可再试", async () => {
    const onCropped = vi.fn().mockRejectedValueOnce(new Error("upload")).mockResolvedValue(undefined);
    const { props, node } = renderCropDialog({ onCropped });
    view = await mount(node);
    await settle(20);
    await click(submit());
    await settle(20);
    expect(props.onClose).not.toHaveBeenCalled();
    expect(submit().getAttribute("aria-busy")).not.toBe("true");
    await click(submit());
    await settle(20);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});

describe("纯函数", () => {
  it("aspectRatioOf", () => {
    expect(aspectRatioOf("16:9")).toBeCloseTo(16 / 9);
    expect(aspectRatioOf("1:1")).toBe(1);
    expect(aspectRatioOf("free")).toBeNull();
    expect(aspectRatioOf(2.5)).toBe(2.5);
    expect(aspectRatioOf(0)).toBeNull();
  });

  it("normalizeRotation / naturalAspect", () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(450)).toBe(90);
    expect(naturalAspect({ naturalWidth: 800, naturalHeight: 400 }, 0)).toBe(2);
    expect(naturalAspect({ naturalWidth: 800, naturalHeight: 400 }, 90)).toBe(0.5);
    expect(naturalAspect(null, 0)).toBe(1);
  });
});
