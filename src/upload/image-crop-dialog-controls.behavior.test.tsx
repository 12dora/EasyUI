// @vitest-environment happy-dom
/**
 * 用户风险:旋转按钮与比例切换不生效;缩放没有读屏值;入场动画期间量到缩放后的舞台;
 * 解码失败仍能点确定。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { cropArea as area, cropStageFailed, cropStageReady, cropSubmit as submit, renderCropDialog, settleUntil } from "./image-crop-dialog-test-support";
import { FAKE_CROP_BROKEN, FAKE_CROP_PENDING, fakeCropperMeasures } from "./image-crop-test-support";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

describe("ImageCropDialog 控件与失败态", () => {
  it("比例数组:显示切换,首项为初值;原图比例按旋转换算", async () => {
    const { node } = renderCropDialog({ aspect: ["16:9", "free"] });
    view = await mount(node);
    await settleUntil(cropStageReady);
    expect(Number(area().getAttribute("data-aspect"))).toBeCloseTo(16 / 9);
    const toggle = byTestId(document.body, "crop-aspect");
    const free = Array.from(toggle.querySelectorAll("button")).find((button) => button.textContent === "原图比例");
    await click(free as HTMLButtonElement);
    await settle(10);
    expect(Number(area().getAttribute("data-aspect"))).toBe(2);
    await click(byTestId(document.body, "crop-rotate-left"));
    await settle(10);
    expect(area().getAttribute("data-rotation")).toBe("270");
    expect(Number(area().getAttribute("data-aspect"))).toBe(0.5);
  });

  it("单个比例不显示切换;round 取景透传", async () => {
    const { node } = renderCropDialog({ aspect: 1, cropShape: "round" });
    view = await mount(node);
    await settleUntil(cropStageReady);
    expect(document.querySelector("[data-test-id='crop-aspect']")).toBeNull();
    expect(area().getAttribute("data-shape")).toBe("round");
  });

  it("缩放滑块驱动 zoom,带百分比读屏值", async () => {
    const { node } = renderCropDialog();
    view = await mount(node);
    await settleUntil(cropStageReady);
    const zoom = byTestId(document.body, "crop-zoom") as HTMLInputElement;
    expect(zoom.getAttribute("aria-label")).toBe("缩放");
    await fill(zoom, "2");
    await settle(10);
    expect(area().getAttribute("data-zoom")).toBe("2");
    expect(zoom.getAttribute("aria-valuetext")).toBe("200%");
  });

  it("对话框入场动画结束后舞台重量尺寸(动画期间量到的是缩放后的尺寸);无关元素的动画不触发", async () => {
    const { node } = renderCropDialog();
    view = await mount(node);
    await settleUntil(cropStageReady);
    const before = fakeCropperMeasures.count;
    const panel = byTestId(document.body, "crop-stage");
    panel.dispatchEvent(new Event("animationend", { bubbles: true }));
    expect(fakeCropperMeasures.count).toBe(before + 1);
    const other = document.body.appendChild(document.createElement("div"));
    other.dispatchEvent(new Event("transitionend", { bubbles: true }));
    other.remove();
    expect(fakeCropperMeasures.count).toBe(before + 1);
  });

  it("裁剪框就绪前点确定被拦下,不编码", async () => {
    const { props, node } = renderCropDialog({ image: `https://example.com/${FAKE_CROP_PENDING}.png` });
    view = await mount(node);
    await settleUntil(cropStageReady);
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    await click(submit());
    await settle(10);
    expect(cropToBlob).not.toHaveBeenCalled();
    expect(props.onCropped).not.toHaveBeenCalled();
  });

  it("图片解码失败:舞台换成提示并播报,确定被拦下,控件禁用", async () => {
    const { props, node } = renderCropDialog({ image: `https://example.com/${FAKE_CROP_BROKEN}.png` });
    view = await mount(node);
    await settleUntil(cropStageFailed);
    const placeholder = byTestId(document.body, "crop-stage-placeholder");
    expect(placeholder.getAttribute("role")).toBe("alert");
    expect(placeholder.textContent).toBe("无法读取这张图片，请换一张图片");
    expect(document.querySelector("[data-test-id='crop-area']")).toBeNull();
    expect((byTestId(document.body, "crop-zoom") as HTMLInputElement).disabled).toBe(true);
    expect(submit().getAttribute("aria-disabled")).toBe("true");
    await click(submit());
    await settle(10);
    expect(cropToBlob).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("英文文案经 locale;labels 逐键覆盖", async () => {
    const { node } = renderCropDialog({ locale: "en", labels: { confirm: "Use image" } });
    view = await mount(node);
    await settleUntil(cropStageReady);
    expect(submit().textContent).toBe("Use image");
    expect(byTestId(document.body, "crop-rotate-left").getAttribute("aria-label")).toBe("Rotate left");
  });
});
